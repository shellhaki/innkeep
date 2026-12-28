import { admin } from "./admin"
export type { Overview } from "./admin"
import { connectors } from "./connectors"
import { addresses } from "./addresses"
import { auth } from "./auth"
import { hosts } from "./hosts"
export type { Host, Job, App } from "./hosts"
import { upgrades } from "./upgrades"
export type { UpgradeState } from "./upgrades"
import { services } from "./services"
import { Client } from "pg"

export type EncryptedKey = {
  version: number
  /** Null until the post-quantum layer is added. */
  outer: number | null
  iv: string
  ciphertext: string
}

export async function connect(connectionString: string) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000 })
  await client.connect()
  return {
    admin: admin(client),
    auth: auth(client),
    connectors: connectors(client),
    addresses: addresses(client),
    hosts: (userId: string) => hosts(client, userId),
    upgrades: (userId: string, serviceId: string) => upgrades(client, userId, serviceId),
    services: (userId: string) => services(client, userId),
    async link(user: string, boxd: string, key: EncryptedKey) {
      const result = await client
        .query(
          `WITH linked AS (
        INSERT INTO boxd_identity(user_id,boxd_user_id) VALUES($1,$2)
        ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id
        WHERE boxd_identity.boxd_user_id=excluded.boxd_user_id RETURNING user_id
      ) INSERT INTO boxd_connections(user_id,key_version,iv,ciphertext,outer_version) SELECT user_id,$3,$4,$5,$6 FROM linked
      ON CONFLICT(user_id) DO UPDATE SET key_version=excluded.key_version,iv=excluded.iv,ciphertext=excluded.ciphertext,outer_version=excluded.outer_version,updated_at=now()`,
          [user, boxd, key.version, key.iv, key.ciphertext, key.outer],
        )
        .catch((error: unknown) => {
          if (error instanceof Error && "code" in error && error.code === "23505") return null
          throw error
        })
      return result?.rowCount === 1
    },
    async save(userId: string, key: EncryptedKey) {
      const result = await client.query(
        `INSERT INTO boxd_connections (user_id, key_version, iv, ciphertext, outer_version)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id) DO UPDATE SET
           key_version = excluded.key_version,
           iv = excluded.iv,
           ciphertext = excluded.ciphertext,
           outer_version = excluded.outer_version,
           updated_at = now()
         WHERE boxd_connections.user_id = $1
           AND NOT EXISTS (SELECT 1 FROM boxd_identity WHERE user_id=$1)
           AND NOT EXISTS (SELECT 1 FROM hosts WHERE user_id = $1)
           AND NOT EXISTS (
             SELECT 1 FROM services WHERE user_id = $1 AND state IN ('pending', 'cleanup_required', 'deleting')
           ) AND NOT EXISTS (
             SELECT 1 FROM upgrades WHERE user_id = $1
               AND state IN ('rehearsing', 'awaiting_confirmation', 'applying', 'recovery_required')
           )`,
        [userId, key.version, key.iv, key.ciphertext, key.outer],
      )
      return result.rowCount === 1
    },
    async read(userId: string) {
      const result = await client.query<EncryptedKey>(
        "SELECT key_version AS version, outer_version AS outer, iv, ciphertext FROM boxd_connections WHERE user_id = $1",
        [userId],
      )
      return result.rows[0]
    },
    /** Maintenance only: every user's keys that aren't under this post-quantum key version. */
    async stale(outer: number) {
      const result = await client.query<{ user: string; key: EncryptedKey }>(
        `SELECT user_id::text AS user, jsonb_build_object('version', key_version, 'outer', outer_version,
           'iv', iv, 'ciphertext', ciphertext) AS key
         FROM boxd_connections WHERE outer_version IS DISTINCT FROM $1
         UNION ALL SELECT user_id::text||':'||id::text AS user,sealed AS key FROM connectors
         WHERE sealed IS NOT NULL AND (sealed->>'outer')::integer IS DISTINCT FROM $1`,
        [outer],
      )
      return result.rows
    },
    /** Swaps only the post-quantum layer, and only if the key wasn't replaced meanwhile. */
    async rewrap(userId: string, from: EncryptedKey, to: EncryptedKey) {
      if (userId.includes(":")) {
        const [owner, id] = userId.split(":")
        return (
          (
            await client.query(
              "UPDATE connectors SET sealed=$4 WHERE user_id=$1 AND id=$2 AND sealed->>'ciphertext'=$3",
              [owner, id, from.ciphertext, to],
            )
          ).rowCount === 1
        )
      }
      const result = await client.query(
        "UPDATE boxd_connections SET outer_version=$3, ciphertext=$4 WHERE user_id=$1 AND ciphertext=$2",
        [userId, from.ciphertext, to.outer, to.ciphertext],
      )
      return result.rowCount === 1
    },
    close: () => client.end(),
  }
}

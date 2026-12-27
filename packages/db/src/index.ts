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
  iv: string
  ciphertext: string
}

export async function connect(connectionString: string) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000 })
  await client.connect()
  return {
    auth: auth(client),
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
      ) INSERT INTO boxd_connections(user_id,key_version,iv,ciphertext) SELECT user_id,$3,$4,$5 FROM linked
      ON CONFLICT(user_id) DO UPDATE SET key_version=excluded.key_version,iv=excluded.iv,ciphertext=excluded.ciphertext,updated_at=now()`,
          [user, boxd, key.version, key.iv, key.ciphertext],
        )
        .catch((error: unknown) => {
          if (error instanceof Error && "code" in error && error.code === "23505") return null
          throw error
        })
      return result?.rowCount === 1
    },
    async save(userId: string, key: EncryptedKey) {
      const result = await client.query(
        `INSERT INTO boxd_connections (user_id, key_version, iv, ciphertext)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE SET
           key_version = excluded.key_version,
           iv = excluded.iv,
           ciphertext = excluded.ciphertext,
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
        [userId, key.version, key.iv, key.ciphertext],
      )
      return result.rowCount === 1
    },
    async read(userId: string) {
      const result = await client.query<EncryptedKey>(
        "SELECT key_version AS version, iv, ciphertext FROM boxd_connections WHERE user_id = $1",
        [userId],
      )
      return result.rows[0]
    },
    close: () => client.end(),
  }
}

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
    upgrades: (userId: string, serviceId: string) => upgrades(client, userId, serviceId),
    services: (userId: string) => services(client, userId),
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

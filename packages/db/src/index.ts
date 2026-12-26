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
    async save(userId: string, key: EncryptedKey) {
      await client.query(
        `INSERT INTO boxd_connections (user_id, key_version, iv, ciphertext)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE SET
           key_version = excluded.key_version,
           iv = excluded.iv,
           ciphertext = excluded.ciphertext,
           updated_at = now()
         WHERE boxd_connections.user_id = $1`,
        [userId, key.version, key.iv, key.ciphertext],
      )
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

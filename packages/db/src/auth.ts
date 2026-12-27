import type { Client } from "pg"

export function auth(client: Client) {
  return {
    async issue(email: string, proof: string, ip: string) {
      const limit = await client.query(
        `INSERT INTO login_limits(bucket) VALUES ($1)
 ON CONFLICT(bucket) DO UPDATE SET
 hits=CASE WHEN login_limits.expires<=now() THEN 1 ELSE login_limits.hits+1 END,
 expires=CASE WHEN login_limits.expires<=now() THEN excluded.expires ELSE login_limits.expires END
 WHERE login_limits.hits<20 OR login_limits.expires<=now()`,
        [ip],
      )
      if (!limit.rowCount) return false
      const issued = await client.query(
        `INSERT INTO login_codes(email,proof) VALUES($1,$2)
 ON CONFLICT(email) DO UPDATE SET proof=excluded.proof,sent_at=now(),attempts=0
 WHERE login_codes.sent_at <= now()-interval '1 minute'`,
        [email, proof],
      )
      if (!issued.rowCount) return false
      const cleanup = await client.query(
        `INSERT INTO login_limits(bucket) VALUES ('cleanup')
 ON CONFLICT(bucket) DO UPDATE SET expires=excluded.expires
 WHERE login_limits.expires<=now()`,
      )
      if (cleanup.rowCount) await this.prune()
      return true
    },
    async cancel(email: string, proof: string) {
      await client.query("DELETE FROM login_codes WHERE email=$1 AND proof=$2", [email, proof])
    },
    async verify(email: string, proof: string, hash: string) {
      const result = await client.query(
        `WITH attempt AS (
 UPDATE login_codes SET attempts=CASE WHEN proof=$2 THEN 5 ELSE attempts+1 END
 WHERE email=$1 AND attempts<5 AND sent_at>now()-interval '10 minutes' RETURNING proof
 ), account AS (
 INSERT INTO accounts(email) SELECT $1 FROM attempt WHERE proof=$2
 ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id
 ) INSERT INTO sessions(token_hash,user_id) SELECT $3,id FROM account`,
        [email, proof, hash],
      )
      return result.rowCount === 1
    },
    async session(hash: string) {
      const result = await client.query<{ id: string; email: string }>(
        `SELECT id,email FROM sessions JOIN accounts ON accounts.id=sessions.user_id WHERE token_hash=$1 AND expires>now()`,
        [hash],
      )
      return result.rows[0]
    },
    async logout(hash: string) {
      await client.query("DELETE FROM sessions WHERE token_hash=$1", [hash])
    },
    async prune() {
      await client.query("DELETE FROM sessions WHERE expires<=now()")
      await client.query("DELETE FROM login_codes WHERE sent_at<=now()-interval '10 minutes'")
      await client.query("DELETE FROM login_limits WHERE expires<=now()")
    },
  }
}

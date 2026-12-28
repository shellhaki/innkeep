import type { Client } from "pg"
import type { EncryptedKey } from "./index"

export function connectors(db: Client) {
  return {
    async issue(user: string, id: string, name: string, proof: string) {
      // A code nobody used created nothing, so a new command may take over its name.
      await db.query(
        "DELETE FROM connectors WHERE user_id=$1 AND proof IS NOT NULL AND (name=$2 OR expires<=now())",
        [user, name],
      )
      return (
        (
          await db.query(
            `INSERT INTO connectors(user_id,id,name,proof)
    SELECT $1,$2,$3,$4 WHERE NOT EXISTS (SELECT 1 FROM hosts WHERE user_id=$1 AND name=$3)
    AND (SELECT count(*) FROM connectors WHERE user_id=$1 AND expires IS NOT NULL)<10
    ON CONFLICT DO NOTHING`,
            [user, id, name, proof],
          )
        ).rowCount === 1
      )
    },
    // The machine id and capability hash identify the owner before there is a session on the server.
    async owner(id: string, proof: string) {
      return (
        await db.query<{ user: string }>(
          "SELECT user_id AS user FROM connectors WHERE id=$1 AND proof=$2 AND expires>now()",
          [id, proof],
        )
      ).rows[0]?.user
    },
    async redeem(user: string, id: string, proof: string, sealed: EncryptedKey) {
      return (
        (
          await db.query(
            `UPDATE connectors SET proof=NULL,sealed=$4,expires=now()+interval '10 minutes'
    WHERE user_id=$1 AND id=$2 AND proof=$3 AND expires>now()`,
            [user, id, proof, sealed],
          )
        ).rowCount === 1
      )
    },
    async key(user: string, id: string) {
      return (
        await db.query<{ sealed: EncryptedKey }>(
          "SELECT sealed FROM connectors WHERE user_id=$1 AND id=$2 AND sealed IS NOT NULL AND expires IS NULL",
          [user, id],
        )
      ).rows[0]?.sealed
    },
    async finish(user: string, id: string, vcpu: number, memory: number) {
      return (
        (
          await db.query(
            `WITH confirmed AS (
    UPDATE connectors SET expires=NULL WHERE user_id=$1 AND id=$2 AND sealed IS NOT NULL AND (expires>now() OR expires IS NULL) RETURNING name)
    INSERT INTO hosts(user_id,id,remote,name,region,vcpu,memory)
    SELECT $1,$2,'own-'||replace($2::uuid::text,'-',''),name,'Your server',$3,$4 FROM confirmed
    ON CONFLICT(id) DO UPDATE SET memory=excluded.memory,vcpu=excluded.vcpu
    WHERE hosts.user_id=$1 AND hosts.memory IS NOT NULL AND hosts.job IS NULL`,
            [user, id, vcpu, memory],
          )
        ).rowCount === 1
      )
    },
    async pending(id: string, proof: string) {
      return (
        await db.query<{ user: string; sealed: EncryptedKey }>(
          `SELECT user_id AS user,sealed FROM connectors
    WHERE id=$1 AND sealed IS NOT NULL AND (expires>now() OR expires IS NULL) AND sealed->>'confirmation'=$2`,
          [id, proof],
        )
      ).rows[0]
    },
    async expired() {
      await db.query("DELETE FROM connectors WHERE expires<=now() AND proof IS NOT NULL")
      return (
        await db.query<{ id: string; user: string }>(
          "SELECT id,user_id AS user FROM connectors WHERE expires<=now() ORDER BY expires LIMIT 5",
        )
      ).rows
    },
    async unfinished() {
      return !!(await db.query("SELECT 1 FROM connectors WHERE sealed IS NOT NULL AND expires IS NOT NULL LIMIT 1"))
        .rowCount
    },
    async forget(user: string, id: string) {
      await db.query(`DELETE FROM connectors WHERE user_id=$1 AND id=$2 AND expires<=now()`, [user, id])
    },
  }
}

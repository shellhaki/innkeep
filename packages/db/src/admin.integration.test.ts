import { expect, it } from "vitest"
import { Client } from "pg"
import { admin, type Overview } from "./admin"

const url = process.env.INNKEEP_TEST_DATABASE_URL

it.skipIf(!url)("counts across users without exposing who they are", async () => {
  // The other test files use the same database, so keep this one's rows inside a transaction.
  const pg = new Client({ connectionString: url })
  await pg.connect()
  try {
    await pg.query("BEGIN ISOLATION LEVEL REPEATABLE READ")
    const before = await admin(pg).overview()
    const email = crypto.randomUUID() + "@example.test"
    const user = (await pg.query("INSERT INTO accounts(email) VALUES($1) RETURNING id", [email])).rows[0].id
    await pg.query("INSERT INTO boxd_connections(user_id,key_version,iv,ciphertext) VALUES($1,1,'x','x')", [user])
    const host = crypto.randomUUID()
    const app = (name: string, phase: string) => ({ name, kind: "memos", phase, slot: 1, version: "1", changed: 1 })
    await pg.query(
      `INSERT INTO hosts(user_id,id,name,region,vcpu,remote,services,agents)
 VALUES($1,$2,'secret-box','Frankfurt',2,$3,$4,$5)`,
      [
        user, host, "remote-" + host,
        JSON.stringify([app("secret-app", "Running"), app("secret-two", "Stopped")]),
        JSON.stringify([{ kind: "codex", phase: "Running", version: "1", configured: true }]),
      ],
    )
    const event = (machine: string, subject: string, step: string, ago: string) =>
      pg.query(
        `INSERT INTO host_events(user_id,operation,machine,subject,step,recorded_at)
 VALUES($1,$2,$3,$4,$5,now()-$6::interval)`,
        [user, crypto.randomUUID(), machine, subject, step, ago],
      )
    await event("secret-box", "secret-box", "Machine created", "2 hours")
    // The name was used, freed and used again. Each life counts once.
    await event("old", "old", "Machine created", "10 hours")
    await event("old", "old", "Machine deleted", "7 hours")
    // Slightly ahead, so events from other test files cannot push it off the short list.
    await event("secret-box", "secret-app", "Installed", "-1 second")
    await event("secret-box", "secret-two", "install failed", "2 minutes")
    const after: Overview = await admin(pg).overview()
    const text = JSON.stringify(after)
    for (const secret of [email, user, host, "secret"]) expect(text).not.toContain(secret)
    const count = (o: Overview, phase: string) => o.services.find((x) => x.phase === phase)?.count ?? 0
    expect(after.users.total - before.users.total).toBe(1)
    expect(after.users.recent - before.users.recent).toBe(1)
    expect(after.users.connected - before.users.connected).toBe(1)
    expect(after.machines.boxd - before.machines.boxd).toBe(1)
    expect(after.machines.memory - before.machines.memory).toBe(8192)
    expect(after.boxd.hours - before.boxd.hours).toBeCloseTo(5, 5)
    expect(count(after, "Running") - count(before, "Running")).toBe(1)
    expect(count(after, "Stopped") - count(before, "Stopped")).toBe(1)
    expect(after.installs.done - before.installs.done).toBe(1)
    expect(after.installs.failed - before.installs.failed).toBe(1)
    expect(after.growth).toHaveLength(30)
    expect(after.growth.at(-1)!.users - before.growth.at(-1)!.users).toBe(1)
    expect(after.growth.at(-1)!.machines - before.growth.at(-1)!.machines).toBe(2)
    expect(after.recent).toContainEqual(expect.objectContaining({ text: "Installed", type: "app", kind: "memos" }))
  } finally {
    await pg.query("ROLLBACK")
    await pg.end()
  }
})

import { expect, it } from "vitest"
import { connect } from "./index"

const url = process.env.INNKEEP_TEST_DATABASE_URL
it.skipIf(!url)(
  "serializes mutations, refuses foreign owners and preserves services across retries",
  async () => {
    const db = await connect(url!)
    const peer = await connect(url!)
    const user = crypto.randomUUID()
    const other = crypto.randomUUID()
    try {
      await db.save(user, { version: 1, outer: null, iv: "test", ciphertext: "test" })
      const hosts = db.hosts(user)
      const machine = { name: "test", vcpu: 1, region: "Frankfurt" }
      const [a, b] = await Promise.all([hosts.create(machine), peer.hosts(user).create(machine)])
      expect([a, b].filter(Boolean)).toHaveLength(1)
      const host = (a ?? b)!
      expect(await db.hosts(other).list()).toEqual([])
      expect(await db.hosts(other).write(host, host.revision)).toBe(false)
      expect(await hosts.remove(host)).toBe(false)
      host.remote = crypto.randomUUID()
      host.job = null
      host.services.push({
        name: "notes",
        kind: "memos",
        slot: 1,
        phase: "Running",
        version: "1",
        changed: 1,
      })
      const old = host.revision
      host.revision = crypto.randomUUID()
      expect(await hosts.write(host, old)).toBe(true)
      expect(await peer.hosts(user).write(host, old)).toBe(false)
      expect(await hosts.remove(host)).toBe(false)
      expect(await db.save(user, { version: 1, outer: null, iv: "changed", ciphertext: "changed" })).toBe(false)
      expect((await hosts.list())[0]?.services).toEqual(host.services)
    } finally {
      await db.close()
      await peer.close()
    }
  },
)

it.skipIf(!url)("redeems once across connections, throttles attempts and revokes sessions", async () => {
  const db = await connect(url!)
  const peer = await connect(url!)
  const email = crypto.randomUUID() + "@example.test"
  const ip = crypto.randomUUID()
  const token = crypto.randomUUID()
  try {
    expect(await db.auth.issue(email, "code", ip)).toBe(true)
    expect(await db.auth.issue(email, "another", ip)).toBe(false)
    const pair = await Promise.all([
      db.auth.verify(email, "code", token),
      peer.auth.verify(email, "code", token + "b"),
    ])
    expect(pair.filter(Boolean)).toHaveLength(1)
    const valid = pair[0] ? token : token + "b"
    expect((await db.auth.session(valid))?.email).toBe(email)
    await db.auth.logout(valid)
    expect(await db.auth.session(valid)).toBeUndefined()
    expect(await peer.auth.issue("x" + email, "real", ip)).toBe(true)
    for (let i = 0; i < 5; i++) expect(await db.auth.verify("x" + email, "wrong", token)).toBe(false)
    expect(await db.auth.verify("x" + email, "real", token)).toBe(false)
  } finally {
    await db.close()
    await peer.close()
  }
})

it.skipIf(!url)(
  "permanently binds Boxd identity in both directions and allows only same-account rotation",
  async () => {
    const db = await connect(url!)
    const peer = await connect(url!)
    const key = { version: 1, outer: null, iv: "test", ciphertext: "original" }
    const id = crypto.randomUUID()
    async function login() {
      const email = crypto.randomUUID() + "@example.test"
      const session = crypto.randomUUID()
      await db.auth.issue(email, "code", email)
      await db.auth.verify(email, "code", session)
      return (await db.auth.session(session))!.id
    }
    try {
      const a = await login(),
        b = await login()
      const results = await Promise.all([db.link(a, id, key), peer.link(b, id, key)])
      expect(results.filter(Boolean)).toHaveLength(1)
      const owner = results[0] ? a : b
      expect(await db.link(owner, crypto.randomUUID(), key)).toBe(false)
      expect(await db.save(owner, key)).toBe(false)
      expect(await db.link(owner, id, { ...key, ciphertext: "rotated" })).toBe(true)
      expect((await db.read(owner))?.ciphertext).toBe("rotated")
    } finally {
      await db.close()
      await peer.close()
    }
  },
)

it.skipIf(!url)("enforces a shared hourly send cap and expires codes and sessions", async () => {
  const { Client } = await import("pg")
  const raw = new Client({ connectionString: url! })
  await raw.connect()
  const db = await connect(url!)
  const id = crypto.randomUUID()
  const email = id + "@example.test"
  try {
    for (let i = 0; i < 20; i++) expect(await db.auth.issue(i + email, "test", id)).toBe(true)
    expect(await db.auth.issue(email, "test", id)).toBe(false)
    await raw.query("UPDATE login_codes SET sent_at=now()-interval '11 minutes' WHERE email=$1", [
      "0" + email,
    ])
    expect(await db.auth.verify("0" + email, "test", id)).toBe(false)
    expect(await db.auth.verify("1" + email, "test", id)).toBe(true)
    await raw.query("UPDATE sessions SET expires=now()-interval '1 second' WHERE token_hash=$1", [id])
    expect(await db.auth.session(id)).toBeUndefined()
    await raw.query("UPDATE login_limits SET expires=now() WHERE bucket='cleanup'")
    expect(await db.auth.issue(email, "test", crypto.randomUUID())).toBe(true)
    expect((await raw.query("SELECT 1 FROM sessions WHERE token_hash=$1", [id])).rowCount).toBe(0)
    expect((await raw.query("SELECT 1 FROM login_codes WHERE email=$1", ["0" + email])).rowCount).toBe(0)
  } finally {
    await db.close()
    await raw.end()
  }
})

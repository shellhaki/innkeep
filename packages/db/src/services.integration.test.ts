import { Client } from "pg"
import { expect, it } from "vitest"
import { services } from "./services"
import { upgrades } from "./upgrades"

const url = process.env.INNKEEP_TEST_DATABASE_URL

it.skipIf(!url)("serializes deletion and upgrade reservations for the same service", async () => {
  const owner = crypto.randomUUID()
  const other = crypto.randomUUID()
  const first = new Client({ connectionString: url })
  const second = new Client({ connectionString: url })
  await first.connect()
  try {
    await second.connect()
    await first.query(
      "INSERT INTO boxd_connections (user_id, key_version, iv, ciphertext) VALUES ($1, 1, 'test', 'test')",
      [owner],
    )
    const store = services(first, owner)
    for (const kind of ["memos", "n8n", "uptime-kuma"]) {
      const request = crypto.randomUUID()
      const row = await store.reserve(request, kind)
      if (!row) throw new Error("Missing reservation")
      const { id, name } = row
      expect(await store.reserve(request, kind)).toEqual(row)
      expect(await store.reserve(request, kind === "n8n" ? "memos" : "n8n")).toBeUndefined()
      await store.update(id, "ready", crypto.randomUUID(), "https://example.com")
      expect(await services(second, other).beginDelete(id, name)).toBeUndefined()
      expect(await store.beginDelete(id, name + "x")).toBeUndefined()
      const jobs = upgrades(second, owner, id)
      const [deletion, upgrade] = await Promise.all([
        store.beginDelete(id, name),
        jobs.reserve(crypto.randomUUID(), "test"),
      ])
      expect(Number(Boolean(deletion)) + Number(Boolean(upgrade))).toBe(1)
      if (upgrade) {
        expect(await store.beginDelete(id, name)).toBeUndefined()
        await jobs.set(upgrade.id, "failed")
        expect(await store.beginDelete(id, name)).toBeDefined()
      }
      expect(await jobs.reserve(crypto.randomUUID(), "test")).toBeUndefined()
      expect((await store.get(id))?.url).toBeNull()
      await store.finishDelete(id)
      expect((await store.beginDelete(id, name))?.state).toBe("deleted")
    }
    expect(await store.list()).toEqual([])
  } finally {
    try {
      for (const table of ["upgrades", "services", "boxd_connections"]) {
        await first.query("DELETE FROM " + table + " WHERE user_id = $1", [owner])
      }
    } finally {
      await Promise.all([first.end(), second.end()])
    }
  }
})

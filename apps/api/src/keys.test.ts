import { expect, it } from "vitest"
import { connect } from "@innkeep/db"
import { openKey, reseal, seal } from "./keys"
import { resealAll } from "./reseal"

const ring = (active: number, a: string, b: string) =>
  JSON.stringify({ active, keys: { 1: btoa(a.repeat(32)), 2: btoa(b.repeat(32)) } })
const rings = { KEYRING: ring(1, "a", "b"), QUANTUM_KEYRING: ring(1, "c", "d") }
// Saved by the release before the post-quantum layer, with KEYRING version 1.
async function legacy(user: string) {
  const iv = new Uint8Array(12)
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("a".repeat(32)), "AES-GCM", false, [
    "encrypt",
  ])
  const additionalData = new TextEncoder().encode(`boxd:${user}:1`)
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    new TextEncoder().encode("private"),
  )
  const encode = (b: Uint8Array) => btoa(String.fromCharCode(...b))
  return { version: 1, outer: null, iv: encode(iv), ciphertext: encode(new Uint8Array(bytes)) }
}

it("randomizes identical keys and supports rotation of both layers", async () => {
  const first = await seal(rings, "a", "private")
  const second = await seal(rings, "a", "private")
  expect(first.outer).toBe(1)
  expect(first.iv).not.toBe(second.iv)
  expect(first.ciphertext).not.toBe(second.ciphertext)
  const rotated = { KEYRING: ring(2, "a", "b"), QUANTUM_KEYRING: ring(2, "c", "d") }
  expect(await openKey(rotated, "a", first)).toBe("private")
  const moved = await reseal(rotated.QUANTUM_KEYRING, "a", first)
  expect(moved.outer).toBe(2)
  expect(await openKey(rotated, "a", moved)).toBe("private")
})

it("rejects swapped users, corrupted ciphertext and altered versions", async () => {
  const key = await seal(rings, "a", "private")
  await expect(openKey(rings, "b", key)).rejects.toThrow()
  await expect(openKey(rings, "a", { ...key, ciphertext: btoa("broken") })).rejects.toThrow()
  await expect(openKey(rings, "a", { ...key, version: 2 })).rejects.toThrow()
  await expect(openKey(rings, "a", { ...key, outer: 2 })).rejects.toThrow()
  await expect(openKey(rings, "a", { ...key, outer: null })).rejects.toThrow()
})

it("needs both keyrings", async () => {
  const key = await seal(rings, "a", "private")
  await expect(openKey({ ...rings, KEYRING: ring(1, "x", "x") }, "a", key)).rejects.toThrow()
  await expect(openKey({ ...rings, QUANTUM_KEYRING: ring(1, "x", "x") }, "a", key)).rejects.toThrow()
})

it.skipIf(!process.env.INNKEEP_TEST_DATABASE_URL)("wraps saved keys once and keeps them readable", async () => {
  const url = process.env.INNKEEP_TEST_DATABASE_URL!
  const db = await connect(url)
  const user = crypto.randomUUID()
  try {
    const old = await legacy(user)
    await db.save(user, old)
    expect(await openKey(rings, user, (await db.read(user))!)).toBe("private")
    // Other suites share this database, so wrap only this user's record.
    const only = { ...db, stale: async (n: number) => (await db.stale(n)).filter((row) => row.user === user) }
    expect(await resealAll(only, rings.QUANTUM_KEYRING)).toEqual({ found: 1, moved: 1 })
    expect(await resealAll(only, rings.QUANTUM_KEYRING)).toEqual({ found: 0, moved: 0 })
    expect(await db.rewrap(user, old, old)).toBe(false)
    const saved = (await db.read(user))!
    expect(saved.outer).toBe(1)
    expect(await openKey(rings, user, saved)).toBe("private")
  } finally {
    await db.close()
  }
})

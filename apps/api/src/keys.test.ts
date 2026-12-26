import { expect, it } from "vitest"
import { openKey, seal } from "./keys"

const keys = { 1: btoa("a".repeat(32)), 2: btoa("b".repeat(32)) }
const config = JSON.stringify({ active: 1, keys })

it("randomizes identical keys and supports rotation", async () => {
  const first = await seal(config, "a", "private")
  const second = await seal(config, "a", "private")
  expect(first.iv).not.toBe(second.iv)
  expect(first.ciphertext).not.toBe(second.ciphertext)
  expect(await openKey(JSON.stringify({ active: 2, keys }), "a", first)).toBe("private")
})

it("rejects swapped users, corrupted ciphertext and altered versions", async () => {
  const key = await seal(config, "a", "private")
  await expect(openKey(config, "b", key)).rejects.toThrow()
  await expect(openKey(config, "a", { ...key, ciphertext: btoa("broken") })).rejects.toThrow()
  await expect(openKey(config, "a", { ...key, version: 2 })).rejects.toThrow()
})

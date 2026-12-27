import { open, publicKeyOf, seal as wrap } from "@envilabs/crypto"
import type { EncryptedKey } from "@innkeep/db"
import { z } from "zod"

export type Keyrings = { KEYRING: string; QUANTUM_KEYRING: string }

const encoder = new TextEncoder()
const keyring = z.object({
  active: z.number().int().positive(),
  keys: z.record(z.string(), z.base64()),
})

function decode(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0))
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
}

function rawKey(value: string | undefined) {
  if (!value) throw new Error("Missing key version")
  const raw = decode(value)
  if (raw.length !== 32) throw new Error("Invalid key size")
  return raw
}

const importKey = (value: string | undefined) =>
  crypto.subtle.importKey("raw", rawKey(value), "AES-GCM", false, ["encrypt", "decrypt"])

function parameters(userId: string, version: number, iv: Uint8Array<ArrayBuffer>) {
  return { name: "AES-GCM", iv, additionalData: encoder.encode(`boxd:${userId}:${version}`) }
}

const context = (userId: string, stored: { version: number }, outer: number) =>
  `innkeep|boxd|${userId}|${stored.version}|${outer}`

async function unwrap(config: string, userId: string, stored: EncryptedKey) {
  const box = decode(stored.ciphertext)
  if (stored.outer === null) return box
  const { keys } = keyring.parse(JSON.parse(config))
  return open(rawKey(keys[stored.outer]), box, context(userId, stored, stored.outer))
}

/** Puts the stored ciphertext under the active post-quantum key. The Boxd key itself stays encrypted. */
export async function reseal(config: string, userId: string, stored: EncryptedKey): Promise<EncryptedKey> {
  const { active, keys } = keyring.parse(JSON.parse(config))
  const inner = await unwrap(config, userId, stored)
  const box = await wrap(publicKeyOf(rawKey(keys[active])), inner, context(userId, stored, active))
  return { ...stored, outer: active, ciphertext: encode(box) }
}

/** AES-256-GCM first, then X25519 with ML-KEM-768. Either layer alone keeps the key secret. */
export async function seal(rings: Keyrings, userId: string, value: string): Promise<EncryptedKey> {
  const { active, keys } = keyring.parse(JSON.parse(rings.KEYRING))
  const key = await importKey(keys[active])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(parameters(userId, active, iv), key, encoder.encode(value))
  const inner = { version: active, outer: null, iv: encode(iv), ciphertext: encode(new Uint8Array(bytes)) }
  return reseal(rings.QUANTUM_KEYRING, userId, inner)
}

export async function openKey(rings: Keyrings, userId: string, stored: EncryptedKey) {
  const { keys } = keyring.parse(JSON.parse(rings.KEYRING))
  const key = await importKey(keys[stored.version])
  const params = parameters(userId, stored.version, decode(stored.iv))
  const value = await crypto.subtle.decrypt(params, key, await unwrap(rings.QUANTUM_KEYRING, userId, stored))
  return new TextDecoder().decode(value)
}

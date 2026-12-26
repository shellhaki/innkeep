import type { EncryptedKey } from "@innkeep/db"
import { z } from "zod"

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

async function importKey(value: string | undefined) {
  if (!value) throw new Error("Missing key version")
  const raw = decode(value)
  if (raw.length !== 32) throw new Error("Invalid key size")
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"])
}

function parameters(userId: string, version: number, iv: Uint8Array<ArrayBuffer>) {
  return { name: "AES-GCM", iv, additionalData: encoder.encode(`boxd:${userId}:${version}`) }
}

export async function seal(config: string, userId: string, value: string): Promise<EncryptedKey> {
  const { active, keys } = keyring.parse(JSON.parse(config))
  const key = await importKey(keys[active])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(parameters(userId, active, iv), key, encoder.encode(value))
  return { version: active, iv: encode(iv), ciphertext: encode(new Uint8Array(bytes)) }
}

export async function openKey(config: string, userId: string, stored: EncryptedKey) {
  const { keys } = keyring.parse(JSON.parse(config))
  const key = await importKey(keys[stored.version])
  const params = parameters(userId, stored.version, decode(stored.iv))
  const value = await crypto.subtle.decrypt(params, key, decode(stored.ciphertext))
  return new TextDecoder().decode(value)
}

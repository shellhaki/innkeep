import { Hono } from "hono"
import { getCookie, setCookie } from "hono/cookie"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"
import { connect } from "@innkeep/db"
import { boxdIdentity } from "@innkeep/drivers"
import { seal } from "./keys"
import type { Bindings } from "./index"
import { digest } from "./metrics"

const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const address = z.strictObject({ email })
const check = address.extend({ code: z.string().regex(/^\d{6}$/) })
const link = z.strictObject({
  apiKey: z
    .string()
    .regex(/^bxd_[a-zA-Z0-9_-]+$/)
    .max(512),
  confirm: z.literal(true),
})
const cookie = "__Host-innkeep"
const options = { secure: true, httpOnly: true, sameSite: "Strict", path: "/" } as const
const lifetime = 7 * 86400
const random = () => crypto.randomUUID().replaceAll("-", "")
const code = () => {
  let value: number
  do {
    value = crypto.getRandomValues(new Uint32Array(1))[0]!
  } while (value >= 4294000000)
  return (value % 1000000).toString().padStart(6, "0")
}
async function proof(secret: string, email: string, code: string) {
  if (!secret || secret.length < 32) throw new Error("Missing signing secret")
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(JSON.stringify(["login", email, code])))
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
}
export const browser = new Hono<{ Bindings: Bindings; Variables: { userId: string; email: string } }>()
browser.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store")
  return next()
})
browser.use("*", bodyLimit({ maxSize: 2048, onError: (c) => c.body(null, 413) }))
browser.post("/code", async (c) => {
  const input = address.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const { EMAIL_FROM, RESEND_API_KEY, SERVICE_SECRET } = c.env
  if (!EMAIL_FROM || !RESEND_API_KEY) return c.body(null, 503)
  const { email } = input.data
  const otp = code()
  const hash = await proof(SERVICE_SECRET, email, otp)
  const ip = await digest(c.req.header("X-Client-IP") ?? "unknown")
  const db = await connect(c.env.DB.connectionString)
  const ok = await db.auth.issue(email, hash, ip).finally(db.close)
  if (!ok) return c.body(null, 429)
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json", "User-Agent": "Innkeep/1.0" },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [email],
      subject: "Sign in to Innkeep",
      text:
        "Your Innkeep code is " +
        otp +
        ". It expires in 10 minutes. If you did not request this, ignore this email.",
    }),
  }).catch(() => null)
  if (response?.ok) return c.body(null, 204)
  console.error("Sign-in email delivery failed", response?.status ?? "network")
  const cleanup = await connect(c.env.DB.connectionString)
  await cleanup.auth.cancel(email, hash).finally(cleanup.close)
  return c.body(null, 502)
})
browser.post("/verify", async (c) => {
  const input = check.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const { email, code } = input.data
  const token = random() + random()
  const hashed = await digest(token)
  const hash = await proof(c.env.SERVICE_SECRET, email, code)
  const db = await connect(c.env.DB.connectionString)
  const ok = await db.auth.verify(email, hash, hashed).finally(db.close)
  if (!ok) return c.body(null, 401)
  setCookie(c, cookie, token, { ...options, maxAge: lifetime })
  return c.body(null, 204)
})
browser.use("*", async (c, next) => {
  const token = getCookie(c, cookie)
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return c.body(null, 401)
  const hash = await digest(token)
  const db = await connect(c.env.DB.connectionString)
  const user = await db.auth.session(hash).finally(db.close)
  if (!user) return c.body(null, 401)
  c.set("userId", user.id)
  c.set("email", user.email)
  return next()
})
browser.post("/logout", async (c) => {
  const hash = await digest(getCookie(c, cookie)!)
  const db = await connect(c.env.DB.connectionString)
  await db.auth.logout(hash).finally(db.close)
  setCookie(c, cookie, "", { ...options, maxAge: 0 })
  return c.body(null, 204)
})
browser.put("/boxd", async (c) => {
  const input = link.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const account = await boxdIdentity(input.data.apiKey).catch(() => null)
  if (!account) return c.body(null, 422)
  const user = c.get("userId")
  const key = await seal(c.env.KEYRING, user, input.data.apiKey)
  const db = await connect(c.env.DB.connectionString)
  const ok = await db.link(user, account, key).finally(db.close)
  return c.body(null, ok ? 204 : 409)
})

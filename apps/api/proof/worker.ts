import { z } from "zod"
import { proveLifecycle } from "@innkeep/drivers/proof"

const settings = z.object({
  PROOF_EXISTING_COUNT: z.enum(["0", "1"]).default("0"),
  BOXD_TEST_KEY: z.string().min(1),
  PROOF_TOKEN: z.string().min(32),
})

const confirmation = z.object({
  destroy: z.tuple([z.literal("innkeep-proof"), z.literal("innkeep-copy")]),
}).strict()

export default {
  async fetch(request: Request, env: unknown) {
    const url = new URL(request.url)
    const config = settings.safeParse(env)
    if (
      request.method !== "POST" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/proof" ||
      !config.success ||
      request.headers.get("Authorization") !== `Bearer ${config.data.PROOF_TOKEN}`
    ) return new Response(null, { status: 404 })

    const body = await request.json().catch(() => null)
    if (!confirmation.safeParse(body).success) return new Response(null, { status: 400 })

    try {
      const result = await proveLifecycle(config.data.BOXD_TEST_KEY, Number(config.data.PROOF_EXISTING_COUNT))
      const passed = result.stage === "complete" && result.cleanup === "verified"
      return Response.json(result, { status: passed ? 200 : 502 })
    } catch {
      return new Response(null, { status: 502 })
    }
  },
}

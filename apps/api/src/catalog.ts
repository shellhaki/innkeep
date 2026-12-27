import { z } from "zod"

export const serviceKind = z.enum(["n8n", "memos", "uptime-kuma"])

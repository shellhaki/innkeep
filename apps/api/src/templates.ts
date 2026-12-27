import type { ServiceKind } from "@innkeep/drivers"
import memos from "../../../templates/memos/compose.yaml"
import n8n from "../../../templates/n8n/compose.yaml"
import kuma from "../../../templates/uptime-kuma/compose.yaml"

export const templates: Record<ServiceKind, string> = { memos, n8n, "uptime-kuma": kuma }

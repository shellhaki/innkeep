import installer from "../../connector/connect.txt"
import source from "../generated/connector.txt"
import { digest } from "./metrics"
import { cleanExpired } from "./enrollment"
import api from "./index"

import { serve } from "./proxy"
import type { Bindings } from "./index"
export default {
  scheduled(_event: ScheduledController, env: Bindings) {
    return cleanExpired(env)
  },
  async fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    if (request.url === "https://internal/connect.sh" && request.method === "GET")
      return new Response(
        installer.replace("@@DIGEST@@", await digest(source + "\n")).replace("@@SOURCE@@", () => source),
        { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } },
      )
    return ["internal", "localhost", "127.0.0.1"].includes(new URL(request.url).hostname)
      ? api.fetch(request, env, ctx)
      : serve(request, env).catch(() => new Response("Service unavailable", { status: 502 }))
  },
}
export { ProvisionService } from "./workflow"
export { Runner } from "./runner"
export { Metrics } from "./metrics"
export { UpgradeService } from "./upgrade"
export { ManageHost } from "./host-workflow"

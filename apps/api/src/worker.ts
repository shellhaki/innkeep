import api from "./index"

import { serve } from "./proxy"
import type { Bindings } from "./index"
export default {
  fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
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

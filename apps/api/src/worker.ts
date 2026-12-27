import { connect } from "@innkeep/db"
import api, { type Bindings } from "./index"

export default {
  fetch: api.fetch,
  async scheduled(_event: ScheduledController, env: Bindings) {
    const db = await connect(env.DB.connectionString)
    await db.auth.prune().finally(db.close)
  },
}
export { ProvisionService } from "./workflow"
export { Metrics } from "./metrics"
export { UpgradeService } from "./upgrade"
export { ManageHost } from "./host-workflow"

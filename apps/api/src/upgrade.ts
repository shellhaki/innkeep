import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { connect } from "@innkeep/db"
import { catalog, upgradeDriver, type ServiceKind } from "@innkeep/drivers"
import { templates } from "./templates"
import { serviceKind } from "./catalog"
import type { Bindings } from "./index"
import { openKey } from "./keys"
import { upgradePlan, upgradeTasks } from "./upgrade-plan"

export type Upgrade = { userId: string; serviceId: string; upgradeId: string; kind: ServiceKind }

export class UpgradeService extends WorkflowEntrypoint<Bindings, Upgrade> {
  async run(event: WorkflowEvent<Upgrade>, step: WorkflowStep) {
    const { userId, serviceId, upgradeId } = event.payload
    const kind = serviceKind.parse(event.payload.kind)
    const dbUrl = this.env.DB.connectionString
    await upgradePlan(
      name => step.do(name, {
        retries: { limit: /^(check|start|wait)/.test(name) ? 40 : 3, delay: "5 seconds", backoff: "constant" },
        timeout: "3 minutes",
      }, async () => {
        const db = await connect(dbUrl)
        try {
          const upgrade = await db.upgrades(userId, serviceId).get(upgradeId)
          const key = await db.read(userId)
          if (!upgrade || !key || upgrade.kind !== kind || upgrade.target_image !== catalog[kind].targetImage) throw new Error("Invalid upgrade")
          const driver = upgradeDriver(await openKey(this.env.KEYRING, userId, key), {
            serviceId, upgradeId, machineId: upgrade.machine_id,
          }, kind)
          const services = db.services(userId)
          const label = upgradeId + "/" + name
          await services.progress(serviceId, label, false)
          await upgradeTasks[name](driver, templates[kind])
          await services.progress(serviceId, label, true)
        } catch {
          throw new Error("Upgrade step failed")
        } finally {
          await db.close()
        }
      }),
      state => step.do("record " + state, async () => {
        const db = await connect(dbUrl)
        try {
          await db.upgrades(userId, serviceId).set(upgradeId, state)
        } finally {
          await db.close()
        }
      }),
      async () => {
        const event = await step.waitForEvent<{ upgradeId: string; kind: ServiceKind }>("confirmation", {
          type: "confirm", timeout: "24 hours",
        }).catch(() => null)
        return event?.payload.upgradeId === upgradeId
      },
    )
  }
}

import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { connect } from "@innkeep/db"
import { targetImage, upgradeDriver } from "@innkeep/drivers"
import compose from "../../../templates/n8n/compose.yaml"
import type { Bindings } from "./index"
import { openKey } from "./keys"
import { upgradePlan } from "./upgrade-plan"

export type Upgrade = { userId: string; serviceId: string; upgradeId: string }

export class UpgradeN8n extends WorkflowEntrypoint<Bindings, Upgrade> {
  async run(event: WorkflowEvent<Upgrade>, step: WorkflowStep) {
    const { userId, serviceId, upgradeId } = event.payload
    const dbUrl = this.env.DB.connectionString
    await upgradePlan(
      (name, action) => step.do(name, {
        retries: { limit: /^(check|start|wait)/.test(name) ? 40 : 3, delay: "5 seconds", backoff: "constant" },
        timeout: "3 minutes",
      }, async () => {
        const db = await connect(dbUrl)
        try {
          const upgrade = await db.upgrades(userId, serviceId).get(upgradeId)
          const key = await db.read(userId)
          if (!upgrade || !key || upgrade.target_image !== targetImage) throw new Error("Invalid upgrade")
          const driver = upgradeDriver(await openKey(this.env.KEYRING, userId, key), {
            serviceId, upgradeId, machineId: upgrade.machine_id,
          })
          const services = db.services(userId)
          const label = upgradeId + "/" + name
          await services.progress(serviceId, label, false)
          await action(driver)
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
        const event = await step.waitForEvent<{ upgradeId: string }>("confirmation", {
          type: "confirm", timeout: "24 hours",
        }).catch(() => null)
        return event?.payload.upgradeId === upgradeId
      },
      compose,
    )
  }
}

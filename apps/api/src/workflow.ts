import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { connect } from "@innkeep/db"
import { serviceDriver, type ServiceKind } from "@innkeep/drivers"
import collector from "../generated/collector.txt"
import collectorCompose from "../../collector/compose.yaml"
import { templates } from "./templates"
import { serviceKind } from "./catalog"
import type { Bindings } from "./index"
import { openKey } from "./keys"

export type Provision = { userId: string; serviceId: string; kind: ServiceKind }

export class ProvisionService extends WorkflowEntrypoint<Bindings, Provision> {
  async run(event: WorkflowEvent<Provision>, step: WorkflowStep) {
    const { userId, serviceId } = event.payload
    const kind = serviceKind.parse(event.payload.kind)
    const compose = templates[kind]
    const execute = (name: string, task: (driver: ReturnType<typeof serviceDriver>) => Promise<string>) =>
      step.do(name, {
        retries: {
          limit: name === "health" || name === "first sample" ? 40 : 3,
          delay: "5 seconds",
          backoff: "constant",
        },
      }, async () => {
        const db = await connect(this.env.DB.connectionString)
        try {
          const services = db.services(userId)
          await services.progress(serviceId, name, false)
          const key = await db.read(userId)
          if (!key) throw new Error("Disconnected")
          const driver = serviceDriver(await openKey(this.env.KEYRING, userId, key), serviceId, kind)
          const result = await task(driver)
          if (name === "allocate") await services.update(serviceId, "pending", result)
          await services.progress(serviceId, name, true)
          return result
        } catch {
          throw new Error("Provisioning step failed")
        } finally {
          await db.close()
        }
      })

    const finish = (state: "ready" | "failed" | "cleanup_required", url?: string) =>
      step.do("record " + state, async () => {
        const db = await connect(this.env.DB.connectionString)
        try {
          await db.services(userId).update(serviceId, state, undefined, url)
        } finally {
          await db.close()
        }
      })

    try {
      const id = await execute("allocate", driver => driver.allocate())
      await execute("secure", async driver => { await driver.secure(id); return id })
      await execute("start", async driver => { await driver.start(id, compose); return id })
      const url = await execute("health", driver => driver.healthy(id))
      if (this.env.METRICS_ORIGIN) {
        const origin = new URL(this.env.METRICS_ORIGIN)
        if (origin.protocol !== "https:") throw new Error("HTTPS required")
        await execute("collector", async driver => {
          const endpoint = new URL("/metrics/" + encodeURIComponent(id) + "/samples", origin)
          const hash = await driver.collector(id, endpoint.href, collectorCompose, collector)
          const result = await this.env.METRICS.getByName(id).fetch("https://metrics/collector", {
            method: "PUT", body: hash,
          })
          if (!result.ok) throw new Error("Registration failed")
          return id
        })
        await execute("first sample", async () => {
          const result = await this.env.METRICS.getByName(id).fetch("https://metrics/ready")
          if (!result.ok) throw new Error("Waiting for collector")
          return id
        })
      }
      await execute("retain", async driver => {
        await driver.retain(id)
        return id
      })
      await finish("ready", url)
    } catch {
      await finish("cleanup_required")
      await execute("cleanup", async driver => { await driver.cleanup(); return "removed" })
      await finish("failed")
      throw new Error("Service creation failed")
    }
  }
}

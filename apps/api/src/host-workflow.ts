import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { connect, type Host } from "@innkeep/db"
import { catalog, serviceDriver, scopedCompose, upgradeDriver } from "@innkeep/drivers"
import { type Operation, version } from "./hosts"
import type { Bindings } from "./index"
import { openKey } from "./keys"
import { templates } from "./templates"
import { upgradePlan } from "./upgrade-plan"
import collector from "../generated/collector.txt"
import collectorCompose from "../../collector/compose.yaml"

export class ManageHost extends WorkflowEntrypoint<Bindings, Operation> {
  async run(event: WorkflowEvent<Operation>, step: WorkflowStep) {
    const { user, id, revision } = event.payload
    const load = async () => {
      const db = await connect(this.env.DB.connectionString)
      try {
        const host = (await db.hosts(user).list()).find((h) => h.id === id && h.revision === revision)
        if (!host?.job) throw new Error("Inactive operation")
        return host
      } finally {
        await db.close()
      }
    }
    const run = (name: string, task: (key: string) => Promise<string | void>) =>
      step.do(
        name,
        {
          retries: {
            limit: /^(health|start|check|wait)/.test(name) ? 40 : 3,
            delay: "5 seconds",
            backoff: "constant",
          },
          timeout: "3 minutes",
        },
        async () => {
          try {
            const db = await connect(this.env.DB.connectionString)
            const key = await db.read(user).finally(db.close)
            if (!key) throw new Error()
            const current = await load()
            const result = (await task(await openKey(this.env.KEYRING, user, key))) ?? "ok"
            const log = await connect(this.env.DB.connectionString)
            await log
              .hosts(user)
              .log(current, "Completed · " + name)
              .finally(log.close)
            return result
          } catch {
            throw new Error("Machine operation failed")
          }
        },
      )
    const h = await step.do("read reservation", load)
    const job = h.job!
    const s = h.services.find((x) => x.name === job.service)
    const record = (text: string, final = true, failed = false) =>
      step.do("record " + text, async () => {
        const db = await connect(this.env.DB.connectionString)
        try {
          await db.hosts(user).log(h, text)
          const host: Host = { ...h, job: failed ? { ...job, failed: true } : final ? null : job }
          if (final && !failed) host.revision = crypto.randomUUID()
          if (!(await db.hosts(user).write(host, revision)) && !final) throw new Error("Stale operation")
        } finally {
          await db.close()
        }
      })
    const driver = (key: string) => serviceDriver(key, id, s?.kind)
    if (job.action === "rehearse" && s && h.remote) {
      const machineId = h.remote
      await upgradePlan(
        (name, task) =>
          run(name, (key) =>
            task(upgradeDriver(key, { serviceId: id, machineId, upgradeId: revision, slot: s.slot }, s.kind)),
          ).then(() => undefined),
        async (state) => {
          s.changed = await step.do("time " + state, async () => Date.now())
          s.phase =
            state === "awaiting_confirmation"
              ? "Awaiting approval"
              : state === "applying"
                ? "Applying"
                : state === "rolled_back"
                  ? "Restored"
                  : state === "recovery_required"
                    ? "Failed"
                    : "Running"
          if (state === "succeeded") s.version = version(catalog[s.kind].targetImage)
          await record(
            "Upgrade " + state.replaceAll("_", " "),
            !["awaiting_confirmation", "applying"].includes(state),
            state === "recovery_required",
          )
        },
        async () => {
          const reply = await step
            .waitForEvent<{ revision: string }>("approval", { type: "confirm", timeout: "24 hours" })
            .catch(() => null)
          return reply?.payload.revision === revision
        },
        scopedCompose(s.kind, s.slot, templates[s.kind]),
      )
      return
    }
    try {
      if (job.action === "create") {
        const remote = await run("allocate", (key) => driver(key).allocate(h))
        h.remote = remote
        await run("secure", (key) => driver(key).secure(remote, true))
        if (this.env.METRICS_ORIGIN) {
          const endpoint = new URL(
            "/metrics/" + encodeURIComponent(remote) + "/samples",
            this.env.METRICS_ORIGIN,
          )
          if (endpoint.protocol !== "https:") throw new Error("Invalid collector endpoint")
          await run("collector", async (key) => {
            const hash = await driver(key).collector(remote, endpoint.href, collectorCompose, collector)
            const registered = await this.env.METRICS.getByName(remote).fetch("https://metrics/collector", {
              method: "PUT",
              body: hash,
            })
            if (!registered.ok) throw new Error()
          })
          await run("wait for sample", async () => {
            if (!(await this.env.METRICS.getByName(remote).fetch("https://metrics/ready")).ok)
              throw new Error()
          })
        }
        await run("retain", (key) => driver(key).retain(remote))
        await run("idle", (key) => driver(key).policy(remote, false))
      } else {
        const remote = h.remote
        if (job.action === "delete") {
          if (h.services.length) throw new Error("Occupied host")
          await run("delete empty host", (key) =>
            remote ? driver(key).destroy(remote) : driver(key).cleanup(),
          )
          await step.do("forget host", async () => {
            if (remote) {
              const reset = await this.env.METRICS.getByName(remote).fetch("https://metrics/reset", {
                method: "DELETE",
              })
              if (!reset.ok) throw new Error("Metrics cleanup failed")
            }
            const db = await connect(this.env.DB.connectionString)
            try {
              await db.hosts(user).log(h, "Machine deleted")
              await db.hosts(user).remove(h)
            } finally {
              await db.close()
            }
          })
          return
        }
        if (!remote || !s) throw new Error("Missing host or service")
        const action = job.action
        if (action === "install")
          await run("launch", (key) => driver(key).install(remote, s.slot, templates[s.kind]))
        else if (action !== "rehearse")
          await run(action, (key) => driver(key).control(remote, s.slot, action))
        if (action === "remove") h.services = h.services.filter((x) => x.slot !== s.slot)
        else if (action === "stop") s.phase = "Stopped"
        else {
          s.url = await run("health", (key) => driver(key).checkSlot(remote, s.slot))
          s.phase = "Running"
        }
        s.changed = await step.do("changed", async () => Date.now())
        const always = h.services.some((x) => x.phase !== "Stopped" && catalog[x.kind].keepAwake)
        await run("sleep policy", (key) => driver(key).policy(remote, always))
      }
    } catch {
      h.services = (await step.do("read failure", load)).services
      const failed = h.services.find((app) => app.name === job.service)
      if (failed && job.action === "install") failed.phase = "Failed"
      await record(job.action + " failed", false, true)
      throw new Error("Machine operation failed")
    }
    await record(
      {
        create: "Machine created",
        install: "Installed",
        remove: "Removed",
        stop: "Stopped",
        start: "Started",
        restart: "Restarted",
        rehearse: "Upgrade completed",
        delete: "Deleted",
      }[job.action],
    )
  }
}

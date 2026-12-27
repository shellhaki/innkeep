import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { NonRetryableError } from "cloudflare:workflows"
import { connect, type Host } from "@innkeep/db"
import { catalog, failures, type Failure } from "@innkeep/drivers"
import { type Operation, version } from "./hosts"
import type { Bindings } from "./index"
import type { HostTask } from "./runner"
import { upgradePlan, type UpgradeTask } from "./upgrade-plan"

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
    const run = (name: HostTask | UpgradeTask) =>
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
          const result = await this.env.RUNNER.getByName(id).run({ user, id, revision }, name)
          if (result.ok) return result.value
          const message = "Step failed: " + result.failure
          throw result.terminal ? new NonRetryableError(message) : new Error(message)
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
    if (job.action === "rehearse" && s && h.remote) {
      await upgradePlan(
        async (name) => {
          await run(name)
        },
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
      )
      return
    }
    try {
      if (job.action === "create") {
        h.remote = await run("allocate")
        await run("secure")
        if (this.env.METRICS_ORIGIN) {
          await run("collector")
          await run("wait for sample")
        }
        await run("retain")
        await run("idle")
      } else if (job.action === "delete") {
        await run("delete empty host")
        await run("forget metrics")
        await step.do("forget host", async () => {
          const db = await connect(this.env.DB.connectionString)
          try {
            await db.hosts(user).log(h, "Machine deleted")
            await db.hosts(user).remove(h)
          } finally {
            await db.close()
          }
        })
        return
      } else {
        if (!s || job.action === "rehearse") throw new Error("Missing service")
        await run(job.action === "install" ? "launch" : job.action)
        if (job.action === "remove") h.services = h.services.filter((x) => x.slot !== s.slot)
        else if (job.action === "stop") s.phase = "Stopped"
        else {
          s.url = await run("health")
          s.phase = "Running"
        }
        s.changed = await step.do("changed", async () => Date.now())
        await run("sleep policy")
      }
    } catch (error) {
      const code = error instanceof Error ? /Step failed: (\w+)/.exec(error.message)?.[1] : undefined
      const reason = code && Object.hasOwn(failures, code) ? failures[code as Failure] : failures.unknown
      await step.do("record failure", async () => {
        const db = await connect(this.env.DB.connectionString)
        await db.hosts(user).fail(id, revision, reason).finally(db.close)
      })
      throw new Error(reason)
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

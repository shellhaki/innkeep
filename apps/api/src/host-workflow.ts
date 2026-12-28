import {agents} from "../../../packages/shared/agents"
import { primary, syncDomain } from "./domains"
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers"
import { NonRetryableError } from "cloudflare:workflows"
import { connect, type Host } from "@innkeep/db"
import { catalog, failures, type Failure } from "@innkeep/drivers"
import type { Operation } from "./hosts"
import type { Bindings } from "./index"
import type { HostTask } from "./runner"
import { upgradePlan, type UpgradeTask } from "./upgrade-plan"

export class ManageHost extends WorkflowEntrypoint<Bindings, Operation> {
  async run(event: WorkflowEvent<Operation>, step: WorkflowStep) {
    const { user, id, watch } = event.payload
    const revision = watch ? event.instanceId : event.payload.revision
    if (watch) {
      // One short-lived watcher per ticket exchange, including Socket.IO-only setups.
      for (let i = 0; i < 39; i++) {
        const state = await step.do("Probe " + i, async () =>
          this.env.RUNNER.getByName(id).setup(event.payload),
        )
        if (state === "stop") return
        if (state === "ready") {
          const reserved = await step.do("Reserve publication", async () => {
            const db = await connect(this.env.DB.connectionString)
            try {
              const hosts = db.hosts(user)
              const h = (await hosts.list()).find((h) => h.id === id)
              const s = h?.services.find((s) => s.free === watch)
              if (h?.revision === revision) return true
              if (!h || h.job || !s || catalog[s.kind].access === "owner" || s.published) return false
              return await hosts.write(
                { ...h, revision, job: { action: "publish", service: s.name } },
                h.revision,
              )
            } finally {
              await db.close()
            }
          })
          if (!reserved) return
          break
        }
        if (i === 38) return
        await step.sleep("Wait for owner " + i, i < 6 ? "10 seconds" : "55 seconds")
      }
    }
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
            limit: name==="wait for agent"? 180 : /^(health|start|check|wait)/.test(name) ? 40 : 3,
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
          if (state === "succeeded") s.version = catalog[s.kind].version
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
      if (job.action === "resize") {
        const state = await run("resize")
        h.vcpu = job.vcpu!
        if (state !== "stopped") {
          await run("wait for reboot")
          for(const a of h.agents??[]) await run(`check agent ${a.kind}`)
          for (const app of h.services)
            if (["Stopped", "Running", "Restored"].includes(app.phase)) await run(`check slot ${app.slot}`)
        }
      } else if(job.action==="agent"){
        const a=h.agents?.find(a=>a.kind===job.agent)
        const op=job.op
        if(!a || !op) throw new Error("Missing agent")
        if(op==="finish") a.configured=true
        else if(op==="keys"){
          const endpoint=JSON.parse(await run("agent keys"))
          if(endpoint) h.access!.endpoint=endpoint
          else delete h.access!.endpoint
        }else{
          if(op==="remove" && h.agents?.length===1 && h.access?.keys.length){
            await run("agent keys")
            h.access={keys:[]}
          }
          if(op==="install" || op==="update") await run("agent build")
          else await run("agent control")
          if(op==="remove") h.agents=h.agents!.filter(x=>x!==a)
          else if(op==="stop") a.phase="Stopped"
          else{
            await run("wait for agent")
            a.phase="Running"
            if(op==="install" || op==="update") a.version=agents[a.kind].version
          }
          await run("sleep policy")
        }
      } else if (job.action === "create") {
        h.remote = await run("allocate")
        await run("secure")
        if (this.env.METRICS_ORIGIN) {
          await run("collector")
          await run("wait for sample")
        }
        await run("retain")
        await run("idle")
      } else if (job.action === "delete") {
        const result = await run("delete empty host")
        await run("forget metrics")
        await step.do("forget host", async () => {
          const db = await connect(this.env.DB.connectionString)
          try {
            await db
              .hosts(user)
              .log(
                h,
                h.memory
                  ? result === "offline"
                    ? "Disconnected offline. Run sudo /opt/innkeep/uninstall on the server."
                    : "Server disconnected"
                  : "Machine deleted",
              )
            await db.hosts(user).remove(h)
          } finally {
            await db.close()
          }
        })
        return
      } else {
        if (!s || job.action === "rehearse") throw new Error("Missing service")
        const previous = primary(s)
        if (job.action === "remove" || job.domain) {
          for (const d of s.domains ?? []) {
            if (job.domain && d.name !== job.domain) continue
            const remove = job.action === "remove" || job.action === "unbind"
            const result = await step.do("domain " + d.name, async () => {
              try {
                return await syncDomain(this.env, d, s.free!, remove)
              } catch {
                throw new Error("Step failed: domain")
              }
            })
            if (remove) s.domains = s.domains!.filter((x) => x.name !== d.name)
            else Object.assign(d, result)
          }
        }
        if (job.action === "publish") {
          await run("address")
        } else if (job.action === "bind" || job.action === "check" || job.action === "unbind") {
          const target = primary(s)
          if (job.primary || target !== previous) {
            job.primary = target
            await record("Updating address", false)
            await run("address")
          }
        } else await run(job.action === "install" ? "launch" : job.action)
        if (job.action === "remove") h.services = h.services.filter((x) => x.slot !== s.slot)
        else if (job.action === "stop") s.phase = "Stopped"
        else {
          s.url = await run("health")
          if (job.action === "publish") {
            await run("publish")
            s.published = true
          }
          s.phase = "Running"
        }
        s.changed = await step.do("changed", async () => Date.now())
        if (!h.memory && !job.domain && job.action !== "publish") await run("sleep policy")
      }
    } catch (error) {
      const code = error instanceof Error ? /Step failed: (\w+)/.exec(error.message)?.[1] : undefined
      const reason =
        h.memory && (!code || code === "unknown")
          ? failures.server
          : job.action === "resize" && h.vcpu === job.vcpu && code === "health"
            ? failures.recovery
            : code && Object.hasOwn(failures, code)
              ? failures[code as Failure]
              : failures.unknown
      await step.do("record failure", async () => {
        const db = await connect(this.env.DB.connectionString)
        await db.hosts(user).fail(id, revision, reason).finally(db.close)
      })
      throw new Error(reason)
    }
    await record(
      {
        agent: {
          install: "Agent installed",
          update: "Agent updated",
          start: "Agent started",
          stop: "Agent stopped",
          restart: "Agent restarted",
          remove: "Agent removed",
          finish: "Agent setup complete",
          keys: "SSH keys updated",
        }[job.op!],
        resize: "Machine resized",
        publish: "Setup complete",
        bind: "Domain added",
        unbind: "Domain removed",
        check: "Domain checked",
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

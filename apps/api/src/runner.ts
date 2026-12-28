import { configured } from "./setup"
import { DurableObject } from "cloudflare:workers"
import { connect } from "@innkeep/db"
import {
  classify,
  agentDriver,
  tunnelFetch,
  scopedCompose,
  serviceDriver,
  terminal,
  upgradeDriver,
  catalog,
  type Failure,
} from "@innkeep/drivers"
import { fits, privateName, type Operation } from "./hosts"
import type { Bindings } from "./index"
import { machineKey, slots } from "./machine"
import { manageTunnel } from "./tunnel"
import { cleanExpired } from "./enrollment"
import { templates } from "./templates"
import { upgradeTasks, type UpgradeTask } from "./upgrade-plan"
import collector from "../generated/collector.txt"
import collectorCompose from "../../collector/compose.yaml"

export type HostTask =
  | `check agent ${string}`
  | "agent build"
  | "wait for agent"
  | "agent control"
  | "agent keys"
  | "resize"
  | "wait for reboot"
  | `check slot ${number}`
  | "allocate"
  | "secure"
  | "collector"
  | "wait for sample"
  | "retain"
  | "idle"
  | "delete empty host"
  | "forget metrics"
  | "launch"
  | "publish"
  | "address"
  | "start"
  | "stop"
  | "restart"
  | "remove"
  | "health"
  | "sleep policy"
export type Result = { ok: true; value: string } | { ok: false; failure: Failure; terminal: boolean }

/**
 * Runs one attempt of one workflow step.
 *
 * Every attempt of a Workflow instance shares a single allowance of 50 external requests on Workers Free.
 * One call to this object is its own invocation, so a long job never runs out part-way through.
 */
export class Runner extends DurableObject<Bindings> {
  /** Used by the one object named "cleanup". An alarm needs no account-wide cron trigger. */
  async cleanLater() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 300000)
  }
  async alarm() {
    const again = await cleanExpired(this.env).catch(() => true)
    if (again) await this.ctx.storage.setAlarm(Date.now() + 300000)
  }
  async setup({ user, id, watch }: Operation) {
    const db = await connect(this.env.DB.connectionString)
    try {
      const host = (await db.hosts(user).list()).find((h) => h.id === id)
      const app = host?.services.find((s) => s.free === watch)
      if (!host || !app || catalog[app.kind].access === "owner" || app.published || app.phase === "Stopped" || host.job?.action === "remove")
        return "stop"
      if (host.job) return "wait"
      const apiKey = await machineKey(db, this.env, user, host)
      if (apiKey) {
        const rule = catalog[app.kind].setup
        const ready =
          rule === "machine"
            ? host.remote &&
              (await serviceDriver(apiKey, id, app.kind, [], slots(host)).configured(host.remote, app.slot))
            : await configured(app, apiKey, host.memory ? id : undefined)
        if (ready) return "ready"
      }
    } catch {
      // Transient probe errors leave the gate closed.
    } finally {
      await db.close()
    }
    return "wait"
  }
  async run(operation: Operation, task: HostTask | UpgradeTask): Promise<Result> {
    try {
      return { ok: true, value: (await this.attempt(operation, task)) ?? "ok" }
    } catch (error) {
      const failure = task === "wait for sample" ? "sample" : classify(error)
      console.error("Step failed", task, failure, error instanceof Error ? error.name : "")
      return { ok: false, failure, terminal: terminal(failure) }
    }
  }

  private async attempt({ user, id, revision }: Operation, task: HostTask | UpgradeTask) {
    const db = await connect(this.env.DB.connectionString)
    const { host, apiKey } = await (async () => {
      const host = (await db.hosts(user).list()).find((h) => h.id === id && h.revision === revision)
      return { host, apiKey: host && (await machineKey(db, this.env, user, host)) }
    })().finally(db.close)
    if (!host?.job || !apiKey) throw new Error("Inactive operation")
    if (host.memory && ["create", "agent", "resize", "rehearse"].includes(host.job.action))
      throw Error("Unsupported operation")
    const { remote, job } = host
    const slot = task.startsWith("check slot ") ? Number(task.slice(11)) : undefined
    const app = host.services.find((s) => (slot ? s.slot === slot : s.name === job.service))
    const driver = serviceDriver(
      apiKey,
      id,
      app?.kind,
      host.services
        .filter(
          (s) =>
            catalog[s.kind].access !== "owner" &&
            (s.published || (job.action === "publish" && s.name === job.service)),
        )
        .map((s) => s.slot),
      slots(host),
    )
    const machine = () => {
      if (!remote) throw new Error("Service machine missing")
      return remote
    }
    const service = () => {
      if (!app) throw new Error("Missing service")
      return app
    }
    const metrics = async (path: string, init?: RequestInit) => {
      const result = await this.env.METRICS.getByName(machine()).fetch("https://metrics/" + path, init)
      if (!result.ok) throw new Error("Metrics unavailable")
    }
    const control = (action: "start" | "stop" | "restart") =>
      driver.control(machine(), service().slot, action, privateName(service()))

    const agent=()=>agentDriver(apiKey,id,machine(),job.agent!)
    const tasks: Record<Exclude<HostTask, `check slot ${number}` | `check agent ${string}`>, () => Promise<string | void>> = {
      "agent build":()=>agent().launch(revision),
      "wait for agent":()=>agent().health(job.op==="install" || job.op==="update"?revision:undefined),
      "agent control":async()=>{
        const op=job.op
        if(op==="remove" && await driver.gone(machine())) return
        if(op==="remove" || op==="start" || op==="restart" || op==="stop") await agent().control(op)
        else throw new Error("Invalid operation")
      },
      "agent keys": async()=>{
        if(job.op==="remove" && await driver.gone(machine())) return
        return JSON.stringify(await agent().keys(job.op==="remove"?{keys:[]}:host.access!) ?? null)
      },
      resize: async () => {
        const state = await driver.resize(machine(), job.vcpu!, () => fits(this.env, host, job.vcpu!))
        host.vcpu = job.vcpu!
        return state
      },
      "wait for reboot": () => driver.resized(machine(), job.vcpu!),
      allocate: async () => (host.remote = await driver.allocate(host)),
      secure: () => driver.secure(machine(), true),
      collector: async () => {
        const endpoint = new URL(
          "/metrics/" + encodeURIComponent(machine()) + "/samples",
          this.env.METRICS_ORIGIN,
        )
        if (endpoint.protocol !== "https:") throw new Error("Invalid collector endpoint")
        const hash = await driver.collector(machine(), endpoint.href, collectorCompose, collector)
        await metrics("collector", { method: "PUT", body: hash })
      },
      "wait for sample": () => metrics("ready"),
      retain: () => driver.retain(machine()),
      idle: () => driver.policy(machine(), false),
      "delete empty host": async () => {
        if (host.services.length || host.agents?.length) throw new Error("Occupied host")
        if (host.memory) {
          const reply = await tunnelFetch(id, apiKey, "/disconnect", {
            method: "POST",
            signal: AbortSignal.timeout(8000),
          }).catch(() => null)
          await manageTunnel(this.env, id, true)
          return reply?.ok ? "requested" : "offline"
        }
        return remote ? driver.destroy(remote) : driver.cleanup()
      },
      "forget metrics": async () => {
        if (remote) await metrics("reset", { method: "DELETE" })
      },
      launch: () =>
        driver.install(machine(), service().slot, templates[service().kind], service().free, privateName(service()), service().admin),
      address: () => driver.address(machine(), service().slot, job.primary ?? service().free!),
      publish: () => driver.publish(machine(), service().slot),
      start: () => control("start"),
      stop: () => control("stop"),
      restart: () => control("restart"),
      remove: async () => {
        // The machine may have been deleted on Boxd, which already removed the service.
        if (!(await driver.gone(machine()))) await driver.control(machine(), service().slot, "remove")
      },
      health: () => driver.checkSlot(machine(), service().slot),
      "sleep policy": async () => {
        if ((job.action === "remove" || job.op==="remove") && (await driver.gone(machine()))) return
        const awake = host.agents?.some(a=>a.kind===job.agent ? !["stop","remove"].includes(job.op!) : a.phase==="Running") || host.services.some((s) => {
          if (s.name !== job.service) return s.phase !== "Stopped" && catalog[s.kind].keepAwake
          return job.action !== "stop" && job.action !== "remove" && catalog[s.kind].keepAwake
        })
        await driver.policy(machine(), awake)
      },
    }

    let value: string | void
    if(task.startsWith("check agent ")){
      const a=host.agents?.find(a=>task==="check agent "+a.kind)
      if(!a) throw new Error("Missing agent")
      const driver=agentDriver(apiKey,id,machine(),a.kind)
      if(a.phase==="Running") await driver.health()
      else await driver.control("stop")
      value = "ok"
    } else if (slot) {
      // Compose uses unless-stopped. Reassert intentional stops and probe each running project separately.
      if (service().phase === "Stopped") await control("stop")
      else await driver.checkSlot(machine(), slot)
      value = "ok"
    } else if (Object.hasOwn(tasks, task)) value = await tasks[task as keyof typeof tasks]()
    else {
      if (host.memory) throw Error("Upgrade unavailable")
      const { kind, slot } = service()
      const target = { serviceId: id, machineId: machine(), upgradeId: revision, slot, alias: privateName(service()) }
      value = await upgradeTasks[task as UpgradeTask](
        upgradeDriver(apiKey, target, kind),
        scopedCompose(kind, slot, templates[kind]),
      )
    }

    const log = await connect(this.env.DB.connectionString)
    try {
      // Keep the machine id at once, so a later failure never hides a running machine.
      if ((task === "allocate" || task === "resize") && !(await log.hosts(user).write(host, revision)))
        throw new Error("Stale operation")
      await log.hosts(user).log(host, "Completed · " + task)
    } finally {
      await log.close()
    }
    return value
  }
}

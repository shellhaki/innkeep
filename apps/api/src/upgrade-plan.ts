import type { UpgradeState } from "@innkeep/db"
import type { upgradeDriver } from "@innkeep/drivers"

type Driver = ReturnType<typeof upgradeDriver>
/** Steps are named so a job can hand one to another invocation. */
export const upgradeTasks = {
  "capacity": (driver) => driver.capacity(),
  "fork": (driver) => driver.fork(),
  "resume": (driver) => driver.resume(),
  "restrict fork": (driver) => driver.prepare(),
  "pull on fork": (driver, compose) => driver.download(true, compose),
  "start fork": (driver) => driver.start(true),
  "check fork": (driver) => driver.verify(true),
  "validate live": (driver) => driver.validate(),
  "stop live": (driver) => driver.stop(),
  "save checkpoint": (driver) => driver.save(),
  "wait for checkpoint": (driver) => driver.checkpointReady(),
  "pull on live": (driver, compose) => driver.download(false, compose),
  "start live": (driver) => driver.start(false),
  "check live": (driver) => driver.verify(false),
  "restore checkpoint": (driver) => driver.restore(),
  "restart old version": (driver) => driver.restart(),
  "check recovery": (driver) => driver.verifyRecovery(),
  "remove fork": (driver) => driver.destroy(),
} satisfies Record<string, (driver: Driver, compose: string) => Promise<void>>
export type UpgradeTask = keyof typeof upgradeTasks
type Run = (name: UpgradeTask) => Promise<void>

export async function upgradePlan(
  run: Run,
  record: (state: UpgradeState) => Promise<void>,
  confirm: () => Promise<boolean>,
) {
  let outcome: UpgradeState = "failed"
  let needsRestart = false
  let checkpointReady = false
  try {
    await run("capacity")
    try {
      await run("fork")
    } catch {
      outcome = "recovery_required"
      await run("resume")
      outcome = "failed"
      return
    }
    await run("restrict fork")
    await run("pull on fork")
    await run("start fork")
    await run("check fork")
    await record("awaiting_confirmation")
    if (!await confirm()) {
      outcome = "expired"
      return
    }
    await run("validate live")
    await record("applying")
    needsRestart = true
    await run("stop live")
    await run("save checkpoint")
    await run("wait for checkpoint")
    checkpointReady = true
    await run("pull on live")
    await run("start live")
    await run("check live")
    outcome = "succeeded"
  } catch {
    if (needsRestart) {
      outcome = "recovery_required"
      if (checkpointReady) await run("restore checkpoint")
      await run("restart old version")
      await run("check recovery")
      outcome = checkpointReady ? "rolled_back" : "failed"
    }
  } finally {
    try {
      await run("remove fork")
    } catch {
      outcome = "recovery_required"
    }
    await record(outcome)
  }
}

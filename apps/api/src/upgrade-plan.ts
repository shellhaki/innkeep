import type { UpgradeState } from "@innkeep/db"
import type { upgradeDriver } from "@innkeep/drivers"

type Driver = ReturnType<typeof upgradeDriver>
type Run = (name: string, action: (driver: Driver) => Promise<void>) => Promise<void>

export async function upgradePlan(
  run: Run,
  record: (state: UpgradeState) => Promise<void>,
  confirm: () => Promise<boolean>,
  compose: string,
) {
  let outcome: UpgradeState = "failed"
  let needsRestart = false
  let checkpointReady = false
  try {
    await run("capacity", driver => driver.capacity())
    try {
      await run("fork", driver => driver.fork())
    } catch {
      outcome = "recovery_required"
      await run("resume", driver => driver.resume())
      outcome = "failed"
      return
    }
    await run("restrict fork", driver => driver.prepare())
    await run("pull on fork", driver => driver.download(true, compose))
    await run("start fork", driver => driver.start(true))
    await run("check fork", driver => driver.verify(true))
    await record("awaiting_confirmation")
    if (!await confirm()) {
      outcome = "expired"
      return
    }
    await run("validate live", driver => driver.validate())
    await record("applying")
    needsRestart = true
    await run("stop live", driver => driver.stop())
    await run("save checkpoint", driver => driver.save())
    await run("wait for checkpoint", driver => driver.checkpointReady())
    checkpointReady = true
    await run("pull on live", driver => driver.download(false, compose))
    await run("start live", driver => driver.start(false))
    await run("check live", driver => driver.verify(false))
    outcome = "succeeded"
  } catch {
    if (needsRestart) {
      outcome = "recovery_required"
      if (checkpointReady) await run("restore checkpoint", driver => driver.restore())
      await run("restart old version", driver => driver.restart())
      await run("check recovery", driver => driver.verifyRecovery())
      outcome = checkpointReady ? "rolled_back" : "failed"
    }
  } finally {
    try {
      await run("remove fork", driver => driver.destroy())
    } catch {
      outcome = "recovery_required"
    }
    await record(outcome)
  }
}

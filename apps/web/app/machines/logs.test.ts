import { expect, it } from "vitest"
import { parseLogs } from "./logs"

it("separates timestamps, removes colours and marks problems", () => {
  const text =
    "2026-12-27T17:28:46.123456789Z \u001b[31mERROR\u001b[0m failed\r\n\n2026-12-27T17:28:47Z warning: low disk\n Image Pulling\n"
  expect(parseLogs(text)).toEqual([
    { time: "2026-12-27T17:28:46.123456789Z", text: "ERROR failed", level: "error" },
    { time: "2026-12-27T17:28:47Z", text: "warning: low disk", level: "warn" },
    { text: " Image Pulling" },
  ])
})

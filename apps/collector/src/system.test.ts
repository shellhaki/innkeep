import { expect, it } from "vitest"
import { cpuTicks, memory } from "./system"

it("excludes guest counters already included in user ticks", () => {
  expect(cpuTicks("cpu  4 1 2 10 3 2 1 1 2 1\ncpu0 1")).toEqual({ total: 24, idle: 13 })
})

it("counts available memory and rejects invalid snapshots", () => {
  expect(memory("MemTotal: 16 kB\nMemAvailable: 4 kB")).toEqual({ totalBytes: 16384, memoryBytes: 12288 })
  expect(() => memory("MemTotal: 16 kB")).toThrow()
  expect(() => cpuTicks("cpu 1 2")).toThrow()
})

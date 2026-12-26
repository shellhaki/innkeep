export function cpuTicks(stat: string) {
  const [label, ...values] = stat.split("\n", 1)[0]!.trim().split(/\s+/)
  const ticks = values.slice(0, 8).map(Number)
  if (label !== "cpu" || ticks.length < 5 || !ticks.every(Number.isFinite)) throw new Error("Invalid CPU counters")
  return { idle: ticks[3]! + ticks[4]!, total: ticks.reduce((sum, tick) => sum + tick, 0) }
}

export function memory(info: string) {
  const totalBytes = Number(/^MemTotal:\s+(\d+) kB/m.exec(info)?.[1]) * 1024
  const available = Number(/^MemAvailable:\s+(\d+) kB/m.exec(info)?.[1]) * 1024
  if (!(totalBytes > 0 && available >= 0 && available <= totalBytes)) throw new Error("Invalid memory counters")
  return { totalBytes, memoryBytes: totalBytes - available }
}

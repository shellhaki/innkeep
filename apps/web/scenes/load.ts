const device = navigator as Navigator & {
  deviceMemory?: number
  connection?: { saveData?: boolean; effectiveType?: string }
}
const motion = matchMedia(
  "(min-width: 1001px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
)
const canvases = document.querySelectorAll<HTMLCanvasElement>("canvas[data-scene]")
const constrained =
  device.connection?.saveData ||
  ["slow-2g", "2g", "3g"].includes(device.connection?.effectiveType ?? "") ||
  (device.deviceMemory ?? 8) <= 4 ||
  (device.hardwareConcurrency || 8) <= 4

if (constrained) document.documentElement.classList.add("low-power")

function enableScenes() {
  const active = new Set<HTMLCanvasElement>()
  const controller = new AbortController()
  const { signal } = controller
  let frame = 0
  let last = 0

  function draw(time: number) {
    frame = 0
    if (document.hidden || !active.size) return
    if (time - last < 33) return schedule()
    last = time
    for (const canvas of active) {
      const { top, height } = canvas.getBoundingClientRect()
      renderers.get(canvas)?.((innerHeight - top) / (innerHeight + height))
    }
  }

  function schedule() {
    if (!frame && active.size && !document.hidden) frame = requestAnimationFrame(draw)
  }

  const renderers = new Map<HTMLCanvasElement, (progress: number) => void>()
  const observer = new IntersectionObserver(async (entries) => {
    if (signal.aborted) return
    for (const entry of entries) {
      const canvas = entry.target as HTMLCanvasElement
      if (entry.isIntersecting) active.add(canvas)
      else active.delete(canvas)
    }
    if (!active.size) return
    const scene = await import("./render").catch(() => {
      observer.disconnect()
      active.clear()
    })
    if (!scene) return
    if (signal.aborted) return
    for (const canvas of active) {
      if (!renderers.has(canvas)) renderers.set(canvas, scene.createScene(canvas))
    }
    schedule()
  })
  canvases.forEach((canvas) => observer.observe(canvas))
  window.addEventListener("scroll", schedule, { signal, passive: true })
  window.addEventListener("resize", schedule, { signal })
  document.addEventListener("visibilitychange", schedule, { signal })
  return () => {
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    canvases.forEach((canvas) => canvas.removeAttribute("data-ready"))
  }
}

if (!constrained && "IntersectionObserver" in window) {
  let stop: (() => void) | undefined
  function update() {
    stop?.()
    stop = motion.matches ? enableScenes() : undefined
  }
  motion.addEventListener("change", update)
  update()
}

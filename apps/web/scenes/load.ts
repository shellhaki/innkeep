const device = navigator as Navigator & {
  deviceMemory?: number
  connection?: { saveData?: boolean; effectiveType?: string }
}
const motion = matchMedia(
  "(min-width: 1001px) and (min-height: 580px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
)
const section = document.querySelector<HTMLElement>("#how")!
const constrained =
  device.connection?.saveData ||
  ["slow-2g", "2g", "3g"].includes(device.connection?.effectiveType ?? "") ||
  (device.deviceMemory ?? 8) <= 4 ||
  (device.hardwareConcurrency || 8) <= 4

if (constrained) document.documentElement.classList.add("low-power")

function enableScenes() {
  const controller = new AbortController()
  const { signal } = controller
  let render: (() => void) | undefined
  let visible = false
  let frame = 0

  function schedule() {
    if (frame || !visible || document.hidden) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (visible && !document.hidden) render?.()
    })
  }

  const observer = new IntersectionObserver(async ([entry]) => {
    visible = !!entry?.isIntersecting
    if (!visible || signal.aborted) return
    if (!render) {
      const scene = await import("./render").catch(() => observer.disconnect())
      if (!scene || signal.aborted) return
      render = scene.walkthrough(section)
    }
    schedule()
  })
  observer.observe(section)
  window.addEventListener("scroll", schedule, { signal, passive: true })
  window.addEventListener("resize", schedule, { signal })
  document.addEventListener("visibilitychange", schedule, { signal })
  return () => {
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    delete section.dataset.step
    section.querySelector(".console")?.removeAttribute("style")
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

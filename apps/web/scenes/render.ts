import { Object3D } from "three/src/core/Object3D.js"
import { smoothstep } from "three/src/math/MathUtils.js"

export function walkthrough(section: HTMLElement) {
  const machine = section.querySelector<HTMLElement>(".console")!
  const chapters = [...section.querySelectorAll(".chapter")]
  const body = new Object3D()

  return () => {
    const [first, middle, last] = chapters.map((chapter) => {
      const { top, height } = chapter.getBoundingClientRect()
      return top + height / 2
    }) as [number, number, number]
    const center = innerHeight / 2
    const connect = 1 - smoothstep(center, first, middle)
    const fork = smoothstep(center, middle, last)
    body.rotation.set(-0.09 - 0.14 * connect - 0.08 * fork, -0.36 * connect + 0.25 * fork, -0.035 * connect)
    body.position.set(0, 0, -80 * connect - 40 * fork)
    body.updateMatrix()
    machine.style.transform = `matrix3d(${body.matrix.elements.join(",")})`
    const step = connect > 0.5 ? "connect" : fork > 0.5 ? "upgrade" : "select"
    if (section.dataset.step !== step) section.dataset.step = step
  }
}

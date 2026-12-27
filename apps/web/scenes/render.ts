import { Matrix4 } from "three/src/math/Matrix4.js"
import { Vector3 } from "three/src/math/Vector3.js"
import { PerspectiveCamera } from "three/src/cameras/PerspectiveCamera.js"
import { TorusKnotGeometry } from "three/src/geometries/TorusKnotGeometry.js"

const tau = 2 * Math.PI

function grid(rows: number, columns: number, position: (u: number, v: number) => Vector3) {
  return Array.from({ length: rows + 1 }, (_, i) =>
    Array.from({ length: columns + 1 }, (_, j) => position(i / rows, j / columns)),
  )
}

function geometry(name: string) {
  switch (name) {
    case "flow": {
      const knot = new TorusKnotGeometry(1, 0.32, 104, 16)
      return [
        grid(104, 16, (u, v) =>
          new Vector3().fromBufferAttribute(
            knot.getAttribute("position"),
            Math.round(u * 104) * 17 + Math.round(v * 16),
          ),
        ),
      ]
    }
    case "signal":
      return [
        grid(36, 80, (u, v) => {
          const x = 4 * v - 2
          return new Vector3(x, Math.sin(4 * x + 3 * u) * Math.exp(-0.8 * x * x) * 1.35, 2.6 * u - 1.3)
        }),
      ]
    case "pages":
      return [-0.58, 0, 0.58].map((y) =>
        grid(12, 30, (u, v) => new Vector3(2.7 * v - 1.35, y + Math.sin(tau * v) * 0.36, 2 * u - 1)),
      )
    case "orb":
      return [
        grid(32, 64, (u, v) => {
          const r = 1.36 + 0.14 * Math.sin(tau * (u * 4 + v * 3))
          return new Vector3().setFromSphericalCoords(r, Math.PI * u, tau * v)
        }),
      ]
    default:
      return [-0.78, 0, 0.78].map((y) =>
        grid(16, 16, (u, v) => new Vector3(2.8 * u - 1.4, y, 2.8 * v - 1.4)),
      )
  }
}

export function createScene(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")
  if (!ctx) return () => {}
  const name = canvas.dataset.scene!
  const { width, height } = canvas
  const surfaces = geometry(name)
  const camera = new PerspectiveCamera(36, width / height, 0.1, 50)
  camera.position.z = 7
  camera.updateMatrixWorld()
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const transform = new Matrix4()
  const tilt = new Matrix4()
  const projected = surfaces.map((surface) => surface.map((row) => row.map(() => new Vector3())))
  const color = getComputedStyle(canvas).getPropertyValue("--glow")
  ctx.strokeStyle = color
  ctx.fillStyle = "#fff"
  ctx.lineJoin = "round"

  return (progress: number) => {
    const angle = progress - 0.5
    transform.makeRotationY((name === "signal" ? 0.12 : 0.68) + angle * 1.65)
    transform.premultiply(tilt.makeRotationX(0.47 + angle * 0.32))
    transform.premultiply(view)
    ctx.clearRect(0, 0, width, height)
    surfaces.forEach((surface, layer) => {
      const points = projected[layer]!
      const spread = name === "stack" ? 1 - 0.5 * angle : 1
      surface.forEach((row, i) => {
        row.forEach((source, j) => {
          const point = points[i]![j]!
          point.set(source.x, source.y * spread, source.z).applyMatrix4(transform)
          point.x = ((1 + point.x) * width) / 2
          point.y = ((1 - point.y) * height) / 2
        })
      })
      ctx.beginPath()
      for (const row of points) {
        row.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      }
      ctx.lineWidth = 1.4
      ctx.globalAlpha = 0.7
      ctx.stroke()
      ctx.beginPath()
      points[0]!.forEach((_, col) => {
        points.forEach((row, i) => {
          const { x, y } = row[col]!
          if (i) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
        })
      })
      ctx.globalAlpha = 0.36
      ctx.stroke()
      ctx.globalAlpha = 0.9
      for (const row of points) {
        for (const { x, y } of row) ctx.fillRect(x - 1, y - 1, 2, 2)
      }
    })
    if (!canvas.hasAttribute("data-ready")) canvas.dataset.ready = ""
  }
}

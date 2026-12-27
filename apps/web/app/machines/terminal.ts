import { ClipboardAddon } from "@xterm/addon-clipboard"
import { FitAddon } from "@xterm/addon-fit"
import { SearchAddon } from "@xterm/addon-search"
import { Unicode11Addon } from "@xterm/addon-unicode11"
import { WebLinksAddon } from "@xterm/addon-web-links"
import { WebglAddon } from "@xterm/addon-webgl"
import { Terminal } from "@xterm/xterm"
import "@xterm/xterm/css/xterm.css"
import type { OpenTerminal, TerminalState } from "./agent-terminal"

const theme = {
  background: "#0a0a0b",
  foreground: "#fafafa",
  cursor: "#ffab76",
  cursorAccent: "#0a0a0b",
  selectionBackground: "#ffab7650",
}
const encoder = new TextEncoder()

/** Loaded on demand, so the dashboard stays small. Speaks the ttyd protocol through Innkeep. */
export const open: OpenTerminal = (box, path, report) => {
  const term = new Terminal({
    theme,
    allowProposedApi: true,
    cursorBlink: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    fontFamily: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
    fontSize: 14,
    macOptionClickForcesSelection: true,
    macOptionIsMeta: true,
    scrollback: 10000,
  })
  const fit = new FitAddon()
  const search = new SearchAddon()
  term.loadAddon(fit)
  term.loadAddon(search)
  term.loadAddon(new Unicode11Addon())
  term.unicode.activeVersion = "11"
  term.loadAddon(
    new WebLinksAddon((event, uri) => {
      event.preventDefault()
      window.open(uri, "_blank", "noopener,noreferrer")
    }),
  )
  // A program may copy to the clipboard, but it may never read what is already there.
  term.loadAddon(
    new ClipboardAddon(undefined, {
      readText: async () => "",
      writeText: async (_, text) => navigator.clipboard.writeText(text).catch(() => {}),
    }),
  )
  term.open(box)
  try {
    const gpu = new WebglAddon()
    gpu.onContextLoss(() => gpu.dispose())
    term.loadAddon(gpu)
  } catch {
    // The default renderer works everywhere.
  }

  let socket: WebSocket | undefined
  let timer = 0
  let attempt = 0
  let disposed = false
  let ctrl = false
  let state: TerminalState = "connecting"
  const set = (next: TerminalState) => {
    state = next
    if (!disposed) report(next)
  }
  const ready = () => socket?.readyState === WebSocket.OPEN
  const size = () => ({ columns: term.cols, rows: term.rows })
  const send = (text: string) => ready() && socket!.send(encoder.encode("0" + text))
  const resize = () => {
    if (!box.offsetWidth || !box.offsetHeight) return
    fit.fit()
  }
  term.onResize(() => ready() && socket!.send(encoder.encode("1" + JSON.stringify(size()))))
  term.onBinary((data) => {
    if (ready()) socket!.send(Uint8Array.from("0" + data, (c) => c.charCodeAt(0)))
  })
  term.onData((data) => {
    if (ctrl && /^[a-z[\]\\]$/i.test(data)) data = String.fromCharCode(data.toUpperCase().charCodeAt(0) & 31)
    ctrl = false
    send(data)
  })
  term.attachCustomKeyEventHandler((event) => {
    const copy = event.type === "keydown" && event.ctrlKey && event.shiftKey && event.code === "KeyC"
    if (!copy || !term.hasSelection()) return true
    event.preventDefault()
    void navigator.clipboard.writeText(term.getSelection()).catch(() => {})
    return false
  })

  function retry() {
    set("reconnecting")
    clearTimeout(timer)
    timer = window.setTimeout(connect, Math.min(1000 * 2 ** attempt++, 30000))
  }
  async function connect() {
    if (disposed) return
    clearTimeout(timer)
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("")
    const response = await fetch("/api/terminal/" + path, {
      method: "POST",
      headers: { "X-Innkeep-Ticket": token },
      redirect: "error",
    }).catch(() => null)
    if (disposed) return
    if (response?.status === 401) return set("signed-out")
    if (response?.status === 404) return set("unavailable")
    if (!response?.ok) return retry()
    const next = new WebSocket(location.origin.replace("http", "ws") + "/api/terminal/" + path, ["innkeep.v1", token])
    next.binaryType = "arraybuffer"
    socket = next
    next.onopen = () => {
      resize()
      next.send(encoder.encode(JSON.stringify({ AuthToken: "", ...size() })))
    }
    next.onmessage = ({ data }: MessageEvent<ArrayBuffer | string>) => {
      const bytes = typeof data === "string" ? encoder.encode(data) : new Uint8Array(data)
      if (bytes[0] !== 48) return
      if (state !== "connected") {
        attempt = 0
        term.reset()
        set("connected")
      }
      term.write(bytes.subarray(1))
    }
    next.onclose = () => {
      if (!disposed && socket === next) retry()
    }
  }
  const wake = () => {
    if (!document.hidden && state === "reconnecting") {
      attempt = 0
      void connect()
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(box)
  window.addEventListener("online", wake)
  document.addEventListener("visibilitychange", wake)
  void document.fonts.ready.then(resize)
  void connect()

  return {
    send,
    connect: () => {
      attempt = 0
      set("connecting")
      socket?.close()
      socket = undefined
      void connect()
    },
    control: () => {
      ctrl = true
      term.focus()
    },
    focus: () => {
      resize()
      term.focus()
    },
    paste: (text) => term.paste(text),
    find: (text) => search.findPrevious(text),
    zoom: (step) => {
      term.options.fontSize = Math.min(24, Math.max(10, term.options.fontSize! + step))
      resize()
    },
    dispose: () => {
      disposed = true
      clearTimeout(timer)
      observer.disconnect()
      window.removeEventListener("online", wake)
      document.removeEventListener("visibilitychange", wake)
      socket?.close()
      term.dispose()
    },
  }
}

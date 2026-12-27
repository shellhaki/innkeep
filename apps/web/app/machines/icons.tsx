import {
  Activity,
  ArrowLeft,
  ArrowUpCircle,
  ArrowUpRight,
  ChartNoAxesColumn,
  ChevronRight,
  FlaskConical,
  Layers3,
  Play,
  Plus,
  RotateCw,
  Search,
  Server,
  Settings2,
  Square,
  Trash2,
  X,
} from "lucide-react"

const icons = {
  machines: Server,
  services: Layers3,
  usage: ChartNoAxesColumn,
  activity: Activity,
  settings: Settings2,
  plus: Plus,
  right: ChevronRight,
  back: ArrowLeft,
  close: X,
  search: Search,
  upgrade: ArrowUpCircle,
  external: ArrowUpRight,
  trash: Trash2,
  sandbox: FlaskConical,
  play: Play,
  stop: Square,
  restart: RotateCw,
}

export type IconName = keyof typeof icons

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const Glyph = icons[name]
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.75} />
}

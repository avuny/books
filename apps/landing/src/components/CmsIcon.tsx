import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  Globe,
  Layers,
  Lock,
  Package,
  Plug,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  Users,
  Warehouse,
  Workflow,
} from "lucide-react"

const ICON_MAP = {
  layers: Layers,
  boxes: Boxes,
  warehouse: Warehouse,
  package: Package,
  "shopping-cart": ShoppingCart,
  receipt: Receipt,
  calculator: Calculator,
  factory: Factory,
  users: Users,
  "user-check": UserCheck,
  "building-2": Building2,
  "shield-check": ShieldCheck,
  sparkles: Sparkles,
  plug: Plug,
  "check-circle": CheckCircle2,
  activity: Activity,
  "bar-chart": BarChart3,
  "clipboard-check": ClipboardCheck,
  globe: Globe,
  lock: Lock,
  store: Store,
  truck: Truck,
  workflow: Workflow,
} as const

export function CmsIcon({
  name,
  className = "h-5 w-5",
}: {
  name?: string | null
  className?: string
}) {
  const key = (name ?? "layers").toLowerCase() as keyof typeof ICON_MAP
  const Icon = ICON_MAP[key] ?? Layers
  return <Icon className={className} aria-hidden="true" />
}

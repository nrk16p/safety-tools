// Modules and their tasks: the one list the home launcher, the side menu and the breadcrumbs read.
// Add a task here when a new page ships.
import { MapPinOff, ShieldCheck, type LucideIcon } from "lucide-react"

export interface Task {
  href: string
  label: string
  /** One short line on the launcher tile. */
  hint: string
  icon: LucideIcon
}
export interface Module {
  key: string
  title: string
  icon: LucideIcon
  tasks: Task[]
}

export const MODULES: Module[] = [
  {
    key: "safety",
    title: "ความปลอดภัย",
    icon: ShieldCheck,
    tasks: [{ href: "/gps-lost-report", label: "รายงาน GPS หาย", hint: "กล่อง GPS ที่ขาดสัญญาณ และ พจส. ที่ต้องโทรตาม", icon: MapPinOff }],
  },
]

export function findTask(path: string | null): { module: Module; task: Task } | null {
  for (const m of MODULES) for (const t of m.tasks) if (path?.startsWith(t.href)) return { module: m, task: t }
  return null
}

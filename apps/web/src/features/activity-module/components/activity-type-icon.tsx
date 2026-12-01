import { Mail, NotebookPen, Phone, StickyNote, Video } from "lucide-react"

import type { ActivityType } from "../types.js"

export interface ActivityTypeIconProps {
  type: ActivityType
  className?: string
}

const TYPE_ICON: Record<ActivityType, typeof Phone> = {
  CALL: Phone,
  EMAIL: Mail,
  MEETING: Video,
  NOTE: StickyNote,
  TASK: NotebookPen,
}

// UI only: the icon for an activity type. No i18n, API, auth or navigation knowledge.
export function ActivityTypeIcon({ type, className }: ActivityTypeIconProps) {
  const Icon = TYPE_ICON[type]
  return <Icon className={className ?? "size-4"} aria-hidden />
}

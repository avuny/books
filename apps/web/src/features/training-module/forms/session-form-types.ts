
import type { TrainingSessionStatus } from "../types.js"

/** Localized strings shared by the create and update session forms. */
export type SessionFormCopy = {
  title: string
  description: string
  course: { label: string; placeholder: string }
  titleEn: { label: string; placeholder: string }
  titleAr: { label: string; placeholder: string }
  startsAt: { label: string; placeholder: string }
  endsAt: { label: string; placeholder: string }
  location: { label: string; placeholder: string }
  capacity: { label: string; placeholder: string }
  trainerEmployee: { label: string; placeholder: string }
  trainerName: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update session form (adds the status move). */
export type UpdateSessionFormCopy = SessionFormCopy & {
  status: { label: string; placeholder: string }
  statusOptions: { value: TrainingSessionStatus; label: string }[]
}


/** Localized strings shared by the create and update certification forms. */
export type CertificationFormCopy = {
  title: string
  description: string
  employee: { label: string; placeholder: string }
  course: { label: string; placeholder: string }
  nameEn: { label: string; placeholder: string }
  nameAr: { label: string; placeholder: string }
  certificateNumber: { label: string; placeholder: string }
  issuedOn: { label: string; placeholder: string }
  expiresOn: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Update copy: employee and course are immutable (a different course is a new row). */
export type UpdateCertificationFormCopy = CertificationFormCopy

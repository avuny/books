export type JobOpeningFormCopy = {
  title: string
  description: string
  position: {
    label: string
    placeholder: string
    searchPlaceholder: string
    noResults: string
    loading: string
  }
  headcount: { label: string; placeholder: string }
  descriptionEn: { label: string; placeholder: string }
  descriptionAr: { label: string; placeholder: string }
  submit: string
  submitting: string
}

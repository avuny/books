
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateCourseMutation } from "../training-api.js"
import type { CourseDto } from "../types.js"
import { CourseForm } from "./course-form.js"
import {
  getCreateCourseDefaults,
  toCreateCourseInput,
  type CourseFormValues,
} from "./course-form-schema.js"
import { useCourseFormCopy } from "./use-course-form-copy.js"

export type CreateCourseProps = {
  orgId: string
  onSuccess?: (course: CourseDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// The server refusal (e.g. HR_COURSE_CODE_TAKEN) renders inside the
// dialog through the form-level alert.
export function CreateCourse({ orgId, onSuccess }: CreateCourseProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateCourseMutation(orgId)
  const copy = useCourseFormCopy("create")

  const handleSubmit = async (values: CourseFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateCourseInput(values),
      })
      onSuccess?.(res.data as CourseDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CourseForm
      copy={copy}
      defaultValues={getCreateCourseDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}

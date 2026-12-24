import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCourse, useUpdateCourseMutation } from "../training-api.js"
import type { CourseDto } from "../types.js"
import { UpdateCourseForm } from "./course-form.js"
import {
  getUpdateCourseDefaults,
  toUpdateCourseInput,
  type UpdateCourseFormValues,
} from "./course-form-schema.js"
import { useCourseFormCopy } from "./use-course-form-copy.js"

export type UpdateCourseProps = {
  orgId: string
  courseId: string
  onSuccess?: (course: CourseDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateCourse({
  orgId,
  courseId,
  onSuccess,
}: UpdateCourseProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { course, isLoading, isError } = useCourse(orgId, courseId)
  const updateMutation = useUpdateCourseMutation(orgId)
  const copy = useCourseFormCopy("update", course?.status ?? "ACTIVE")

  if (isLoading) return null
  if (isError || !course) return null

  const handleSubmit = async (values: UpdateCourseFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        courseId,
        data: toUpdateCourseInput(values),
      })
      onSuccess?.(res.data as CourseDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateCourseForm
      copy={copy}
      defaultValues={getUpdateCourseDefaults(course)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}

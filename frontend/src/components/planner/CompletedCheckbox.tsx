import { useState } from 'react'
import { useUserCourses } from '#contexts/UserCoursesContext'
import type { Course } from '#types/Course'

export function CompletedCheckbox({ course }: { course: Course }) {
  const { userCourses, isLoading, setCourseStatus, removeCourse } = useUserCourses()
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)

  const isCompleted = userCourses.some(
    (c) => c.course.id === course.id && c.status === 'completed',
  )

  const handleToggle = async (checked: boolean) => {
    setIsSaving(true)
    setSaveError(false)
    try {
      if (checked) await setCourseStatus(course, 'completed')
      else await removeCourse(course.id)
    } catch {
      setSaveError(true)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <input
        type="checkbox"
        aria-label={`Mark ${course.courseCode} as completed`}
        title="Completed"
        checked={isCompleted}
        disabled={isLoading || isSaving}
        onChange={(e) => void handleToggle(e.target.checked)}
      />
      {saveError && <span role="alert">Couldn't save</span>}
    </>
  )
}
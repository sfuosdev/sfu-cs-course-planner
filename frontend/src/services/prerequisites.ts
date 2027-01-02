import type { CourseCheck } from '#types/Prerequisite'
import type { Season } from '#types/Plan'
import { apiRequest } from './apiClient'

export type Placement = { courseId: number; year: number; season: Season }

export const checkPrerequisites = (courses: Placement[], completedCourseIds: number[], signal: AbortSignal) =>
  apiRequest<{ courses: CourseCheck[] }>('/prerequisites/check', {
    method: 'POST',
     body: JSON.stringify({ courses, completedCourseIds }),
    signal,
  })
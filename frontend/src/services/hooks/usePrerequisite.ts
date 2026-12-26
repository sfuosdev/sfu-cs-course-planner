import type { PlanCourse } from '../../types/Plan'
import { checkPrerequisites, type Placement } from '../prerequisites'
import { useRequest } from './useRequest'

export function usePrerequisites(planCourses: PlanCourse[]) {
  const placements: Placement[] = planCourses.map((pc) => ({
    courseId: pc.course.id, year: pc.year, season: pc.season,
  }))
  const { data } = useRequest(`prereqs-${JSON.stringify(placements)}`, (signal) =>
    checkPrerequisites(placements, signal),
  )
  return new Map(data?.courses.map((c) => [c.course.id, c]) ?? [])
}
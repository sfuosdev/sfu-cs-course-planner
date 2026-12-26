import type { Course } from './Course'
import type { Season } from './Plan'

export type PrerequisiteStatus = 'met' | 'out_of_order' | 'missing'

export interface CourseCheck {
  course: Course
  year: number
  season: Season
  status: PrerequisiteStatus
  unmetGroups: Course[][]
  hasUnsupportedPrerequisites: boolean
}
import type { Course } from './Course'

export type RequirementStatus = 'met' | 'planned' | 'missing'

export interface RequirementProgress {
    requirementId: number
    name: string
    status: RequirementStatus
    minCourses: number | null
    minCredits: number | null
    completedCount: number
    plannedCount: number
    coursesRemaining: number
    completedCredits: number
    plannedCredits: number
    creditsRemaining: number
    usesPermissionCourse: boolean
    countedCourses: Course[]
}

export interface PlanProgress {
    planId: number
    programCode: string
    requirements: RequirementProgress[]
}

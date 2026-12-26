import type { RequirementProgress } from '#types/Progress'

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** "1 of 4 courses", "4 of 6 units", or both when a requirement sets both. */
export function describeRequirement(requirement: RequirementProgress) {
  const { minCourses, minCredits } = requirement
  const parts: string[] = []

  if (minCourses !== null) {
    const have = Math.min(requirement.completedCount + requirement.plannedCount, minCourses)
    parts.push(`${have} of ${plural(minCourses, 'course')}`)
  }
  if (minCredits !== null) {
    const have = Math.min(requirement.completedCredits + requirement.plannedCredits, minCredits)
    parts.push(`${have} of ${minCredits} units`)
  }
  return parts.length > 0 ? parts.join(' · ') : requirement.status === 'missing' ? 'Not planned yet' : 'Planned'
}

/** Badge text: "Met", "Planned", or how much is left. */
export function describeStatus(requirement: RequirementProgress) {
  if (requirement.status === 'met') return 'Met'
  if (requirement.status === 'planned') return 'Planned'

  if (requirement.minCourses !== null && requirement.coursesRemaining > 0) {
    return `${requirement.coursesRemaining} to go`
  }
  if (requirement.minCredits !== null && requirement.creditsRemaining > 0) {
    return `${requirement.creditsRemaining} units to go`
  }
  return 'Missing'
}

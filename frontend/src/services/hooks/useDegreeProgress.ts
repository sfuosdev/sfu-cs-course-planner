import { getPlanProgress } from '#services/progress'
import { useRequest } from './useRequest'

const idKey = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',')

/**
 * Requirement progress for a saved plan. Guests have no plan on the server (planId is
 * null), so nothing is requested for them. The request is repeated whenever the set of
 * courses in the plan or the set of completed courses changes, and the previous result
 * stays visible while it loads.
 */
export function useDegreeProgress(planId: number | null, courseIds: number[], completedIds: number[] = []) {
  const key = planId === null ? null : `progress-${planId}-${idKey(courseIds)}-done-${idKey(completedIds)}`
  const { data, error, isLoading } = useRequest(
    key,
    (signal) => getPlanProgress(planId as number, signal),
  )

  return { requirements: data?.requirements, error, isLoading }
}

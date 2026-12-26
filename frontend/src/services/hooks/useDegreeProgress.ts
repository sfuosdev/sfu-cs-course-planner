import { getPlanProgress } from '#services/progress'
import { useRequest } from './useRequest'

/**
 * Requirement progress for a saved plan. Guests have no plan on the server (planId is
 * null), so nothing is requested for them. The request is repeated whenever the set of
 * courses in the plan changes, and the previous result stays visible while it loads.
 */
export function useDegreeProgress(planId: number | null, courseIds: number[]) {
  const key = planId === null ? null : `progress-${planId}-${[...courseIds].sort((a, b) => a - b).join(',')}`
  const { data, error, isLoading } = useRequest(
    key,
    (signal) => getPlanProgress(planId as number, signal),
  )

  return { requirements: data?.requirements, error, isLoading }
}

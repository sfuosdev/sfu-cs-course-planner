import type { PlanProgress } from '#types/Progress'
import { apiRequest } from './apiClient'

export const DEFAULT_PROGRAM = 'CMPT_MAJOR'

export const getPlanProgress = (planId: number, signal: AbortSignal, program = DEFAULT_PROGRAM) =>
    apiRequest<PlanProgress>(`/plans/${planId}/progress?program=${encodeURIComponent(program)}`, { signal })

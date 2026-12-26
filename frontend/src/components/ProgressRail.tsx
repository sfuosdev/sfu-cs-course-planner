import type { Course } from '#types/Course'
import type { RequirementProgress } from '#types/Progress'
import {
  DEGREE_TOTALS,
  getTotalUnits,
  getUpperDivisionCsUnits,
  getUpperDivisionUnits,
} from './planner/plannerUtils'
import { describeRequirement, describeStatus } from './requirementText'

type CreditMeterProps = {
  label: string
  units: number
  goal: number
  primary?: boolean
}

function CreditMeter({ label, units, goal, primary = false }: CreditMeterProps) {
  const progress = Math.min((units / goal) * 100, 100)

  return (
    <div className={`credit-meter${primary ? ' primary' : ''}`}>
      <div className="credit-meter-top">
        <span>{label}</span>
        <span>
          <strong>{units}</strong> / {goal} units
        </span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.min(units, goal)}
        aria-valuemin={0}
        aria-valuemax={goal}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

function RequirementRow({ requirement }: { requirement: RequirementProgress }) {
  const done = requirement.status !== 'missing'

  return (
    <div className={`requirement-row ${requirement.status}`}>
      <span className={`requirement-icon ${done ? 'breadth' : 'electives'}`} aria-hidden="true">
        {done ? '✓' : '○'}
      </span>
      <span className="requirement-copy">
        <strong>{requirement.name}</strong>
        <small>
          {describeRequirement(requirement)}
          {requirement.usesPermissionCourse ? ' · needs permission' : ''}
        </small>
      </span>
      <span className="requirement-count">{describeStatus(requirement)}</span>
    </div>
  )
}

type ProgressRailProps = {
  plannedCourses: Course[]
  requirements?: RequirementProgress[]
  isGuest: boolean
  isLoading?: boolean
  error?: string
}

export function ProgressRail({
  plannedCourses,
  requirements,
  isGuest,
  isLoading = false,
  error,
}: ProgressRailProps) {
  const plannedUnits = getTotalUnits(plannedCourses)

  return (
    <aside className="progress-rail" aria-labelledby="progress-heading">
      <div className="rail-heading">
        <p className="section-kicker">Your degree</p>
        <h1 id="progress-heading">Progress</h1>
        <p className="rail-description">
          A snapshot of your path to graduation.
        </p>
      </div>

      <section className="degree-card" aria-label="Degree progress summary">
        <div className="degree-card-top">
          <span className="degree-icon" aria-hidden="true">✦</span>
          <span className="degree-label">Computing Science</span>
        </div>
        <div className="credit-count">
          <strong>{plannedUnits}</strong>
          <span>units planned</span>
        </div>
        <CreditMeter label="Total units" units={plannedUnits} goal={DEGREE_TOTALS.totalUnits} primary />
        <CreditMeter
          label="Upper division"
          units={getUpperDivisionUnits(plannedCourses)}
          goal={DEGREE_TOTALS.upperDivisionUnits}
        />
        <CreditMeter
          label="Upper division CMPT, MACM, MATH"
          units={getUpperDivisionCsUnits(plannedCourses)}
          goal={DEGREE_TOTALS.upperDivisionCsUnits}
        />
        {plannedCourses.length === 0 && (
          <p className="degree-footnote">Add courses to see your progress here.</p>
        )}
      </section>

      <section className="requirements" aria-labelledby="requirements-heading">
        <div className="section-title-row">
          <h2 id="requirements-heading">Requirement groups</h2>
          {isLoading && <span className="requirements-loading" aria-live="polite">Updating…</span>}
        </div>

        {requirements?.map((requirement) => (
          <RequirementRow requirement={requirement} key={requirement.requirementId} />
        ))}

        {!requirements && isGuest && (
          <p className="requirements-empty">Log in to see which degree requirements your plan covers.</p>
        )}
        {!requirements && !isGuest && error && (
          <p className="requirements-empty" role="alert">{error}</p>
        )}
        {!requirements && !isGuest && !error && (
          <p className="requirements-empty">Loading requirements…</p>
        )}
        {requirements && error && (
          <p className="requirements-empty" role="alert">{error}</p>
        )}
      </section>

      <div className="rail-tip">
        <span className="tip-icon" aria-hidden="true">✦</span>
        <p>
          <strong>Make it yours</strong>
          <br />
          Build a plan that fits your goals and pace.
        </p>
      </div>
      <p className="requirements-note">
        Requirements can vary by calendar year. Always confirm with the SFU Calendar.
      </p>
    </aside>
  )
}

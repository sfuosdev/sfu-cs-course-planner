import type { Course } from '../../types/Course'
import { termDates } from './constants'
import { getTotalUnits } from './plannerUtils'
import type { SemesterOption, Term } from './types'
import type { CourseCheck } from '../../types/Prerequisite'
import { CompletedCheckbox } from './CompletedCheckbox'

type TermCardProps = {
  term: Term
  semesterKey: string
  courses: Course[]
  prerequisiteChecks: Map<number, CourseCheck>
  isSelected: boolean
  semesterOptions: SemesterOption[]
  onSelect: (semesterKey: string) => void
  onMoveCourse: (fromTerm: string, toTerm: string, courseId: number) => void
  onRemoveCourse: (semesterKey: string, courseId: number) => void
}

function PrerequisiteBadge({ check }: { check?: CourseCheck }) {
  if (!check) return null // the check hasn't come back yet

  if (check.status !== 'met') {
    // e.g. "Needs: CMPT 120 or CMPT 130"
    const needs = check.unmetGroups
      .map((group) => group.map((c) => c.courseCode).join(' or '))
      .join('; ')
    return (
      <span className={`prereq-badge ${check.status}`} title={`Needs: ${needs}`}>
        {check.status === 'missing' ? 'Missing prereq' : 'Prereq too late'}
      </span>
    )
  }

  if (check.hasUnsupportedPrerequisites) {
    return (
      <span className="prereq-badge unsupported" title="Some prerequisites can't be checked. See the course's SFU prerequisites.">
        Check prereqs
      </span>
    )
  }

  return null 
}

export function TermCard({
  term,
  semesterKey,
  courses,
  prerequisiteChecks,
  isSelected,
  semesterOptions,
  onSelect,
  onMoveCourse,
  onRemoveCourse,
}: TermCardProps) {
  const units = getTotalUnits(courses)

  return (
    <section
      className={`term-card${isSelected ? ' selected' : ''}`}
      onClick={(event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('button, select, input')
        ) {
          return
        }
        onSelect(semesterKey)
      }}
    >
      <div className="term-card-heading">
        <button
          type="button"
          className="term-select-button"
          aria-pressed={isSelected}
          onClick={() => onSelect(semesterKey)}
        >
          <span>{term}</span>
          <span>{termDates[term]}</span>
        </button>
      </div>

      <div className="term-dropzone">
        {courses.length === 0 ? (
          <>
            <span className="plus-mark" aria-hidden="true">+</span>
            <span>{isSelected ? 'Selected for courses' : 'Choose term'}</span>
          </>
        ) : (
          courses.map((course) => (
            <div className="planned-course" key={course.id}>
              <CompletedCheckbox course={course} />
              <span>{course.courseCode}</span>
              <PrerequisiteBadge check={prerequisiteChecks.get(course.id)} />
              <select
                className="move-course-select"
                defaultValue=""
                aria-label={`Move ${course.courseCode} from ${term}`}
                onChange={(event) =>
                  onMoveCourse(semesterKey, event.target.value, course.id)
                }
              >
                <option value="" disabled>
                  Move to…
                </option>
                {semesterOptions
                  .filter((semester) => semester.key !== semesterKey)
                  .map((semester) => (
                    <option key={semester.key} value={semester.key}>
                      {semester.label}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="remove-course-button"
                aria-label={`Remove ${course.courseCode} from ${term}`}
                onClick={() => onRemoveCourse(semesterKey, course.id)}
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>

      <div className="term-units">{units} units</div>
    </section>
  )
}

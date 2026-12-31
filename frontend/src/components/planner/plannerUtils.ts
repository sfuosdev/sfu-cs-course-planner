import type { Course } from '../../types/Course'
import { terms } from './constants'
import type { SemesterCourses, SemesterOption, Term } from './types'

export const termKey = (year: number, term: Term) =>
  `year-${year}-${term.toLowerCase()}`

export const formatTermLabel = (key: string) => {
  const [, year, term] = key.split('-')
  return `Year ${year} · ${term[0].toUpperCase()}${term.slice(1)}`
}

export const getTotalUnits = (courses: Course[]) =>
  courses.reduce((total, course) => total + course.credits, 0)

export const getPlannedCoursesCount = (plannedCourses: SemesterCourses) =>
  Object.values(plannedCourses).flat().length

export const getPlannedUnits = (plannedCourses: SemesterCourses) =>
  getTotalUnits(Object.values(plannedCourses).flat())

// Credit totals from the Computing Science Major graduation planner (app/data/cmpt_major.json)
export const DEGREE_TOTALS = {
  totalUnits: 120,
  upperDivisionUnits: 45,
  upperDivisionCsUnits: 39,
  upperDivisionCsDepts: ['CMPT', 'MACM', 'MATH'],
}

/** "CMPT 105W" -> { dept: "CMPT", level: 105 } */
export const parseCourseCode = (courseCode: string) => {
  const [dept = '', number = ''] = courseCode.trim().split(/\s+/)
  return { dept: dept.toUpperCase(), level: parseInt(number, 10) || 0 }
}

export const isUpperDivision = (course: Course) => parseCourseCode(course.courseCode).level >= 300

export const getUpperDivisionUnits = (courses: Course[]) =>
  getTotalUnits(courses.filter(isUpperDivision))

export const getUpperDivisionCsUnits = (courses: Course[]) =>
  getTotalUnits(
    courses.filter(
      (course) =>
        isUpperDivision(course) &&
        DEGREE_TOTALS.upperDivisionCsDepts.includes(parseCourseCode(course.courseCode).dept),
    ),
  )

export const getSemesterOptions =(years: number[]): SemesterOption[] =>
  years.flatMap((year) =>
    terms.map((term) => {
      const key = termKey(year, term)
      return { key, label: formatTermLabel(key) }
    }),
  )

export const isCoursePlanned = (
  plannedCourses: SemesterCourses,
  courseId: number,
) =>
  Object.values(plannedCourses)
    .flat()
    .some((course) => course.id === courseId)

from collections import defaultdict
from dataclasses import dataclass
from typing import Iterable, Protocol
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Course, Plan

SEASON_ORDER = {"fall": 0, "spring": 1, "summer": 2}

# Admission to Computing Science needs Pre-Calculus 12, which SFU accepts in place
# of MATH 100 for these prerequisites. sfucourses leaves the high-school option out
# of its trees, so the check counts MATH 100 as done for every student.
ADMISSION_EQUIVALENT_CODES = ("MATH 100",)


def admission_equivalent_ids(db: Session) -> set[int]:
    return set(db.scalars(select(Course.id).where(Course.course_code.in_(ADMISSION_EQUIVALENT_CODES))))


def term_index(year: int, season: str) -> int:
    return (year - 1) * 3 + SEASON_ORDER[season]


class Placement(Protocol):
    """A course placed in a term. PlanCourse fits this, and so does GuestPlacement."""
    course_id: int
    course: Course
    year: int
    season: str


@dataclass
class GuestPlacement:
    """A placement that isn't saved, sent by a guest."""
    course_id: int
    course: Course
    year: int
    season: str


@dataclass
class CourseCheck:
    placement: Placement
    status: str      # "met" | "out_of_order" | "missing"
    unmet_groups: list[list[Course]]
    has_unsupported_prerequisites: bool


def check_courses(placements: Iterable[Placement], completed_ids: Iterable[int] = ()) -> list[CourseCheck]:
    placements = list(placements)
    completed = set(completed_ids)
    in_plan = completed | {p.course_id for p in placements}
    results = []
    for pc in placements:
        here = term_index(pc.year, pc.season)
        before = completed | {
            other.course_id for other in placements
            if term_index(other.year, other.season) < here
        }
        groups = defaultdict(list)
        for p in pc.course.prerequisites:
            groups[p.group_number].append(p.required_course)
        unmet = [group for group in groups.values()
                 if not any(course.id in before for course in group)]

        if not unmet:
            status = "met"
        elif all(any(course.id in in_plan for course in group) for group in unmet):
            status = "out_of_order"
        else:
            status = "missing"

        results.append(CourseCheck(
            placement=pc,
            status=status,
            unmet_groups=unmet,
            has_unsupported_prerequisites=pc.course.has_unsupported_prerequisites,
        ))
    return results


def check_plan(plan: Plan, completed_ids: Iterable[int] = ()) -> list[CourseCheck]:
    return check_courses(plan.plan_courses, completed_ids)


def sort_checks(checks: list[CourseCheck]) -> list[CourseCheck]:
    return sorted(checks, key=lambda c: (term_index(c.placement.year, c.placement.season),
                                         c.placement.course.course_code))
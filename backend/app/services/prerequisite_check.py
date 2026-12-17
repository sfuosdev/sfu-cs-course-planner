from dataclasses import dataclass
from app.models import PlanCourse, Course, Plan
from typing import Iterable
from collections import defaultdict

SEASON_ORDER = {"fall": 0, "spring": 1, "summer": 2}

def term_index(year: int, season: str) -> int:
    return (year -1)*3 + SEASON_ORDER[season]

@dataclass
class CourseCheck:
    plan_course: PlanCourse
    status: str      # "met" | "out_of_order" | "missing"
    unmet_groups:list[list[Course]]
    has_unsupported_prerequisites: bool

def check_plan(plan: Plan, completed_ids: Iterable[int] = ()) -> list[CourseCheck]:
    completed = set(completed_ids)
    in_plan = completed | {pc.course_id for pc in plan.plan_courses}
    results = []
    for pc in plan.plan_courses:
        here = term_index(pc.year, pc.season)
        before = completed | {
            other.course_id for other in plan.plan_courses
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
            plan_course=pc,
            status=status,
            unmet_groups=unmet,
            has_unsupported_prerequisites=pc.course.has_unsupported_prerequisites,
        ))    
    return results

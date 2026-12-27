"""Compare a student's courses with a program's requirements.

Each requirement is counted in *groups*. Courses that share a ``group_label`` are
alternatives, so a group counts once no matter how many of its courses were taken.
A course with no label is its own group. A requirement is satisfied when the
groups counted reach ``min_courses`` and/or the credits of those groups reach
``min_credits`` (whichever are set; if neither is set, one group is enough).

A course counts toward at most one requirement (no double counting). When courses
could fit several requirements, ``allocate_courses`` shares them out so as many
requirements as possible are filled, starting with the most restrictive ones.

Status of a requirement:

* ``met``: completed courses alone satisfy it
* ``planned``: it is satisfied once the planned courses are added
* ``missing``: it is not satisfied even with the planned courses
"""

from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Course, Plan, ProgramRequirement, ProgramRequirementCourse

MET = "met"
PLANNED = "planned"
MISSING = "missing"


@dataclass
class RequirementProgress:
    requirement: ProgramRequirement
    status: str
    completed_count: int = 0
    planned_count: int = 0          # additional groups the plan adds on top of completed
    completed_credits: int = 0
    planned_credits: int = 0        # additional credits the plan adds on top of completed
    uses_permission_course: bool = False
    counted_courses: list[Course] = field(default_factory=list)

    @property
    def courses_remaining(self) -> int:
        needed = self.requirement.min_courses or 0
        return max(0, needed - self.completed_count - self.planned_count)

    @property
    def credits_remaining(self) -> int:
        needed = self.requirement.min_credits or 0
        return max(0, needed - self.completed_credits - self.planned_credits)


def _is_satisfied(requirement: ProgramRequirement, count: int, credits: int) -> bool:
    if requirement.min_courses is None and requirement.min_credits is None:
        return count >= 1
    if requirement.min_courses is not None and count < requirement.min_courses:
        return False
    if requirement.min_credits is not None and credits < requirement.min_credits:
        return False
    return True


def _count_groups(
    links: Iterable[ProgramRequirementCourse], taken: set[int]
) -> tuple[int, int, list[ProgramRequirementCourse]]:
    """Groups with at least one taken course, their credits, and the course counted for each."""
    best: dict[str, ProgramRequirementCourse] = {}
    for link in links:
        if link.course_id not in taken:
            continue
        key = link.group_label if link.group_label is not None else f"course:{link.course_id}"
        current = best.get(key)
        # Within a group, prefer a course that needs no permission.
        if current is None or (current.needs_permission and not link.needs_permission):
            best[key] = link
    counted = list(best.values())
    return len(counted), sum(link.course.credits for link in counted), counted


def _group_key(link: ProgramRequirementCourse) -> str:
    return link.group_label if link.group_label is not None else f"course:{link.course_id}"


def _slots_needed(requirement: ProgramRequirement) -> int:
    """How many groups a requirement can use: its minimum, or every group if only credits are set."""
    if requirement.min_courses is not None:
        return requirement.min_courses
    if requirement.min_credits is not None:
        return len({_group_key(link) for link in requirement.courses})
    return 1


def allocate_courses(
    requirements: list[ProgramRequirement], taken: set[int]
) -> dict[int, list[ProgramRequirementCourse]]:
    """Share ``taken`` courses between requirements so no course is counted twice.

    Returns, for each requirement id, the link of the course counted for each of its
    groups. Requirements are filled one at a time: those that can be completed first,
    the ones with the fewest eligible courses first among them, and an earlier
    requirement never loses a course to a later one.
    Within that, as many requirements as possible are filled (a course that fits two
    requirements can be moved to the other one if that lets a third one be filled).
    """
    source, sink = "source", "sink"
    capacity: dict = defaultdict(lambda: defaultdict(int))
    links: dict[tuple, ProgramRequirementCourse] = {}
    group_nodes: dict[int, list[tuple]] = defaultdict(list)

    for requirement in requirements:
        requirement_node = ("requirement", requirement.id)
        # Courses that need no permission come first so they are tried first.
        ordered = sorted(requirement.courses, key=lambda l: (l.needs_permission, l.course.course_code))
        for link in ordered:
            if link.course_id not in taken:
                continue
            course_node = ("course", link.course_id)
            group_node = ("group", requirement.id, _group_key(link))
            if group_node not in group_nodes[requirement.id]:
                group_nodes[requirement.id].append(group_node)
                capacity[group_node][requirement_node] = 1
            capacity[source][course_node] = 1
            capacity[course_node][group_node] = 1
            links[(requirement.id, group_node[2], link.course_id)] = link

    def augment() -> bool:
        parent = {source: None}
        queue = deque([source])
        while queue:
            node = queue.popleft()
            for nxt, room in list(capacity[node].items()):
                if room > 0 and nxt not in parent:
                    parent[nxt] = node
                    if nxt == sink:
                        while parent[nxt] is not None:
                            capacity[parent[nxt]][nxt] -= 1
                            capacity[nxt][parent[nxt]] += 1
                            nxt = parent[nxt]
                        return True
                    queue.append(nxt)
        return False

    def pool_size(r: ProgramRequirement) -> int:
        return len({l.course_id for l in r.courses})

    def cannot_be_filled(r: ProgramRequirement) -> bool:
        # Fewer groups with a taken course than it needs, even before sharing.
        if r.min_courses is None:
            return False
        return len({_group_key(l) for l in r.courses if l.course_id in taken}) < r.min_courses

    # Requirements that can be filled go first. The others only get what is left over,
    # so they don't take courses a requirement could actually be completed with.
    order = sorted(requirements, key=lambda r: (cannot_be_filled(r), pool_size(r), r.id))
    for requirement in order:
        capacity[("requirement", requirement.id)][sink] = _slots_needed(requirement)
        while augment():
            pass

    result: dict[int, list[ProgramRequirementCourse]] = {r.id: [] for r in requirements}
    used: set[int] = set()
    for (requirement_id, group, course_id), link in links.items():
        # Flow on course -> group shows up as spare capacity on the reverse edge.
        if capacity[("group", requirement_id, group)][("course", course_id)] > 0:
            result[requirement_id].append(link)
            used.add(course_id)

    # A permission course only counts if no regular course of its group is free to use.
    for requirement_id, chosen in result.items():
        for i, link in enumerate(chosen):
            if not link.needs_permission:
                continue
            group = _group_key(link)
            for (rid, key, course_id), other in links.items():
                if rid == requirement_id and key == group and not other.needs_permission \
                        and course_id not in used:
                    chosen[i] = other
                    used.discard(link.course_id)
                    used.add(course_id)
                    break
    return result


def _totals(links: list[ProgramRequirementCourse]) -> tuple[int, int]:
    return len(links), sum(link.course.credits for link in links)


def requirement_progress(
    requirement: ProgramRequirement,
    completed_ids: set[int],
    planned_ids: set[int],
    *,
    completed_links: list[ProgramRequirementCourse] | None = None,
    total_links: list[ProgramRequirementCourse] | None = None,
) -> RequirementProgress:
    """Progress of one requirement.

    By default the requirement is looked at on its own. ``get_plan_progress`` passes
    ``completed_links`` and ``total_links`` from ``allocate_courses`` so courses are
    not shared between requirements.
    """
    if completed_links is None:
        completed_links = _count_groups(requirement.courses, completed_ids)[2]
    if total_links is None:
        total_links = _count_groups(requirement.courses, completed_ids | planned_ids)[2]

    completed_count, completed_credits = _totals(completed_links)
    total_count, total_credits = _totals(total_links)

    if _is_satisfied(requirement, completed_count, completed_credits):
        status = MET
    elif _is_satisfied(requirement, total_count, total_credits):
        status = PLANNED
    else:
        status = MISSING

    return RequirementProgress(
        requirement=requirement,
        status=status,
        completed_count=completed_count,
        planned_count=total_count - completed_count,
        completed_credits=completed_credits,
        planned_credits=total_credits - completed_credits,
        uses_permission_course=any(link.needs_permission for link in total_links),
        counted_courses=[link.course for link in total_links],
    )


def normalize_program_code(code: str) -> str:
    """'cmpt-major' and 'CMPT_MAJOR' are the same program."""
    return code.strip().upper().replace("-", "_")


def get_requirements(db: Session, program_code: str) -> list[ProgramRequirement]:
    return list(db.scalars(
        select(ProgramRequirement)
        .options(
            selectinload(ProgramRequirement.courses).selectinload(ProgramRequirementCourse.course)
        )
        .where(ProgramRequirement.program_code == normalize_program_code(program_code))
        .order_by(ProgramRequirement.id)
    ))


def get_plan_progress(
    db: Session,
    plan: Plan,
    program_code: str,
    completed_ids: Iterable[int] = (),
) -> list[RequirementProgress] | None:
    """Progress of ``plan`` against every requirement of the program.

    ``completed_ids`` are the IDs of courses the student has already finished. Every
    other course in the plan counts as planned. Returns None if the program has no
    requirements.
    """
    requirements = get_requirements(db, program_code)
    if not requirements:
        return None

    completed = set(completed_ids)
    planned = {pc.course_id for pc in plan.plan_courses} - completed

    # Each course is counted for one requirement only, so share the courses out first.
    completed_alloc = allocate_courses(requirements, completed)
    total_alloc = allocate_courses(requirements, completed | planned)
    return [
        requirement_progress(
            r, completed, planned,
            completed_links=completed_alloc[r.id],
            total_links=total_alloc[r.id],
        )
        for r in requirements
    ]

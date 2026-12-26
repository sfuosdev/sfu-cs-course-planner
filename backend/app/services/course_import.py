from app.models import Prerequisite, Course as CourseRow
from app.schemas.course import Course as CourseData
from datetime import datetime, timezone
from dataclasses import dataclass
from sqlalchemy import select, delete
from sqlalchemy.orm import Session

@dataclass
class ImportStats:
    created: int = 0
    updated: int = 0
    unchanged: int = 0
    prerequisites: int = 0

def normalize_dept(raw: str) -> str:
    return raw.strip().upper()

def normalize_number(raw: str) -> str:
    return raw.strip().upper()

def normalize_title(raw: str) -> str:
    return " ".join(raw.split())

def make_course_code(dept: str, number: str) -> str:
    return normalize_dept(dept)+" "+normalize_number(number)

def empty_to_none(value: str | None) -> str | None:
    return value or None

def parse_credits(units: str | None) -> int:
    try:
        return int(units)
    except (TypeError, ValueError):
        return 0

def prerequisite_groups(tree) -> list[list[str]]:
    if tree is None:
        return []
    if tree.type == "course" and tree.id:
        return [[tree.id]]
    if tree.type == "and":
        groups = []
        for child in tree.children:
            groups.extend(prerequisite_groups(child))
        return groups
    if tree.type == "or":
        group = [[]]
        for child in tree.children:
            child_groups = prerequisite_groups(child)
            new_groups = []
            for g in group:
                for c in child_groups:
                    new_groups.append(g + c)
            group = new_groups
        return [list(dict.fromkeys(g)) for g in group if g]
    return []

SUPPORTED_NODE_TYPES = {"and", "or"}

def tree_is_fully_supported(tree) -> bool:
    if tree is None:
        return True
    if tree.type == "course":
        return bool(tree.id)
    if tree.type in SUPPORTED_NODE_TYPES:
        return all(tree_is_fully_supported(child) for child in tree.children)
    return False 

def upsert_course(db: Session, data: CourseData) -> tuple[CourseRow, bool, bool]:
    dept = normalize_dept(data.dept)
    number = normalize_number(data.number)
    is_created = False
    row = db.scalar(
        select(CourseRow).where(CourseRow.dept == dept, CourseRow.number == number)   
    )
    if row is None:
        row = CourseRow(dept=dept, number=number)
        db.add(row)
        is_created = True

    updates = {
        "course_code": make_course_code(dept, number),
        "title": normalize_title(data.title),
        "credits": parse_credits(data.units),
        "description": empty_to_none(data.description),
        "prerequisites_text": empty_to_none(data.prerequisites),
        "corequisites_text": empty_to_none(data.corequisites)
    }

    changed = False
    for field, new_value in updates.items():
        if getattr(row, field) != new_value:
            setattr(row, field, new_value)
            changed = True
    
    row.last_synced_at = datetime.now(timezone.utc)
    db.flush()
    return row, is_created, changed

def find_course(db: Session, rows: dict, code: str) -> CourseRow | None:
    return rows.get(code) or db.scalar(select(CourseRow).where(CourseRow.course_code == code))

def import_courses(db: Session, courses: list[CourseData]) -> ImportStats:
    stats = ImportStats()
    rows = {}
    unique = {make_course_code(c.dept, c.number): c for c in courses}

    try:
        for course in unique.values():
            row, is_created, changed = upsert_course(db, course)
            rows[row.course_code] = row
            if is_created:
                stats.created += 1
            elif changed:
                stats.updated += 1
            else:
                stats.unchanged += 1

        for course in unique.values():
            row = rows[make_course_code(course.dept, course.number)]
            db.execute(delete(Prerequisite).where(Prerequisite.course_id == row.id))
            unsupported = not tree_is_fully_supported(course.prerequisite_tree)
            groups = prerequisite_groups(course.prerequisite_tree)
            group_number = 0
            for group in groups:
                required = [find_course(db, rows, code) for code in group]
                if None in required:
                    unsupported = True  # a course we don't have: this group is lost
                    continue
                required = [r for r in required if r.id != row.id]
                if not required:
                    continue
                group_number += 1
                for r in required:
                    db.add(Prerequisite(course_id=row.id, required_course_id=r.id, group_number=group_number))
                    stats.prerequisites += 1
            if row.prerequisites_text and group_number == 0:
                unsupported = True
            row.has_unsupported_prerequisites = unsupported
        db.commit()
        return stats
    except Exception:
        db.rollback()
        raise
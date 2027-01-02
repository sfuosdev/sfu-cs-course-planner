from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.models import Course, Prerequisite
from app.schemas.course_responses import ErrorResponse
from app.schemas.prerequisite_check import CourseCheckRequest, CourseListPrerequisitesResponse
from app.services.prerequisite_check import GuestPlacement, admission_equivalent_ids, check_courses, sort_checks

router = APIRouter(prefix="/api/prerequisites", tags=["prerequisites"])

@router.post(
    "/check",
    response_model=CourseListPrerequisitesResponse,
    responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
    summary="Check the prerequisites of a list of courses that isn't saved",
)
def check(payload: CourseCheckRequest, db: Session = Depends(get_db)) -> CourseListPrerequisitesResponse:
    ids = [c.course_id for c in payload.courses]
    if len(ids) != len(set(ids)):
        raise HTTPException(status_code=422, detail="A course can only appear once")

    courses = {
        c.id: c for c in db.scalars(
            select(Course)
            .where(Course.id.in_(ids))
            .options(selectinload(Course.prerequisites).selectinload(Prerequisite.required_course))
        )
    }
    missing = sorted(set(ids) - courses.keys())
    if missing:
        raise HTTPException(status_code=404, detail=f"Course not found: {missing}")

    placements = [
        GuestPlacement(course_id=c.course_id, course=courses[c.course_id], year=c.year, season=c.season)
        for c in payload.courses
    ]
    completed = set(payload.completed_course_ids) | admission_equivalent_ids(db)
    checks = sort_checks(check_courses(placements, completed))
    return CourseListPrerequisitesResponse(
        courses=[
            {
                "course": c.placement.course,
                "year": c.placement.year,
                "season": c.placement.season,
                "status": c.status,
                "unmet_groups": c.unmet_groups,
                "has_unsupported_prerequisites": c.has_unsupported_prerequisites,
            }
            for c in checks
        ],
    )
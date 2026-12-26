"""User courses endpoints: Routes for handling courses that a user has taken."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from app.api.deps import get_current_user
from app.db import get_db
from app.models import User, UserCourse, Course
from app.schemas.course_responses import ErrorResponse
from app.schemas.user_courses import UserCourseResponse, UserCourseUpdate

router = APIRouter(
    prefix="/api/user-courses",
    tags=["user-courses"],
    responses={401: {"model": ErrorResponse}},
)

@router.get("",
            response_model=list[UserCourseResponse],
            summary="List which courses I have taken"
            )
def get_user_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    records = (
        select(UserCourse)
        .options(joinedload(UserCourse.course))
        .where(UserCourse.user_id == current_user.id)
        )
    return db.scalars(records).all()

@router.put("/{course_id}",
              response_model=UserCourseResponse,
              responses={404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
              summary="Update the status and grade of a taken course")
def upsert_user_course(
    course_id: int,
    payload: UserCourseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify the course exists
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found",
        )

    # Get the entry information if it exists
    record = (
        select(UserCourse)
        .options(joinedload(UserCourse.course))
        .where(
            UserCourse.user_id == current_user.id,
            UserCourse.course_id == course_id
        )
    )
    user_course = db.scalars(record).first()

    # Upsert
    if user_course is not None:
        # Update user_course entry
        user_course.status = payload.status
        user_course.grade = payload.grade
    else:
        # Create user_course entry
        user_course = UserCourse(
            user_id=current_user.id,
            course_id=course_id,
            course=course,
            status=payload.status,
            grade=payload.grade,
        )
        db.add(user_course)

    # Commit to db, or rollback in the event of an error
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Course status conflict. Reload and try again"
        )

    db.refresh(user_course)
    return user_course

@router.delete("/{course_id}",
               status_code=status.HTTP_204_NO_CONTENT,
               summary="Mark a course as not taken")
def delete_user_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Response:
    record = (
        select(UserCourse)
        .where(
            UserCourse.user_id == current_user.id,
            UserCourse.course_id == course_id
            )
        )
    user_course = db.scalars(record).first()
    if user_course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found in user's courses"
        )

    db.delete(user_course)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

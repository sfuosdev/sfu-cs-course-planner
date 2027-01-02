from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.schemas.course_responses import CourseSummary
from app.schemas.plan_courses import Season, PlanCourseCreate

MAX_CHECK_COURSES = 200

class CourseCheckBase(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    course: CourseSummary
    year: int
    season: Season
    status: Literal["met", "out_of_order", "missing"]
    unmet_groups: list[list[CourseSummary]]
    has_unsupported_prerequisites: bool


class CourseCheckResponse(CourseCheckBase):
    plan_course_id: int


class PlanPrerequisitesResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    plan_id: int
    courses: list[CourseCheckResponse]

class CourseCheckRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    courses: list[PlanCourseCreate] = Field(max_length=MAX_CHECK_COURSES)
    completed_course_ids: list[int] = Field(default=[], max_length=MAX_CHECK_COURSES)


class CourseListPrerequisitesResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    courses: list[CourseCheckBase]
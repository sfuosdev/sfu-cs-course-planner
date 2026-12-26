from typing import Literal

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app.schemas.course_responses import CourseSummary
from app.schemas.plan_courses import Season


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
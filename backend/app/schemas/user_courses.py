from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator
from app.schemas.course_responses import CourseSummary
from pydantic.alias_generators import to_camel

Status = Literal["in_progress", "completed"]
Grade = Literal[
    "A+", "A", "A-",
    "B+", "B", "B-",
    "C+", "C", "C-",
    "D", "F", "N", "P", "W"
]

class UserCourseUpdate(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    status: Status
    grade: Grade | None = None

    @model_validator(mode="after")
    def grade_only_when_completed(self):
        if self.status == "in_progress" and self.grade is not None:
            raise ValueError("an in-progress course cannot have a grade")
        return self

class UserCourseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True,
                              alias_generator=to_camel,
                              populate_by_name=True)

    id: int
    course: CourseSummary
    status: Status
    grade: Grade | None = None

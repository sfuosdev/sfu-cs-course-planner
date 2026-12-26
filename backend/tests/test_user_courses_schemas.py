"""Tests for app/schemas/user_courses.py and app/models/user_courses.py"""

import pytest
from pydantic import ValidationError

from app.models import Course, UserCourse
from app.schemas.user_courses import UserCourseResponse, UserCourseUpdate


# ---------- Fixtures for use during tests ----------
@pytest.fixture
def cmpt125():
    return Course(
        id=3, course_code="CMPT 125", title="Intro CS II", credits=3
    )

@pytest.fixture
def cmpt125_taken(cmpt125):
    return UserCourse(
        id=1,
        user_id=1,
        course_id=3,
        course=cmpt125,
        status="completed",
        grade="A"
    )

# ---------- Response schemas: model -> schema -> JSON ----------
# model_dump(mode="json", by_alias=True) produces exactly what FastAPI will send.
def test_user_course_response_json(cmpt125_taken):
    data = UserCourseResponse.model_validate(cmpt125_taken).model_dump(mode="json", by_alias=True)

    assert data == {
        "id": 1,
        "course": {
            "id":3,
            "courseCode":"CMPT 125",
            "title":"Intro CS II",
            "credits":3
        },
        "status": "completed",
        "grade": "A",
    }

    # Fields in the UserCourse model that should not be in the UserCourseResponse schema
    assert "userId" not in data
    assert "courseId" not in data

def test_user_course_update_accepts_valid_payloads():
    in_progress = UserCourseUpdate.model_validate({"status": "in_progress"})
    assert in_progress.status == "in_progress"
    assert in_progress.grade is None

    completed = UserCourseUpdate.model_validate({"status": "completed", "grade": "A+"})
    assert completed.status == "completed"
    assert completed.grade == "A+"

@pytest.mark.parametrize(
    "bad_payload",
    [
        pytest.param({"status": "in_progress", "grade": "B"}, id="grade_when_in_progress"),
        pytest.param({"status": "dropped"}, id="invalid_status"),
        pytest.param({"status": "completed", "grade": "O"}, id="invalid_grade")
    ]
)
def test_user_course_update_rejects_invalid_payloads(bad_payload):
    with pytest.raises(ValidationError):
        UserCourseUpdate.model_validate(bad_payload)

def test_user_course_table_constraints():
    table = UserCourse.__table__
    constraint_names = {c.name for c in table.constraints}
    assert {"id", "user_id", "course_id", "status", "grade"} <= set(table.columns.keys())
    assert table.c.grade.nullable
    assert not table.c.status.nullable
    assert {"unique_user_course", "ck_user_course_status"} <= set(constraint_names)

"""Tests app/api/user_courses.py"""

import pytest
from sqlalchemy import select

from app.models import Course, UserCourse


PASSWORD = "correct horse battery"


def sign_up(client, email):
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "username": "Test user"},
    )
    assert response.status_code == 201
    return response.json()["id"]

def create_course(session_factory, code="225", title="Data Structures"):
    dept = "CMPT"
    with session_factory() as db:
        course = Course(
            title=title,
            course_code=f"{dept} {code}",
            credits=3,
            dept=dept,
            number=code,
        )
        db.add(course)
        db.commit()
        db.refresh(course)
        return course.id


@pytest.fixture
def alice(client):
    sign_up(client, "alice@sfu.ca")
    return client


@pytest.fixture
def bob(make_client, alice):
    bob_client = make_client()
    sign_up(bob_client, "bob@sfu.ca")
    return bob_client


# ---------- Signed out ----------

@pytest.mark.parametrize(
        "method, path, body",
        [
            ("GET", "/api/user-courses", None),
            ("PUT", "/api/user-courses/1", {"status": "in_progress"}),
            ("DELETE", "/api/user-courses/1", None),
        ],
)
def test_user_courses_routes_require_sign_in(client, method, path, body):
    response = client.request(method, path, json=body)
    assert response.status_code == 401
    assert response.json() == {"detail": "Not authenticated"}

def test_user_courses_routes_reject_a_signed_out_session(client):
    sign_up(client, "alice@sfu.ca")
    client.post("/api/auth/logout")

    assert client.get("/api/user-courses").status_code == 401


# ---------- GET /api/user-courses ----------

def test_get_user_courses_empty(alice):
    response = alice.get("/api/user-courses")
    assert response.status_code == 200
    assert response.json() == []

def test_get_user_courses_returns_current_user_courses(alice, bob, session_factory):
    cmpt125 = create_course(session_factory, code="125", title="Intro CS II")
    cmpt225 = create_course(session_factory, code="225", title="Data Structures")

    alice.put(f"/api/user-courses/{cmpt125}", json={"status": "completed", "grade": "A"})
    bob.put(f"/api/user-courses/{cmpt225}", json={"status": "in_progress"})

    response = alice.get("/api/user-courses")
    assert response.status_code == 200

    data = response.json()
    assert len(data) == 1
    assert data[0]["status"] == "completed"
    assert data[0]["grade"] == "A"
    assert data[0]["course"] == {
        "id": cmpt125,
        "courseCode": "CMPT 125",
        "title": "Intro CS II",
        "credits": 3
    }


# ---------- PUT /api/user-courses/{course_id} ----------

def test_put_user_course_creates_new_entry(alice, session_factory):
    course_id = create_course(session_factory)
    response = alice.put(f"/api/user-courses/{course_id}", json={"status": "in_progress"})

    assert response.status_code == 200
    assert response.json() == {
        "id": 1,
        "course": {
            "id": course_id,
            "courseCode": "CMPT 225",
            "title": "Data Structures",
            "credits": 3
        },
        "status": "in_progress",
        "grade": None
    }

def test_put_user_course_updates_existing_entry(alice, session_factory):
    course_id = create_course(session_factory)
    in_progress = {"status": "in_progress"}
    first = alice.put(f"/api/user-courses/{course_id}", json=in_progress)
    assert first.status_code == 200
    row_id = first.json()["id"]

    completed = {"status": "completed", "grade": "A"}
    second = alice.put(f"/api/user-courses/{course_id}", json=completed)
    assert second.status_code == 200
    assert second.json() == {
        "id": row_id,
        "course": {
            "id": course_id,
            "courseCode": "CMPT 225",
            "title": "Data Structures",
            "credits": 3
        },
        "status": "completed",
        "grade": "A"
    }

    with session_factory() as db:
        rows = db.scalars(select(UserCourse)).all()
        assert len(rows) == 1

@pytest.mark.parametrize(
    "bad_body",
    [
        pytest.param({"status": "in_progress", "grade": "B"}, id="grade_when_in_progress"),     # in_progress course cannot have a grade
        pytest.param({"status": "dropped"}, id="invalid_status"),                               # invalid status
        pytest.param({"status": "completed", "grade": "O"}, id="invalid_grade"),                # invalid grade
    ],
)
def test_put_user_course_rejects_invalid_payloads(alice, session_factory, bad_body):
    course_id = create_course(session_factory)

    response = alice.put(f"/api/user-courses/{course_id}", json=bad_body)
    assert response.status_code == 422

def test_put_user_course_nonexistent_course_returns_404(alice):
    response = alice.put(
        "/api/user-courses/999999",
        json={"status": "in_progress"},
    )
    assert response.status_code == 404


# ---------- DELETE /api/user-courses/{course_id} ----------

def test_delete_user_course_removes_entry(alice, session_factory):
    course_id = create_course(session_factory)
    alice.put(f"/api/user-courses/{course_id}", json={"status": "completed", "grade": "B"})

    response = alice.delete(f"/api/user-courses/{course_id}")
    assert response.status_code == 204
    assert response.content == b""

    assert alice.get("/api/user-courses").json() == []

def test_delete_user_course_not_found_returns_404(alice, session_factory):
    course_id = create_course(session_factory)

    response = alice.delete(f"/api/user-courses/{course_id}")
    assert response.status_code == 404

def test_delete_user_course_cannot_delete_another_users_course(alice, bob, session_factory):
    course_id = create_course(session_factory)
    bob.put(f"/api/user-courses/{course_id}", json={"status": "in_progress"})

    response = alice.delete(f"/api/user-courses/{course_id}")
    assert response.status_code == 404

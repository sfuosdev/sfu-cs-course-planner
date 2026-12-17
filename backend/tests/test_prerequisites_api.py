import pytest

from app.models import Course, Prerequisite

PASSWORD = "correct horse battery"


# ---------- Helpers ----------

def sign_up(client, email):
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "username": "Test user"},
    )
    assert response.status_code == 201


def create_plan(client):
    response = client.post("/api/plans", json={"name": "My plan"})
    assert response.status_code == 201
    return response.json()["id"]


def create_course(session_factory, code):
    dept, number = code.split()
    with session_factory() as db:
        course = Course(title=code, course_code=code, credits=3, dept=dept, number=number)
        db.add(course)
        db.commit()
        return course.id


def add_prerequisite(session_factory, course_id, required_id, group_number=1):
    with session_factory() as db:
        db.add(Prerequisite(course_id=course_id, required_course_id=required_id,
                            group_number=group_number))
        db.commit()


def place(client, plan_id, course_id, year, season):
    response = client.post(
        f"/api/plans/{plan_id}/courses",
        json={"courseId": course_id, "year": year, "season": season},
    )
    assert response.status_code == 201


def prerequisites(client, plan_id):
    response = client.get(f"/api/plans/{plan_id}/prerequisites")
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def alice(client):
    sign_up(client, "alice@sfu.ca")
    return client


@pytest.fixture
def bob(make_client, alice):
    bob_client = make_client()
    sign_up(bob_client, "bob@sfu.ca")
    return bob_client


@pytest.fixture
def cmpt(session_factory):
    """CMPT 125 and CMPT 225, where CMPT 225 requires CMPT 125."""
    ids = {code: create_course(session_factory, code) for code in ("CMPT 125", "CMPT 225")}
    add_prerequisite(session_factory, ids["CMPT 225"], ids["CMPT 125"])
    return ids


# ---------- Access ----------

def test_prerequisites_require_sign_in(client):
    response = client.get("/api/plans/1/prerequisites")

    assert response.status_code == 401


def test_cannot_check_another_users_plan(alice, bob):
    plan_id = create_plan(alice)

    assert bob.get(f"/api/plans/{plan_id}/prerequisites").status_code == 404


def test_missing_plan_is_404(alice):
    assert alice.get("/api/plans/99999/prerequisites").status_code == 404


# ---------- Results ----------

def test_empty_plan_has_no_courses(alice):
    plan_id = create_plan(alice)

    assert prerequisites(alice, plan_id) == {"planId": plan_id, "courses": []}


def test_prerequisite_in_earlier_term_is_met(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 125"], 1, "fall")
    place(alice, plan_id, cmpt["CMPT 225"], 1, "spring")

    courses = prerequisites(alice, plan_id)["courses"]

    assert [(c["course"]["courseCode"], c["status"]) for c in courses] == [
        ("CMPT 125", "met"),
        ("CMPT 225", "met"),
    ]


def test_prerequisite_in_same_term_is_out_of_order(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 125"], 1, "fall")
    place(alice, plan_id, cmpt["CMPT 225"], 1, "fall")

    cmpt225 = prerequisites(alice, plan_id)["courses"][1]

    assert cmpt225["status"] == "out_of_order"
    assert [[c["courseCode"] for c in group] for group in cmpt225["unmetGroups"]] == [["CMPT 125"]]


def test_prerequisite_not_in_plan_is_missing(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 225"], 2, "fall")

    cmpt225 = prerequisites(alice, plan_id)["courses"][0]

    assert cmpt225["status"] == "missing"
    assert cmpt225["hasUnsupportedPrerequisites"] is False
    assert (cmpt225["year"], cmpt225["season"]) == (2, "fall")
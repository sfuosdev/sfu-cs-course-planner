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

# ---------- Guest check (no account) ----------

def guest_check(client, courses, completed=()):
    return client.post("/api/prerequisites/check", json={
        "courses": [{"courseId": cid, "year": y, "season": s} for cid, y, s in courses],
        "completedCourseIds": list(completed),
    })


def statuses(response):
    assert response.status_code == 200
    return {c["course"]["courseCode"]: c["status"] for c in response.json()["courses"]}


def test_guest_met_out_of_order_and_missing(client, session_factory):
    a = create_course(session_factory, "CMPT 120")
    b = create_course(session_factory, "CMPT 125")
    c = create_course(session_factory, "CMPT 225")
    d = create_course(session_factory, "CMPT 300")
    x = create_course(session_factory, "MACM 101")
    add_prerequisite(session_factory, b, a)   # 125 needs 120
    add_prerequisite(session_factory, c, b)   # 225 needs 125
    add_prerequisite(session_factory, d, x)   # 300 needs MACM 101, never planned

    result = statuses(guest_check(client, [
        (a, 1, "fall"), (b, 1, "spring"),     # in order -> met
        (c, 1, "spring"),                     # same term as 125 -> out_of_order
        (d, 2, "fall"),                       # MACM 101 not planned -> missing
    ]))
    assert result == {"CMPT 120": "met", "CMPT 125": "met",
                      "CMPT 225": "out_of_order", "CMPT 300": "missing"}


def test_guest_completed_courses_count(client, session_factory):
    a = create_course(session_factory, "CMPT 120")
    b = create_course(session_factory, "CMPT 125")
    add_prerequisite(session_factory, b, a)

    assert statuses(guest_check(client, [(b, 1, "fall")], completed=[a])) == {"CMPT 125": "met"}


def test_guest_duplicate_course_is_rejected(client, session_factory):
    a = create_course(session_factory, "CMPT 120")
    assert guest_check(client, [(a, 1, "fall"), (a, 2, "fall")]).status_code == 422


def test_guest_unknown_course_is_404(client):
    assert guest_check(client, [(9999, 1, "fall")]).status_code == 404


def test_guest_empty_list(client):
    assert statuses(guest_check(client, [])) == {}


def test_guest_response_has_no_plan_course_id(client, session_factory):
    a = create_course(session_factory, "CMPT 120")
    body = guest_check(client, [(a, 1, "fall")]).json()
    assert "planCourseId" not in body["courses"][0]

def test_math_100_counts_as_done_from_admission(client, session_factory):
    math100 = create_course(session_factory, "MATH 100")
    math151 = create_course(session_factory, "MATH 151")
    add_prerequisite(session_factory, math151, math100)

    assert statuses(guest_check(client, [(math151, 1, "fall")])) == {"MATH 151": "met"}

def test_math_100_counts_as_done_for_signed_in_users(alice, session_factory):
    math100 = create_course(session_factory, "MATH 100")
    math151 = create_course(session_factory, "MATH 151")
    add_prerequisite(session_factory, math151, math100)
    plan_id = create_plan(alice)
    place(alice, plan_id, math151, 1, "fall")

    assert prerequisites(alice, plan_id)["courses"][0]["status"] == "met"


# ---------- Completed courses (signed in) ----------

def mark_course(client, course_id, status):
    response = client.put(f"/api/user-courses/{course_id}", json={"status": status})
    assert response.status_code == 200


def test_completed_prerequisite_not_in_plan_is_met(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 225"], 1, "fall")
    mark_course(alice, cmpt["CMPT 125"], "completed")

    cmpt225 = prerequisites(alice, plan_id)["courses"][0]

    assert cmpt225["status"] == "met"
    assert cmpt225["unmetGroups"] == []


def test_completed_prerequisite_counts_whatever_term_it_is_in(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 225"], 1, "fall")
    place(alice, plan_id, cmpt["CMPT 125"], 2, "fall")
    mark_course(alice, cmpt["CMPT 125"], "completed")

    courses = prerequisites(alice, plan_id)["courses"]

    assert {c["course"]["courseCode"]: c["status"] for c in courses} == {
        "CMPT 225": "met",
        "CMPT 125": "met",
    }


def test_in_progress_prerequisite_does_not_count_as_completed(alice, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 225"], 1, "fall")
    mark_course(alice, cmpt["CMPT 125"], "in_progress")

    assert prerequisites(alice, plan_id)["courses"][0]["status"] == "missing"


def test_another_users_completed_courses_do_not_count(alice, bob, cmpt):
    plan_id = create_plan(alice)
    place(alice, plan_id, cmpt["CMPT 225"], 1, "fall")
    mark_course(bob, cmpt["CMPT 125"], "completed")

    assert prerequisites(alice, plan_id)["courses"][0]["status"] == "missing"

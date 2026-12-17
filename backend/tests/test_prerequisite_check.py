import pytest

from app.models import Course, Plan, PlanCourse, Prerequisite, User
from app.services.prerequisite_check import check_plan, term_index


# ---------- Helpers ----------

@pytest.fixture
def plan(db):
    user = User(email="student@sfu.ca", password_hash="x", username="student")
    db.add(user)
    db.flush()
    plan = Plan(user_id=user.id, name="My plan")
    db.add(plan)
    db.flush()
    return plan


def make_course(db, code, unsupported=False):
    dept, number = code.split()
    course = Course(course_code=code, dept=dept, number=number, title=code,
                    credits=3, has_unsupported_prerequisites=unsupported)
    db.add(course)
    db.flush()
    return course


def require(db, course, *groups):
    """Each argument after `course` is one group (a list of alternatives)."""
    for group_number, group in enumerate(groups, start=1):
        for required in group:
            db.add(Prerequisite(course_id=course.id, required_course_id=required.id,
                                group_number=group_number))
    db.flush()


def place(db, plan, course, year, season):
    db.add(PlanCourse(plan_id=plan.id, course_id=course.id, year=year, season=season))
    db.flush()


def check_for(db, plan, course, completed=()):
    db.expire_all() 
    for check in check_plan(plan, completed):
        if check.plan_course.course_id == course.id:
            return check
    raise AssertionError(f"{course.course_code} is not in the plan")

# ---------- Term order ----------

def test_terms_go_fall_spring_summer_then_next_year():
    assert (term_index(1, "fall") < term_index(1, "spring")
            < term_index(1, "summer") < term_index(2, "fall"))


# ---------- Statuses ----------

def test_course_without_prerequisites_is_met(db, plan):
    cmpt120 = make_course(db, "CMPT 120")
    place(db, plan, cmpt120, 1, "fall")

    check = check_for(db, plan, cmpt120)
    assert check.status == "met"
    assert check.unmet_groups == []


def test_and_with_both_prerequisites_earlier_is_met(db, plan):
    cmpt125, macm101, cmpt225 = (make_course(db, c) for c in ("CMPT 125", "MACM 101", "CMPT 225"))
    require(db, cmpt225, [cmpt125], [macm101])
    place(db, plan, cmpt125, 1, "fall")
    place(db, plan, macm101, 1, "spring")
    place(db, plan, cmpt225, 2, "fall")

    assert check_for(db, plan, cmpt225).status == "met"


def test_and_with_one_prerequisite_not_in_plan_is_missing(db, plan):
    cmpt125, macm101, cmpt225 = (make_course(db, c) for c in ("CMPT 125", "MACM 101", "CMPT 225"))
    require(db, cmpt225, [cmpt125], [macm101])
    place(db, plan, cmpt125, 1, "fall")
    place(db, plan, cmpt225, 2, "fall")

    check = check_for(db, plan, cmpt225)
    assert check.status == "missing"
    assert check.unmet_groups == [[macm101]]


def test_or_needs_only_one_option(db, plan):
    cmpt125, cmpt135, cmpt225 = (make_course(db, c) for c in ("CMPT 125", "CMPT 135", "CMPT 225"))
    require(db, cmpt225, [cmpt125, cmpt135])
    place(db, plan, cmpt135, 1, "fall")
    place(db, plan, cmpt225, 1, "spring")

    assert check_for(db, plan, cmpt225).status == "met"


def test_prerequisite_in_same_term_is_out_of_order(db, plan):
    cmpt125, cmpt225 = make_course(db, "CMPT 125"), make_course(db, "CMPT 225")
    require(db, cmpt225, [cmpt125])
    place(db, plan, cmpt125, 1, "fall")
    place(db, plan, cmpt225, 1, "fall")

    assert check_for(db, plan, cmpt225).status == "out_of_order"


def test_prerequisite_in_later_term_is_out_of_order(db, plan):
    cmpt125, cmpt225 = make_course(db, "CMPT 125"), make_course(db, "CMPT 225")
    require(db, cmpt225, [cmpt125])
    place(db, plan, cmpt125, 2, "fall")
    place(db, plan, cmpt225, 1, "fall")

    assert check_for(db, plan, cmpt225).status == "out_of_order"


def test_summer_comes_before_next_years_fall(db, plan):
    cmpt125, cmpt225 = make_course(db, "CMPT 125"), make_course(db, "CMPT 225")
    require(db, cmpt225, [cmpt125])
    place(db, plan, cmpt125, 1, "summer")
    place(db, plan, cmpt225, 2, "fall")

    assert check_for(db, plan, cmpt225).status == "met"


def test_spring_comes_after_fall_in_the_same_year(db, plan):
    cmpt125, cmpt225 = make_course(db, "CMPT 125"), make_course(db, "CMPT 225")
    require(db, cmpt225, [cmpt125])
    place(db, plan, cmpt125, 1, "spring")
    place(db, plan, cmpt225, 1, "fall")

    assert check_for(db, plan, cmpt225).status == "out_of_order"


def test_missing_wins_over_out_of_order(db, plan):
    cmpt125, macm101, cmpt225 = (make_course(db, c) for c in ("CMPT 125", "MACM 101", "CMPT 225"))
    require(db, cmpt225, [cmpt125], [macm101])
    place(db, plan, cmpt125, 3, "fall")  # in the plan, but too late
    place(db, plan, cmpt225, 2, "fall")  # MACM 101 isn't in the plan at all

    assert check_for(db, plan, cmpt225).status == "missing"

# ---------- Completed courses ----------

def test_completed_prerequisite_counts_even_if_not_in_plan(db, plan):
    cmpt125, cmpt225 = make_course(db, "CMPT 125"), make_course(db, "CMPT 225")
    require(db, cmpt225, [cmpt125])
    place(db, plan, cmpt225, 1, "fall")

    assert check_for(db, plan, cmpt225, completed=[cmpt125.id]).status == "met"


# ---------- A real course: STAT 380 ----------
# "STAT 330, or all of: STAT 285, MATH 208W, and MATH 251"
# The importer stores this as (330 or 285) and (330 or 208W) and (330 or 251).

@pytest.fixture
def stat380(db):
    courses = {c: make_course(db, c) for c in
               ("STAT 330", "STAT 285", "MATH 208W", "MATH 251", "STAT 380")}
    s330 = courses["STAT 330"]
    require(db, courses["STAT 380"],
            [s330, courses["STAT 285"]], [s330, courses["MATH 208W"]], [s330, courses["MATH 251"]])
    return courses


@pytest.mark.parametrize("taken, expected", [
    (["STAT 330"], "met"),
    (["STAT 285", "MATH 208W", "MATH 251"], "met"),
    (["STAT 285", "MATH 208W"], "missing"),
])
def test_stat_380_either_path(db, plan, stat380, taken, expected):
    for code in taken:
        place(db, plan, stat380[code], 1, "fall")
    place(db, plan, stat380["STAT 380"], 2, "fall")

    assert check_for(db, plan, stat380["STAT 380"]).status == expected


# ---------- Unsupported requirements ----------

def test_unsupported_flag_is_passed_through(db, plan):
    cmpt415 = make_course(db, "CMPT 415", unsupported=True)
    place(db, plan, cmpt415, 3, "fall")

    assert check_for(db, plan, cmpt415).has_unsupported_prerequisites is True
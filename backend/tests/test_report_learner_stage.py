"""The printed report of a learner whose school started the guidance.

Such a path has a class at most, never a user type, and there is no starting
point row. The report must still not tell a pupil that a programme prepared them.
"""

import pytest

from tests.test_stop_sharing_with_school import ME, SCHOOL, as_user, fake  # noqa: F401  (fixtures)

STARTED = "You already have partial preparation from your programme"
NOT_STARTED = "You have not started a university programme yet"


def _learner(db, organisation, stage, student_class, academic, starting_point=None):
    for table in ("student_starting_points", "student_subject_choices", "domains", "domain_tools",
                  "domain_certifications", "domain_subgroups", "domain_roles", "domain_foundation_skills"):
        db.tables[table] = []
    db.tables["domains"] = [{"id": "d1", "domain_key": "D001", "name": "Nursing and Midwifery"}]
    db.tables["schools"][0]["institution_type"] = organisation
    db.tables["users"][0].update(
        claim_state="unclaimed", student_class=student_class, settings={"provisionedUserType": stage},
        stream="science" if organisation == "secondary_school" else None,
    )
    db.tables["guidance_report_paths"][0]["path"].update(
        academicContext=academic, domains=[{"id": "D001", "intent": "primary"}],
    )
    if starting_point:
        db.tables["student_starting_points"].append({"id": "sp1", "user_id": ME, "user_type": starting_point})


@pytest.mark.parametrize("organisation, stage, student_class, academic, starting_point, said", [
    ("secondary_school", "ss1", "SS1", {"class": "SS1", "stream": "science"}, None, NOT_STARTED),
    ("secondary_school", "ss2", "SS2", {}, None, NOT_STARTED),
    ("secondary_school", "ss3", "Gold", {}, None, NOT_STARTED),
    # A centre stores no class for its candidates; only the account knows.
    ("tutorial_centre", "jamb", None, {}, None, NOT_STARTED),
    ("tutorial_centre", "ss3", None, {"class": ""}, None, NOT_STARTED),
    # Later on they set up their own account as an undergraduate.
    ("secondary_school", "ss3", "SS3", {"class": "SS3"}, "student", STARTED),
])
def test_school_and_student_print_the_same_true_sentence(
    fake, as_user, organisation, stage, student_class, academic, starting_point, said,  # noqa: F811
):
    _learner(fake, organisation, stage, student_class, academic, starting_point)
    for reader, address in (
        (f"admin-{SCHOOL}", f"/api/provisioning/students/{ME}/report.html"),
        (ME, "/api/student/report.html"),
    ):
        page = as_user(reader).get(address)
        assert page.status_code == 200, page.text
        assert [text for text in (STARTED, NOT_STARTED) if text in page.text] == [said]
        assert "recordedStage" not in page.text

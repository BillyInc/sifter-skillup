"""JS1-JS3 and learning-interest analytics.

Capture: a JS learner (minor) is never recorded, whatever the client sends, and
the client-sent stage is mapped through an allow-list. Scope: only a verified
write-role seat in an explicit secondary school may filter by, or see options
for, a JS stage; every other scope gets a 403 / stripped options. All lookups
fail closed.
"""
import asyncio
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from routes import learning_analytics_routes as analytics

BACKEND = Path(__file__).parents[1]
CONSENT = {"legalAcceptance": {
    "termsVersion": "2026-10-29.1", "privacyVersion": "2026-10-29.1", "analyticsConsent": True}}


class _Query:
    def __init__(self, svc, name):
        self.svc, self.name, self.filters, self.upserted = svc, name, [], None

    def select(self, *_a, **_k):
        return self

    def eq(self, key, value):
        self.filters.append(("eq", key, value))
        return self

    def in_(self, key, values):
        self.filters.append(("in", key, list(values)))
        return self

    def order(self, *_a, **_k):
        return self

    def limit(self, *_a, **_k):
        return self

    def upsert(self, row, **kwargs):
        self.svc.upserts.append((row, kwargs))
        self.upserted = row
        return self

    def execute(self):
        if self.svc.fail_tables and self.name in self.svc.fail_tables:
            raise RuntimeError("lookup down")
        if self.upserted is not None:
            return SimpleNamespace(data=[])
        out = []
        for row in self.svc.tables.get(self.name, []):
            ok = True
            for op, key, value in self.filters:
                have = row.get(key)
                if (op == "eq" and have != value) or (op == "in" and have not in value):
                    ok = False
            if ok:
                out.append(dict(row))
        return SimpleNamespace(data=out)


class _Svc:
    def __init__(self, tables=None, fail_tables=()):
        self.tables, self.fail_tables, self.upserts, self.rpcs = tables or {}, set(fail_tables), [], []

    def schema(self, _name):
        return self

    def table(self, name):
        return _Query(self, name)


@pytest.fixture
def svc(monkeypatch):
    def install(**kwargs):
        service = _Svc(**kwargs)
        monkeypatch.setattr(analytics.db, "get_service_client", lambda: service)
        return service
    return install


def _capture(user, **event):
    base = dict(action="selection_added", entity_type="tool", entity_id="python", entity_label="Python")
    base.update(event)
    return asyncio.run(analytics.capture_learning_interest(analytics.LearningInterestEvent(**base), user))


def _learner(user_id="learner-1", **extra):
    return {"id": user_id, "settings": dict(CONSENT), **extra}


# --- A: capture ----------------------------------------------------------------

@pytest.mark.parametrize("js", ["js1", "js2", "js3"])
def test_a_js_learner_by_starting_point_is_never_recorded(svc, js):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": js}]})
    result = _capture(_learner(), learner_stage="ss2")
    assert result.data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


@pytest.mark.parametrize("extra", [
    {"student_class": "JSS 1A"},
    {"student_class": "Basic 8"},
    {"provisioned_user_type": "js2"},
])
def test_a_js_learner_recorded_only_on_the_users_row_is_never_recorded(svc, extra):
    service = svc()
    result = _capture(_learner(**extra))
    assert result.data["tracked"] is False
    assert service.upserts == []


def test_a_js_learner_with_provisioned_type_in_settings_is_never_recorded(svc):
    service = svc()
    user = _learner()
    user["settings"]["provisionedUserType"] = "js3"
    assert _capture(user).data["tracked"] is False
    assert service.upserts == []


def test_a_starting_point_lookup_failure_fails_closed_with_its_own_reason(svc, caplog):
    service = svc(fail_tables={"student_starting_points"})
    with caplog.at_level("ERROR", logger=analytics.__name__):
        result = _capture(_learner(), learner_stage="ss1")
    assert result.data == {"tracked": False, "reason": "stage_lookup_unavailable"}
    assert service.upserts == []
    assert any(r.levelname == "ERROR" for r in caplog.records)


def test_a_confirmed_js_learner_keeps_the_js_reason_when_the_lookup_works(svc):
    svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": "js2"}]})
    assert _capture(_learner()).data == {"tracked": False, "reason": "js_minor_not_tracked"}


def test_a_js_users_row_is_decided_without_the_starting_point_read(svc):
    svc(fail_tables={"student_starting_points"})
    out = _capture(_learner(student_class="JSS 1A"))
    assert out.data == {"tracked": False, "reason": "js_minor_not_tracked"}


def test_a_unexpected_error_in_the_stage_helpers_fails_closed(svc, monkeypatch):
    service = svc()

    def boom(*_a, **_k):
        raise RuntimeError("helper down")

    monkeypatch.setattr(analytics.provisioning_routes, "_user_holds_js_stage", boom)
    out = _capture(_learner(), learner_stage="ss1")
    assert out.data == {"tracked": False, "reason": "stage_lookup_unavailable"}
    assert service.upserts == []


def test_a_user_without_an_id_fails_closed(svc):
    service = svc()
    out = _capture({"id": "", "settings": dict(CONSENT)})
    assert out.data == {"tracked": False, "reason": "stage_lookup_unavailable"}
    assert service.upserts == []


@pytest.mark.parametrize("label", ["js1", "JS2", "JSS 1A", "J.S.S. 3", "Basic 7", "Junior Secondary 2", "JS 1-3"])
def test_a_client_labelling_an_event_js_is_dropped_even_for_a_non_js_account(svc, label):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": "senior_secondary"}]})
    assert _capture(_learner(), learner_stage=label).data["tracked"] is False
    assert service.upserts == []


@pytest.mark.parametrize("label", ["js", "JS", "Js ", "JSS", "Junior Secondary", "junior secondary school"])
def test_a_bare_js_family_label_is_a_js_claim_and_the_event_is_dropped(svc, label):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": "student"}]})
    out = _capture(_learner(), learner_stage=label)
    assert out.data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


@pytest.mark.parametrize("sent, stored", [
    ("SS2", "ss2"), ("ss 1", "ss1"), ("SSS 3", "ss3"), ("SS3A", "ss3"),
    ("undergraduate", "undergraduate"), ("Graduate", "graduate"), ("professional", "professional"),
    ("jamb", "jamb"), ("Skilled Worker", "skilled_worker"), ("senior_secondary", "senior_secondary"),
    ("ss3_secondary", "ss3_secondary"), ("student", "student"),
])
def test_a_known_stages_are_normalised_through_the_allow_list(svc, sent, stored):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": "student"}]})
    assert _capture(_learner(), learner_stage=sent).data == {"tracked": True}
    assert service.upserts[0][0]["learner_stage"] == stored


@pytest.mark.parametrize("sent", [None, "", "   ", "Gold", "SS", "primary 6", "Ada Obi", "x" * 40, "<script>", "admin"])
def test_a_unknown_or_free_text_stage_is_stored_as_none_not_passed_through(svc, sent):
    service = svc()
    assert _capture(_learner(), learner_stage=sent).data == {"tracked": True}
    assert service.upserts[0][0]["learner_stage"] is None


def test_a_route_hash_uses_the_normalised_stage_not_the_raw_string(svc):
    service = svc()
    _capture(_learner(), learner_stage="SS2", programme_id="sociology")
    _capture(_learner(), learner_stage="ss2", programme_id="sociology")
    first, second = (u[0] for u in service.upserts)
    assert first["route_key"] == second["route_key"]
    assert first["selection_scope_key"] == second["selection_scope_key"]


def test_a_non_js_learner_is_still_recorded_with_the_existing_row_shape(svc):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": "graduate"}]})
    assert _capture(_learner(), learner_stage="graduate", programme_id="sociology").data == {"tracked": True}
    row, kwargs = service.upserts[0]
    assert row["user_id"] == "learner-1" and row["entity_type"] == "tool"
    assert row["programme_id"] == "sociology" and row["learner_stage"] == "graduate"
    assert kwargs == {"on_conflict": "event_id", "ignore_duplicates": True}
    assert set(row) >= {"event_id", "event_type", "entity_id", "entity_label", "route_key",
                        "selection_scope_key", "route_label", "method_ids", "design_ids"}


def test_a_opt_out_and_unsupported_type_are_decided_before_any_stage_lookup(svc):
    service = svc(fail_tables={"student_starting_points"})
    out = _capture({"id": "learner-1", "settings": {"legalAcceptance": {"analyticsConsent": False}}})
    assert out.data == {"tracked": False, "reason": "analytics_opt_out"}
    with pytest.raises(HTTPException) as exc:
        _capture(_learner(), entity_type="page_view")
    assert exc.value.status_code == 422
    assert service.upserts == []


@pytest.mark.parametrize("account_type", ["educator", "institution_admin"])
@pytest.mark.parametrize("action", ["selection_added", "selection_removed", "selection_copied"])
def test_a_choice_made_by_staff_is_not_recorded_as_a_learners_interest(svc, account_type, action):
    service = svc()
    result = _capture(_learner(account_type=account_type), learner_stage="ss2", action=action)
    assert result.data == {"tracked": False, "reason": "staff_account"}
    assert service.upserts == []


@pytest.mark.parametrize("account_type", ["student", "pending", None])
def test_a_learners_own_choice_is_recorded(svc, account_type):
    service = svc()
    assert _capture(_learner(account_type=account_type), learner_stage="ss2").data == {"tracked": True}
    assert len(service.upserts) == 1


# --- B: school scope -------------------------------------------------------------

def _scope_tables(role="owner", org="secondary_school", seat="active", verified=True, school="school-1"):
    return {
        "institution_members": [{"user_id": "admin-1", "school_id": school, "role": role,
                                 "seat_status": seat, "verified": verified}],
        "schools": [{"id": school, "name": "S", "institution_type": org}],
    }


@pytest.mark.parametrize("role", ["owner", "institution_admin", "admin"])
def test_b_write_role_in_a_secondary_school_may_see_js(svc, role):
    svc(tables=_scope_tables(role=role))
    assert analytics._scope_allows_js("admin-1", "school-1") is True


@pytest.mark.parametrize("org", ["tutorial_centre", "university", "jamb_cafe", "polytechnic", "", None, "institution"])
def test_b_every_other_or_unknown_organisation_type_is_refused(svc, org):
    svc(tables=_scope_tables(org=org))
    assert analytics._scope_allows_js("admin-1", "school-1") is False


@pytest.mark.parametrize("role", ["counsellor", "dean", "hod"])
def test_b_advisory_seats_in_a_secondary_school_are_refused(svc, role):
    svc(tables=_scope_tables(role=role))
    assert analytics._scope_allows_js("admin-1", "school-1") is False


@pytest.mark.parametrize("kwargs", [{"seat": "invited"}, {"seat": "suspended"}, {"verified": False}])
def test_b_inactive_or_unverified_seats_are_refused(svc, kwargs):
    svc(tables=_scope_tables(**kwargs))
    assert analytics._scope_allows_js("admin-1", "school-1") is False


def test_b_a_school_the_user_has_no_seat_in_is_refused(svc):
    svc(tables=_scope_tables(school="school-1"))
    assert analytics._scope_allows_js("admin-1", "school-2") is False


@pytest.mark.parametrize("table", ["institution_members", "schools"])
def test_b_lookup_failure_fails_closed(svc, table):
    svc(tables=_scope_tables(), fail_tables={table})
    assert analytics._scope_allows_js("admin-1", "school-1") is False


def _school_call(monkeypatch, org, learner_stage, role="owner"):
    tables = _scope_tables(role=role, org=org)
    monkeypatch.setattr(analytics.db, "get_service_client", lambda: _Svc(tables=tables))
    calls = []

    async def fake_aggregate(**kwargs):
        calls.append(kwargs)
        return {"scope": "school"}

    monkeypatch.setattr(analytics, "_aggregate", fake_aggregate)
    monkeypatch.setattr(analytics, "_learner_denominators", lambda *_a: {})
    result = asyncio.run(analytics.school_learning_interest(
        days=30, learner_stage=learner_stage, current_user={"id": "admin-1"}))
    return result, calls


@pytest.mark.parametrize("org", ["university", "tutorial_centre", "jamb_cafe", "bogus", None])
@pytest.mark.parametrize("stage", ["js1", "JS2", "JSS 3", "Basic 7"])
def test_b_js_stage_filter_is_rejected_for_a_non_secondary_scope(monkeypatch, org, stage):
    calls = []

    async def fake_aggregate(**kwargs):
        calls.append(kwargs)
        return {}

    monkeypatch.setattr(analytics.db, "get_service_client", lambda: _Svc(tables=_scope_tables(org=org)))
    monkeypatch.setattr(analytics, "_aggregate", fake_aggregate)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(analytics.school_learning_interest(days=30, learner_stage=stage, current_user={"id": "admin-1"}))
    assert exc.value.status_code == 403
    assert "secondary school" in exc.value.detail
    assert calls == []


def test_b_js_stage_filter_is_rejected_for_an_advisory_seat_even_in_a_secondary_school(monkeypatch):
    monkeypatch.setattr(analytics.db, "get_service_client",
                        lambda: _Svc(tables=_scope_tables(role="counsellor")))
    with pytest.raises(HTTPException) as exc:
        asyncio.run(analytics.school_learning_interest(days=30, learner_stage="js1", current_user={"id": "admin-1"}))
    assert exc.value.status_code == 403


def test_b_secondary_school_write_seat_keeps_the_js_stage_filter(monkeypatch):
    result, calls = _school_call(monkeypatch, "secondary_school", "js1")
    assert result.data == {"scope": "school"}
    assert calls[0]["learner_stage"] == "js1" and calls[0]["school_id"] == "school-1"


@pytest.mark.parametrize("org", ["university", "tutorial_centre", "secondary_school"])
@pytest.mark.parametrize("stage", [None, "ss2", "undergraduate", "graduate"])
def test_b_non_js_stage_filters_are_unaffected_for_every_scope(monkeypatch, org, stage):
    result, calls = _school_call(monkeypatch, org, stage)
    assert result.data == {"scope": "school"}
    assert calls[0]["learner_stage"] == stage


def test_b_the_rpc_is_never_called_with_the_unapplied_exclude_parameter(monkeypatch):
    service = _Svc(tables=_scope_tables(org="university"))
    rpcs = []
    service.rpc = lambda name, params: (rpcs.append((name, params)) or SimpleNamespace(
        execute=lambda: SimpleNamespace(data={"scope": "school"})))
    monkeypatch.setattr(analytics.db, "get_service_client", lambda: service)
    monkeypatch.setattr(analytics, "_learner_denominators", lambda *_a: {})
    asyncio.run(analytics.school_learning_interest(days=30, current_user={"id": "admin-1"}))
    assert rpcs and all("p_exclude_js" not in params for _name, params in rpcs)


OPTIONS = {"options": [
    {"filter_type": "learner_stage", "filter_id": "js1", "filter_label": "js1", "learners": 4},
    {"filter_type": "learner_stage", "filter_id": "JSS 2A", "filter_label": "JSS 2A", "learners": 2},
    {"filter_type": "learner_stage", "filter_id": "ss2", "filter_label": "ss2", "learners": 9},
    {"filter_type": "learner_stage", "filter_id": "graduate", "filter_label": "graduate", "learners": 1},
    {"filter_type": "tool", "filter_id": "js", "filter_label": "JS framework", "learners": 3},
    {"filter_type": "state", "filter_id": "LA", "filter_label": "LA", "learners": 5},
    {"filter_type": "programme", "filter_id": "JS1", "filter_label": "JS1", "learners": 1},
]}


def _options_call(monkeypatch, org, role="owner", staff=False, payload=OPTIONS, **kwargs):
    tables = _scope_tables(role=role, org=org)
    service = _Svc(tables=tables)
    rpcs = []

    def rpc(name, params):
        rpcs.append((name, params))
        return SimpleNamespace(execute=lambda: SimpleNamespace(data={"options": list(payload["options"])}))

    service.rpc = rpc
    monkeypatch.setattr(analytics.db, "get_service_client", lambda: service)

    async def allow(user):
        return user

    monkeypatch.setattr(analytics.Auth, "require_admin", staticmethod(allow))
    result = asyncio.run(analytics.learning_interest_filter_options(
        q="js", days=30, current_user={"id": "admin-1", "is_internal_staff": staff}, **kwargs))
    return result, rpcs


def _types_and_ids(result):
    return [(o["filter_type"], o["filter_id"]) for o in result.data["options"]]


@pytest.mark.parametrize("org", ["university", "tutorial_centre", "jamb_cafe", None])
def test_b_js_stage_options_are_stripped_for_a_non_secondary_scope(monkeypatch, org):
    result, rpcs = _options_call(monkeypatch, org, filter_type="learner_stage")
    assert _types_and_ids(result) == [
        ("learner_stage", "ss2"), ("learner_stage", "graduate"), ("tool", "js"), ("state", "LA"), ("programme", "JS1")]
    assert set(result.data) == {"options"}
    assert all(set(o) == {"filter_type", "filter_id", "filter_label", "learners"} for o in result.data["options"])
    assert rpcs[0][1]["p_school_id"] == "school-1" and "p_exclude_js" not in rpcs[0][1]


def test_b_js_stage_options_are_stripped_for_an_advisory_secondary_seat(monkeypatch):
    result, _ = _options_call(monkeypatch, "secondary_school", role="counsellor")
    assert ("learner_stage", "js1") not in _types_and_ids(result)


def test_b_secondary_school_write_seat_still_sees_js_stage_options(monkeypatch):
    result, _ = _options_call(monkeypatch, "secondary_school")
    assert result.data == OPTIONS


def test_b_platform_staff_still_see_every_option(monkeypatch):
    result, rpcs = _options_call(monkeypatch, "university", staff=True)
    assert result.data == OPTIONS
    assert rpcs[0][1]["p_school_id"] is None


def test_b_options_without_js_need_no_scope_lookup_and_keep_their_payload(monkeypatch):
    payload = {"options": [OPTIONS["options"][2], OPTIONS["options"][4]]}
    monkeypatch.setattr(analytics, "_scope_allows_js",
                        lambda *_a: (_ for _ in ()).throw(AssertionError("no JS option, no lookup")))
    result, _ = _options_call(monkeypatch, "university", payload=payload)
    assert result.data == payload


@pytest.mark.parametrize("bad", [None, {"options": None}, {"other": 1}, [1, 2]])
def test_b_strip_leaves_unexpected_payload_shapes_alone(bad):
    assert analytics._strip_js_stage_options(bad, "u", "s") == bad


# --- C: proposed migration + manifest -----------------------------------------------

MIGRATION = "migration_learning_interest_exclude_js_2026-12-18.sql"


def test_c_migration_is_marked_proposed_and_adds_the_parameter_to_both_rpcs():
    sql = (BACKEND / MIGRATION).read_text(encoding="utf-8")
    assert sql.startswith("-- PROPOSED, NOT APPLIED.")
    assert sql.count("\n    p_exclude_js BOOLEAN DEFAULT FALSE\n) RETURNS JSONB") == 2
    assert "CREATE OR REPLACE FUNCTION skillup_dev.get_learning_interest_analytics(" in sql
    assert "CREATE OR REPLACE FUNCTION skillup_dev.get_learning_interest_filter_options(" in sql
    # the old signatures are dropped first so PostgREST never sees ambiguous overloads
    assert sql.index("DROP FUNCTION IF EXISTS skillup_dev.get_learning_interest_analytics(") < sql.index("CREATE OR REPLACE FUNCTION")
    assert "DROP FUNCTION IF EXISTS skillup_dev.get_learning_interest_filter_options(" in sql
    assert sql.count("student_starting_points sp") == 4  # events + current, in both functions
    assert sql.count("sp.user_type IN ('js1', 'js2', 'js3')") == 4
    assert sql.count("NOT p_exclude_js OR") == 4
    assert "(TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, TEXT, BOOLEAN) TO service_role" in sql
    assert "FROM PUBLIC, anon, authenticated" in sql
    assert sql.count("BEGIN;") == 1 and sql.rstrip().endswith("COMMIT;")


def test_c_migration_keeps_the_2026_10_28_behaviour_for_everything_else():
    current = (BACKEND / "migration_learning_interest_current_selections_2026-10-28.sql").read_text(encoding="utf-8")
    new = (BACKEND / MIGRATION).read_text(encoding="utf-8")
    for fragment in (
        "'top_current_routes', COALESCE(",
        "u.settings #>> '{legalAcceptance,termsVersion}' = '2026-10-29.1'",
        "lower(filter_label) LIKE '%' || lower(trim(p_query)) || '%'",
        "ORDER BY learners DESC, filter_label, filter_type LIMIT 100",
    ):
        assert fragment in current and fragment in new
    assert "p_min_cell" not in new


def test_c_migration_is_registered_after_its_prerequisites():
    text = (BACKEND / "migrate" / "manifest.toml").read_text(encoding="utf-8")
    entry = text.split(f'id = "{MIGRATION[:-4]}"', 1)[1].split("[[entry]]", 1)[0]
    assert f'path = "{MIGRATION}"' in entry
    assert '"migration_learning_interest_current_selections_2026-10-28"' in entry
    assert '"migration_js_user_types_2026-12-17"' in entry
    assert "PROPOSED, NOT APPLIED" in entry and "allow_destructive_reason" in entry
    assert text.index('id = "migration_js_user_types_2026-12-17"') < text.index(f'id = "{MIGRATION[:-4]}"')


# --- follow-up: bare/loose JS labels on server-side fields ---------------------

@pytest.mark.parametrize("extra", [
    {"student_class": "JS"}, {"student_class": "Junior Secondary"},
    {"provisioned_user_type": "js"}, {"provisioned_user_type": "jss"},
])
def test_a_bare_js_label_on_the_users_row_is_js(svc, extra):
    service = svc()
    assert _capture(_learner(**extra)).data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


def test_a_bare_js_label_in_settings_is_js(svc):
    service = svc()
    user = _learner()
    user["settings"]["provisionedUserType"] = "JSS"
    assert _capture(user).data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


@pytest.mark.parametrize("label", ["js", "JSS", "Junior Secondary"])
def test_a_bare_js_starting_point_user_type_is_js(svc, label):
    service = svc(tables={"student_starting_points": [{"user_id": "learner-1", "user_type": label}]})
    assert _capture(_learner()).data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


@pytest.mark.parametrize("label", ["junior sec", "Jnr Sec", "junior high", "JSS one", "js two", "Junior High School"])
def test_a_loose_js_client_label_is_a_js_claim(svc, label):
    service = svc()
    assert _capture(_learner(), learner_stage=label).data == {"tracked": False, "reason": "js_minor_not_tracked"}
    assert service.upserts == []


@pytest.mark.parametrize("label", ["jamb", "jsss", "junior", "Year 7", "senior secondary"])
def test_look_alike_client_labels_are_not_js_claims(svc, label):
    svc()
    assert _capture(_learner(), learner_stage=label).data == {"tracked": True}


def test_a_none_user_is_unavailable_not_an_exception(svc):
    svc()
    assert analytics._learner_stage_status(None) == "unavailable"

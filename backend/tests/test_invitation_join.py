"""An invited colleague joins with their email invitation instead of an access code.

Only the account that proved, with an emailed code, that the invited address is
its own may join, and only while the invitation is open. The organisation and the role come from the stored
invitation. Every other way in is pinned here as refused.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from uuid import uuid4

import jwt
import pytest

import auth_rate_limit
import main
import routes.institutions_routes as ir
import routes.provisioning_routes as pr
from auth import Auth
from tests.test_institution_review_fixes import _FakeSvc, _future, _member, _members, _school

LIST = "/api/institutions/me/invitations"
CODE = "123456"
CONFIRMED = "2026-01-01T00:00:00+00:00"
INVITED = "ngozi@school.test"


@pytest.fixture
def world(client, mock_db, monkeypatch):
    svc = _FakeSvc()
    monkeypatch.setattr(ir, "_svc", lambda: svc)
    monkeypatch.setattr(pr, "_svc", lambda: svc)
    mock_db.get_service_client.return_value = svc
    monkeypatch.setattr("routes.student_pipeline_routes.clear_professional_stack", lambda _uid: None)
    _school(svc)
    _member(svc, "owner")
    row = {"id": "u1", "email": INVITED, "account_type": "pending", "auth_provider": "email",
           "token_version": 0}
    svc.store["users"] = [row]
    who = {"id": "u1"}
    codes = {}

    mails = []

    async def issue(email, _purpose):
        codes[email] = CODE
        mails.append(email)
        return CODE

    async def check(email, code):
        if not code or codes.get(email) != code:
            raise main.HTTPException(status_code=400, detail="Invalid verification code.")

    monkeypatch.setattr(main, "_issue_email_code", issue)
    monkeypatch.setattr(main, "_require_valid_email_code", check)
    auth_rate_limit.reset_all()

    async def current():
        return dict(next(u for u in svc.store["users"] if u["id"] == who["id"]))

    main.app.dependency_overrides[Auth.get_current_user] = current

    class World:
        user, store, service, sent, sends = row, svc.store, svc, codes, mails

        def use_real_sessions(self):
            """From here on a request is whoever its bearer token says it is."""
            main.app.dependency_overrides.pop(Auth.get_current_user, None)

        def as_token(self, token, method, url, body=None, **headers):
            return client.request(method, url, json=body, headers={"Authorization": f"Bearer {token}", **headers})

        def invite(self, **over):
            invitation = {
                "id": str(uuid4()), "school_id": "school-b", "invited_email": INVITED, "role": "counsellor",
                "status": "pending", "invited_by": "owner", "expires_at": _future(), **over}
            svc.store.setdefault("institution_member_invites", []).append(invitation)
            return invitation

        def open(self):
            """Read the mailbox of the account's own address, as only its owner can."""
            client.post(f"{LIST}/code")
            return client.post(f"{LIST}/open", json={"code": CODE})

        def proof(self):
            return self.open().json()["data"]["emailProof"]

        def accept(self, invitation, proof=None, **body):
            wanted = invitation if isinstance(invitation, str) else invitation["id"]
            return client.post(f"{LIST}/{wanted}/accept", json={"emailProof": proof or self.proof(), **body})

        def accept_unproved(self, invitation, **body):
            return client.post(f"{LIST}/{invitation['id']}/accept", json=body)

        def sign_in(self, uid):
            who["id"] = uid

        def post(self, url, body=None):
            return client.post(url, json=body or {})

    yield World()
    auth_rate_limit.reset_all()
    main.app.dependency_overrides.pop(Auth.get_current_user, None)


def _without_token(data):
    return {key: value for key, value in data.items() if key != "token"}


def _shown(world):
    answer = world.open()
    assert answer.status_code == 200, answer.text
    return answer.json()["data"]["invitations"]


# ── the way in ───────────────────────────────────────────────

def test_the_invited_person_sees_the_invitation_and_joins_without_a_code(world):
    invitation = world.invite()
    assert "admin_access_granted_at" not in world.user
    assert _shown(world) == [{
        "id": invitation["id"], "organizationName": "School B", "organizationType": "secondary_school",
        "role": "counsellor", "expiresAt": invitation["expires_at"]}]
    answer = world.accept(invitation)
    assert answer.status_code == 200, answer.text
    data = answer.json()["data"]
    assert (data["id"], data["role"], data["accountType"]) == ("school-b", "counsellor", "educator")
    [seat] = _members(world.service, "u1")
    assert (seat["school_id"], seat["role"], seat["seat_status"]) == ("school-b", "counsellor", "active")
    assert world.user["account_type"] == "educator" and world.user["onboarding_completed"] is True
    assert (invitation["status"], invitation["accepted_by"]) == ("accepted", "u1")
    assert _shown(world) == []


@pytest.mark.parametrize("own, invited", [
    ("Ngozi@School.Test", INVITED), (INVITED, "NGOZI@SCHOOL.TEST"), (f"  {INVITED} ", INVITED),
    ("ngozi+work@school.test", "ngozi+work@school.test"), ("ngo_zi@school.test", "ngo_zi@school.test")])
def test_letter_case_and_outer_spaces_are_the_same_address(world, own, invited):
    world.user["email"] = own
    invitation = world.invite(invited_email=invited)
    assert len(_shown(world)) == 1
    assert world.accept(invitation).status_code == 200


# ── without a matching confirmed email ───────────────────────

@pytest.mark.parametrize("own", [
    "ngozi+work@school.test", "ngozi@school.test.evil.test", "n.gozi@school.test", "ngozi @school.test",
    "other@school.test", "ngoz%@school.test", "ngoz_@school.test"])
def test_another_confirmed_address_gets_nothing_and_learns_nothing(world, own):
    world.user["email"] = own
    invitation = world.invite()
    assert _shown(world) == []
    refused, unknown = world.accept(invitation), world.accept(str(uuid4()))
    assert refused.status_code == unknown.status_code == 404
    assert refused.json() == unknown.json()
    assert _members(world.service, "u1") == []
    assert invitation["status"] == "pending"


def test_before_the_code_is_entered_the_answers_are_the_same_invited_or_not(world):
    def ask(invitation):
        return [(a.status_code, a.json()) for a in (
            world.post(f"{LIST}/code"), world.post(f"{LIST}/open", {"code": "000001"}), world.accept_unproved(invitation))]

    without = ask({"id": str(uuid4())})
    invitation = world.invite()
    assert ask(invitation) == without
    assert [status for status, _ in without] == [200, 400, 403]
    assert "Confirm your email" in without[2][1]["detail"]
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"


@pytest.mark.parametrize("account", [
    {"email": None, "auth_provider": "guest"}, {"email": "", "auth_provider": "base", "wallet_address": "0xabc"}])
def test_a_guest_or_wallet_account_without_an_address_gets_nothing(world, account):
    proof = world.proof()
    world.user.update(account)
    invitation = world.invite(invited_email="")
    assert world.post(f"{LIST}/code", {"email": INVITED}).status_code == 400
    assert world.post(f"{LIST}/open", {"code": CODE, "email": INVITED}).status_code == 400
    assert world.accept(invitation, proof).status_code == 403


def test_the_code_goes_to_the_accounts_own_address_only(world):
    world.user["email"] = "other@home.test"
    world.invite()
    answer = world.post(f"{LIST}/code", {"email": INVITED})
    assert "devCode" not in answer.json()["data"]
    assert set(world.sent) == {"other@home.test"}


def test_someone_who_only_typed_the_invited_address_cannot_guess_the_code(world):
    world.invite()
    world.post(f"{LIST}/code")
    answers = [world.post(f"{LIST}/open", {"code": f"{n:06d}"}).status_code for n in range(10)]
    assert answers == [400] * 8 + [429] * 2


@pytest.mark.parametrize("later", ["other@school.test", "ngozi+work@school.test", None])
def test_a_proof_ends_when_the_address_changes(world, later):
    proof, invitation = world.proof(), world.invite(invited_email=later or INVITED)
    world.user["email"] = later
    assert world.accept(invitation, proof).status_code == 403
    assert _members(world.service, "u1") == []


def test_another_accounts_proof_is_worth_nothing(world):
    proof, invitation = world.proof(), world.invite()
    world.store["users"].append({"id": "u2", "email": INVITED, "account_type": "pending", "token_version": 0})
    world.sign_in("u2")
    assert world.accept(invitation, proof).status_code == 403


@pytest.mark.parametrize("change, key", [
    ({"exp": 1}, None), ({"use": "session"}, None), ({}, "x" * 40), ({"uid": "u2"}, None), ({"email": "a@b.test"}, None)])
def test_a_forged_or_expired_proof_is_refused(world, change, key):
    note = {"use": "invitation-email", "uid": "u1", "email": INVITED, "exp": 4_000_000_000, **change}
    forged = jwt.encode(note, key or ir.settings.JWT_SECRET, algorithm="HS256")
    assert world.accept(world.invite(), forged).status_code == 403


def test_a_session_is_not_a_proof_and_a_proof_is_not_a_session(world):
    assert world.accept(world.invite(), Auth.create_jwt("u1")).status_code == 403
    with pytest.raises(jwt.PyJWTError):
        Auth.decode_jwt(world.proof())


def test_a_tampered_body_changes_nothing(world):
    _school(world.service, "school-z", "School Z", "9 Other Road, Lagos")
    invitation = world.invite(role="data_viewer")
    tampered = {"email": "owner@example.com", "role": "owner", "organizationId": "school-z", "school_id": "school-z",
                "account_type": "institution_admin", "email_verified_at": CONFIRMED}
    assert world.accept_unproved(invitation, **tampered).status_code == 403
    assert world.accept(invitation, **tampered).json()["data"]["role"] == "data_viewer"
    [seat] = _members(world.service, "u1")
    assert (seat["school_id"], seat["role"]) == ("school-b", "data_viewer")


# ── the invitation must be open ──────────────────────────────

@pytest.mark.parametrize("over", [
    {"status": "revoked"}, {"status": "expired"}, {"status": "accepted", "accepted_by": "someone-else"},
    {"expires_at": "2026-01-01T00:00:00+00:00"}, {"expires_at": "not a date"}])
def test_a_closed_invitation_is_not_shown_and_not_accepted(world, over):
    invitation = world.invite(**over)
    assert _shown(world) == []
    assert world.accept(invitation).status_code == 409
    assert _members(world.service, "u1") == []


@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_a_refused_organisation_takes_nobody_in(world, status):
    world.store["schools"][0]["verification_status"] = status
    invitation = world.invite()
    assert _shown(world) == []
    assert world.accept(invitation).status_code == 409
    assert _members(world.service, "u1") == []


@pytest.mark.parametrize("over", [{"role": "superuser"}, {"role": None}, {"role": "owner", "invited_by": "admin"}])
def test_a_role_the_inviter_could_not_give_is_refused(world, over):
    _member(world.service, "admin", role="institution_admin")
    invitation = world.invite(**over)
    assert _shown(world) == []
    assert world.accept(invitation).status_code == 403
    assert _members(world.service, "u1") == []


def test_an_inviter_who_lost_their_seat_no_longer_vouches(world):
    invitation = world.invite()
    world.store["institution_members"][0]["seat_status"] = "revoked"
    assert _shown(world) == []
    assert world.accept(invitation).status_code == 403


# ── one seat ─────────────────────────────────────────────────

def test_accepting_twice_gives_the_same_single_seat(world):
    invitation = world.invite()
    first, second = world.accept(invitation), world.accept(invitation)
    assert first.status_code == second.status_code == 200
    assert _without_token(first.json()["data"]) == _without_token(second.json()["data"])
    assert len(_members(world.service, "u1")) == 1


def test_two_tabs_at_once_give_one_seat(world, monkeypatch):
    invitation, proof = world.invite(), world.proof()
    real, raced = ir._consume_invite, []

    def consume(user, invite):
        if not raced:  # the other tab finishes between our read and our write
            raced.append(True)
            with ThreadPoolExecutor(1) as tab:
                raced.append(tab.submit(asyncio.run, ir.accept_invitation(
                    invitation["id"], ir.InvitationAcceptance(email_proof=proof), dict(world.user))).result())
        return real(user, invite)

    monkeypatch.setattr(ir, "_consume_invite", consume)
    answer = world.accept(invitation)
    assert answer.status_code == 200, answer.text
    assert _without_token(raced[1].data) == _without_token(answer.json()["data"])
    assert {Auth.decode_jwt(t)["tv"] for t in (raced[1].data["token"], answer.json()["data"]["token"])} == {1}
    assert len(_members(world.service, "u1")) == 1


def test_a_removed_member_cannot_use_the_old_invitation_again(world):
    invitation = world.invite()
    world.accept(invitation)
    next(m for m in world.store["institution_members"] if m["user_id"] == "u1")["seat_status"] = "revoked"
    assert world.accept(invitation).status_code == 409


def test_a_removed_member_who_is_invited_again_can_join_again(world, monkeypatch):
    """The table is UNIQUE (school_id, invited_email, status)."""
    old = world.invite()
    other_school, other_person = world.invite(school_id="school-z"), world.invite(invited_email="ada@school.test")
    for used in (other_school, other_person):
        used["status"] = "accepted"
    withdrawn = world.invite(status="revoked")
    world.accept(old)
    seat = next(m for m in world.store["institution_members"] if m["user_id"] == "u1")
    seat["seat_status"] = "revoked"
    again = world.invite(role="data_viewer")
    table = world.service.table

    def unique(name):
        query = table(name)
        if name == "institution_member_invites":
            real = partial(type(query).execute, query)

            def execute():
                rows = world.store[name]
                if query._mode == "delete":
                    world.store[name] = [r for r in rows if not query._matches(r)]
                    return query  # nothing reads the answer
                if query._mode == "update" and query._payload.get("status") == "accepted":
                    for r in filter(query._matches, rows):
                        if any(o is not r and o["status"] == "accepted" and o["school_id"] == r["school_id"]
                               and o["invited_email"] == r["invited_email"] for o in rows):
                            raise RuntimeError("23505 duplicate key value violates unique constraint")
                return real()

            def delete():
                query._mode = "delete"
                return query

            query.execute, query.delete = execute, delete
        return query

    monkeypatch.setattr(world.service, "table", unique)
    answer = world.accept(again)
    assert answer.status_code == 200, answer.text
    assert (seat["seat_status"], seat["role"]) == ("active", "data_viewer")
    assert world.store["institution_member_invites"] == [other_school, other_person, withdrawn, again]


def test_an_invitation_somebody_else_used_is_closed_even_to_a_colleague(world):
    _member(world.service, "u1", role="counsellor")
    assert world.accept(world.invite(status="accepted", accepted_by="someone-else")).status_code == 409


def test_an_invitation_never_lowers_a_role(world):
    _member(world.service, "u1", role="owner")
    assert world.accept(world.invite()).json()["data"]["role"] == "owner"


def test_a_failed_seat_leaves_the_invitation_open(world):
    invitation = world.invite()
    world.service.fail = lambda table, mode, _f: (
        RuntimeError("down") if (table, mode) == ("institution_members", "insert") else None)
    assert world.accept(invitation).status_code >= 500
    assert invitation["status"] == "pending" and world.user["account_type"] == "pending"
    world.service.fail = lambda *_a: None
    assert world.accept(invitation).status_code == 200


def test_unread_invitations_are_an_error_not_an_empty_list(world):
    world.service.fail = lambda table, _m, _f: RuntimeError("timeout") if table == "institution_member_invites" else None
    assert world.open().status_code == 503


def test_inviting_again_renews_the_one_pending_invitation(world):
    old = world.invite(expires_at="2026-01-01T00:00:00+00:00")
    answer = _invite_as(world, "owner", email=f" {INVITED.upper()} ")
    assert answer.status_code == 200, answer.text
    assert world.store["institution_member_invites"] == [old] and old["role"] == "data_viewer"
    world.sign_in("u1")
    assert world.accept(old).json()["data"]["role"] == "data_viewer"


def _invite_as(world, who, role="data_viewer", email=INVITED):
    if not any(u["id"] == who for u in world.store["users"]):
        world.store["users"].append({"id": who, "account_type": "institution_admin", "token_version": 0})
    world.sign_in(who)
    return world.post("/api/institutions/me/invites", {"invitedEmail": email, "role": role})


@pytest.mark.parametrize("over", [
    {"school_id": "school-z"}, {"status": "accepted"}, {"status": "revoked"}, {"status": "expired"},
    {"invited_email": "ada@school.test"}])
def test_inviting_again_changes_no_other_invitation(world, over):
    """Another organisation's, a closed one's and another person's stay as they are."""
    other = world.invite(**over)
    before = dict(other)
    assert _invite_as(world, "owner").status_code == 200
    assert other == before
    assert [i["role"] for i in world.store["institution_member_invites"]] == ["counsellor", "data_viewer"]


def test_an_invitation_to_a_role_above_the_inviters_own_is_not_theirs_to_change(world):
    _member(world.service, "admin", role="institution_admin")
    waiting = world.invite(role="owner")
    before = dict(waiting)
    refused = _invite_as(world, "admin")
    assert refused.status_code == 403 and "Ask an owner" in refused.json()["detail"]
    assert world.store["institution_member_invites"] == [waiting] and waiting == before
    assert _invite_as(world, "owner", role="institution_admin").status_code == 200
    assert _invite_as(world, "admin").status_code == 200  # one at the inviter's own rank is
    assert (waiting["role"], waiting["invited_by"]) == ("data_viewer", "admin")


def test_an_invitation_raised_after_the_check_is_still_not_changed(world):
    """An owner raises the waiting invitation between the read and the write."""
    _member(world.service, "admin", role="institution_admin")
    waiting = world.invite()

    def raise_it(table, mode, _filters):
        if (table, mode) == ("institution_member_invites", "update"):
            waiting["role"] = "owner"

    world.service.fail = raise_it
    _invite_as(world, "admin")
    assert (waiting["role"], waiting["invited_by"]) == ("owner", "owner")


def test_codes_are_not_sent_without_limit(world):
    answers = [world.post(f"{LIST}/code") for _ in range(12)]
    assert {a.status_code for a in answers} == {200}
    assert world.sends == [INVITED] * 10


# ── joining keeps one way into the account ───────────────────

LINKS = {"telegram_id": 77, "wallet_address": "0xabc", "privy_did": "did:privy:x", "starknet_address": "0x1",
         "starknet_wallet_id": "w1", "starknet_public_key": "p1", "starknet_email": "x@home.test"}
ME = "/api/users/me"


def _join_with_session(world, **headers):
    """(an earlier session, the one that proved the address, the answer to joining)."""
    invitation = world.invite(role="provisioning_manager")
    earlier, mine = Auth.create_jwt("u1"), Auth.create_jwt("u1", mfa_verified=True)
    world.use_real_sessions()
    world.as_token(mine, "POST", f"{LIST}/code")
    proof = world.as_token(mine, "POST", f"{LIST}/open", {"code": CODE}).json()["data"]["emailProof"]
    answer = world.as_token(
        mine, "POST", f"{LIST}/{invitation['id']}/accept", {"emailProof": proof}, **headers)
    return earlier, mine, answer


def test_joining_ends_every_other_session_and_gives_a_new_one(world):
    earlier, mine, answer = _join_with_session(world)
    assert answer.status_code == 200, answer.text
    fresh = answer.json()["data"]["token"]
    assert [world.as_token(t, "GET", ME).status_code for t in (earlier, mine, fresh)] == [401, 401, 200]
    assert world.as_token(earlier, "POST", "/api/provisioning/drafts", {}).status_code == 401
    assert Auth.decode_jwt(fresh)["mfa_verified"] is True  # what this session had proved, it keeps


def test_joining_removes_the_linked_sign_ins_and_other_devices(world):
    world.user.update(LINKS, starknet_auth=True)
    world.store["active_sessions"] = [
        {"id": d, "user_id": u, "device_id": d, "is_active": True} for d, u in (("old", "u1"), ("mine", "u1"), ("hers", "u9"))]
    world.store["push_tokens"] = [{"user_id": "u1", "token": "a"}, {"user_id": "u9", "token": "b"}]
    _, _, answer = _join_with_session(world, **{"X-Device-Id": "mine"})
    assert answer.status_code == 200, answer.text
    assert {key: world.user[key] for key in LINKS} == dict.fromkeys(LINKS)
    assert world.user["starknet_auth"] is False and world.user["email"] == INVITED
    assert [s["is_active"] for s in world.store["active_sessions"]] == [False, True, True]
    assert [p["user_id"] for p in world.store["push_tokens"]] == ["u9"]


def test_the_seat_is_given_only_after_the_sessions_end(world):
    order = []
    world.service.fail = lambda table, mode, _f: order.append((table, mode)) if mode in ("insert", "update") else None
    assert world.accept(world.invite()).status_code == 200
    assert order.index(("users", "update")) < order.index(("institution_members", "insert"))


def test_no_seat_when_the_sessions_cannot_be_ended(world):
    invitation = world.invite()
    world.service.fail = lambda table, mode, _f: RuntimeError("down") if (table, mode) == ("users", "update") else None
    assert world.accept(invitation).status_code == 503
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"


def test_no_seat_when_the_account_changed_meanwhile(world, monkeypatch):
    """A password reset landed after this request was signed in."""
    invitation, real = world.invite(), ir._consume_invite

    def consume(user, invite):
        world.user["token_version"] = 5
        return real(user, invite)

    monkeypatch.setattr(ir, "_consume_invite", consume)
    assert world.accept(invitation).status_code == 503
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"


def test_before_the_counter_exists_nobody_joins_and_nobody_is_told_they_can(world):
    invitation, proof = world.invite(), world.proof()
    del world.user["token_version"]
    for answer in (world.post(f"{LIST}/code"), world.accept(invitation, proof)):
        assert answer.status_code == 503 and answer.json()["detail"] == ir.JOINING_NOT_READY
    world.user["admin_access_granted_at"] = CONFIRMED
    assert _claim_school_b(world, proof).status_code == 503
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"
    assert "token_version" not in world.user
    # and the owner is not told to send a colleague here
    world.store["users"].append({"id": "owner", "account_type": "institution_admin"})
    refused = _invite_as(world, "owner", email="ada@school.test")
    assert refused.status_code == 503 and refused.json()["detail"] == ir.INVITING_NOT_READY
    assert world.store["institution_member_invites"] == [invitation]


def test_a_failed_seat_keeps_the_person_signed_in_as_before(world):
    world.user.update(LINKS)
    before = dict(world.user)
    world.service.fail = lambda table, mode, _f: (
        RuntimeError("down") if (table, mode) == ("institution_members", "insert") else None)
    _, mine, answer = _join_with_session(world)
    assert answer.status_code == 503
    assert world.user == before
    assert world.as_token(mine, "GET", ME).status_code == 200


def test_a_work_stack_that_cannot_be_removed_leaves_everything_as_it_was(world, monkeypatch):
    from services.professional_stack import NotRemovedError

    def stuck(_uid):
        raise NotRemovedError("down")

    monkeypatch.setattr("routes.student_pipeline_routes.clear_professional_stack", stuck)
    invitation = world.invite()
    assert world.accept(invitation).status_code == 503
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"
    assert world.user["token_version"] == 0


# ── JS1 to JS3 follow the seat and the school ────────────────

@pytest.mark.parametrize("org_type, role, sees_js", [
    ("secondary_school", "institution_admin", True), ("secondary_school", "counsellor", False),
    ("secondary_school", "data_viewer", False), ("university", "institution_admin", False),
    ("tutorial_centre", "institution_admin", False)])
def test_js_access_after_joining_follows_the_role_and_the_school_type(world, org_type, role, sees_js):
    world.store["schools"][0]["institution_type"] = org_type
    world.store["users"].append({
        "id": "kid", "provenance": "provisioned", "claim_state": "unclaimed", "student_class": "JS1",
        "settings": {"provisionedUserType": "js1"}, "provisioning_school_id": "school-b"})
    world.store["student_affiliations"] = [{"student_id": "kid", "school_id": "school-b"}]
    assert world.accept(world.invite(role=role)).status_code == 200
    answer = asyncio.run(ir.get_student_intelligence("me", days=30, current_user=dict(world.user))).data
    assert any(s["stage"] == "js1" for s in answer["stageCounts"]) is sees_js


# ── the access-code route ────────────────────────────────────

NEW_ORG = {"organization_name": "Brand New College", "organization_type": "secondary_school",
           "address": "5 New Street, Lagos", "role": "owner"}


def test_a_new_organisation_still_needs_an_access_code(world):
    world.invite()
    assert world.post("/api/institutions/verify", NEW_ORG).status_code == 403
    assert len(world.store["schools"]) == 1


def _claim_school_b(world, proof=None):
    return world.post("/api/institutions/verify", {
        **NEW_ORG, "organization_name": "School B", "address": "1 Main Street, Lagos",
        "organization_id": "school-b", "email_proof": proof})


@pytest.mark.parametrize("proved, status", [(True, 200), (False, 409)])
def test_the_code_route_takes_an_invitation_only_with_a_confirmed_email(world, proved, status):
    world.user["admin_access_granted_at"] = CONFIRMED
    proof = world.proof() if proved else None
    without = _claim_school_b(world, proof)
    world.invite()
    answer = _claim_school_b(world, proof)
    assert answer.status_code == status, answer.text
    if proved:
        assert _members(world.service, "u1")[0]["role"] == "counsellor"
    else:  # the same words invited or not
        assert answer.json() == without.json()
        assert _members(world.service, "u1") == []


@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_the_code_route_takes_nobody_into_a_refused_organisation(world, status):
    world.store["schools"][0]["verification_status"] = status
    world.user["admin_access_granted_at"] = CONFIRMED
    invitation = world.invite(role="provisioning_manager")
    answer = _claim_school_b(world, world.proof())
    assert answer.status_code == 409 and answer.json()["detail"] == ir.INVITATION_CLOSED
    assert _members(world.service, "u1") == [] and invitation["status"] == "pending"


def test_the_code_route_ends_earlier_sessions_too(world):
    world.user.update(admin_access_granted_at=CONFIRMED, wallet_address="0xabc")
    world.store["push_tokens"] = [{"user_id": "u1", "token": "a"}]
    earlier, proof = Auth.create_jwt("u1"), world.proof()
    world.invite()
    fresh = _claim_school_b(world, proof).json()["data"]["token"]
    world.use_real_sessions()
    assert [world.as_token(t, "GET", ME).status_code for t in (earlier, fresh)] == [401, 200]
    assert world.user["wallet_address"] is None and world.store["push_tokens"] == []


@pytest.mark.parametrize("proved, role", [(True, "institution_admin"), (False, "counsellor")])
def test_a_member_is_not_promoted_through_an_unconfirmed_email(world, proved, role):
    world.user["admin_access_granted_at"] = CONFIRMED
    _member(world.service, "u1", role="counsellor")
    world.invite(role="institution_admin")
    _claim_school_b(world, world.proof() if proved else None)
    assert _members(world.service, "u1")[0]["role"] == role


def test_an_access_code_still_sets_up_an_organisation(world):
    world.user["admin_access_granted_at"] = CONFIRMED
    answer = world.post("/api/institutions/verify", NEW_ORG)
    assert answer.status_code == 200, answer.text
    assert [m["role"] for m in _members(world.service, "u1")] == ["owner"]
    assert "token" not in answer.json()["data"] and world.user["token_version"] == 0  # nothing was joined

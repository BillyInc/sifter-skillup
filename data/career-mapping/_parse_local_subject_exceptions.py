#!/usr/bin/env python3
"""Strict parser for institution-scoped subject requirement notes.

University notes are not national JAMB rules.  This parser only promotes a
note when its subject statement can be represented without guessing.  Notes
that refer to another programme, alter a requirement, contain sitting or
screening conditions, or use an unsupported category remain review-only.
"""

import re

from _parse_subject_options import (
    NUM_WORDS,
    SUBJECT_CODES,
    OLEVEL_COUNT_RE,
    OLEVEL_CODES,
    ARTS,
    SOCIAL,
    SCIENCE,
    COMMERCIAL,
    UTME_CODES,
    parse_olevel,
    parse_head,
    resolve_token,
    parse_segment,
    parse_utme,
    olevel_parts_are_matchable,
    split_list,
)

# A university exception may explicitly name a technical/trade subject in a
# UTME combination even when that subject is not part of the national picker
# layer.  Keep the national UTME catalogue unchanged, but allow the local
# parser to preserve such source-backed exceptions instead of dropping them.
# A school-specific UTME waiver must use the same selectable elective set as
# the current IBASS checker. O'Level-only subjects can appear in admission
# prose, but they are not valid UTME choices and must not enter a UTME option
# group just because they exist in the broader catalog.
LOCAL_UTME_CODES = set(UTME_CODES)


_DIRECT_ENTRY = re.compile(
    r"\b(?:direct\s+entry|a\s*['’]?\s*level|a\.\s*level|ijmb|jupeb|nce|"
    r"nd\s*/?\s*hnd|\bnd\b|ond|hnd)\b",
    re.I,
)
_UTME_MARKER = re.compile(r"\bUTME(?:\s+SUBJECTS?)?\s*:?", re.I)
_OLEVEL_MARKER = re.compile(
    r"(?:\bO\s*['’]?\s*Level\b|\bO/L\b|\bSSCE?\b|\bSSC\b|"
    r"\bcredit\s+pass(?:es)?\b|\bcredits?\b|\bsittings?\b)", re.I
)
_CROSS_REFERENCE = re.compile(
    r"\b(?:same\s+as|as\s+in|as\s+for|applicable\s+to|see\s+the)\b", re.I
)
_UNSAFE_MODIFIER = re.compile(
    r"\b(?:in\s+lieu|not\s+compulsory|not\s+acceptable|do(?:es)?\s+not\s+accept|"
    r"accepts?\s+pass|pass\s+in|except|waiv(?:e|es|er)|minimum\s+entry|"
    r"post\s*utme|screening|relevant|management\s+subject)\b",
    re.I,
)
_SITTING_CONDITION = re.compile(
    r"\b(?:one|two|1|2)\s+sittings?\b|\b(?:maximum\s+of|at\s+most)\s+(?:one|two|1|2)\s+sittings?\b",
    re.I,
)
_SUPPORTED_SITTING_CONDITION = re.compile(
    r"\b(?:at\s+)?(?:not\s+more\s+than|at\s+most)\s+(?:two|2)\s*"
    r"(?:\(\s*2\s*\)\s*)?sittings?\b"
    r"|\bmaximum\s+of\s+(?:one|two|1|2)\s*(?:\(\s*[12]\s*\)\s*)?sittings?\b"
    r"|\b(?:one|two|1|2)\s*(?:\(\s*[12]\s*\))?\s+sittings?\b"
    r"|\b(?:one|two|1|2)\s+or\s+(?:two|2)\s*(?:\(\s*2\s*\))?\s+sittings?\b",
    re.I,
)

_SOURCE_QUALIFIER = re.compile(
    r"\b(?:relevant|suitable|appropriate|related|cognate|pertinent)\b", re.I
)
_QUALIFIER_LIST_SCOPE = re.compile(
    r"^\s+subjects?\s+(?:could\s+be\s+)?(?:from|of|in)\s+"
    r"(?P<scope>[^.;]+)",
    re.I,
)

_OLEVEL_TOTAL_RE = re.compile(
    r"\b(seven|six|five|four|three|two|one|7|6|5|4|3|2|1)\s*"
    r"(?:\(\s*\d\s*\))?\s*"
    r"(?:ssce?|ssc|o[./]?\s*level|wassce|gce|neco|nabteb)?\s*"
    r"(?:(?:credit\s+)?pass(?:es)?|credits?)\b",
    re.I,
)
_OLEVEL_COUNT_ANY_RE = re.compile(
    r"\b(seven|six|five|four|three|two|one|7|6|5|4|3|2|1)\s*"
    r"(?:\(\s*\d\s*\))?\b(?=[^.;]{0,120}\b(?:credit|pass(?:es)?|credits?)\b)",
    re.I,
)


def _strip_source_prefix(text: str, marker_match: re.Match | None) -> str:
    """Remove the route marker and institution lead-in, preserving the rule."""
    body = text[marker_match.end() :] if marker_match else text
    body = body.strip(" \t:-")

    # Local notes normally read ``LAGOS requires ...`` or ``ABU accepts ...``.
    # The first requirement verb is the reliable boundary; it avoids treating
    # the institution code as a subject token.
    m = re.search(r"\b(?:requires?|accepts?|insists\s+on)\b\s*", body, re.I)
    if m:
        body = body[m.end() :]
    else:
        # A route marker can introduce a bare subject combination directly,
        # for example ``UTME subjects: Mathematics, Physics and Chemistry``.
        # There is no institution verb to strip in that form; the marker is
        # already the authoritative boundary.
        if marker_match:
            return re.sub(r"\s+", " ", body).strip(" .;:")
        # Some extracted waiver bullets omit the verb entirely, e.g.
        # ``AAUA five O-Level credit passes to include ...``.  The count or
        # O-level marker still gives us a safe boundary; discard only the
        # institution/footnote prefix before it.
        implicit = re.search(
            r"\b(?:seven|six|five|four|three|7|6|5|4|3)\s*"
            r"(?:\(\s*\d\s*\))?\s*(?:O\s*['â€™]?\s*Level|O/L|"
            r"SSCE?|SSC|credit(?:\s+pass(?:es)?)?|credits?)\b",
            body,
            re.I,
        )
        if implicit:
            return re.sub(r"\s+", " ", body[implicit.start():]).strip(" .;:")
        # A fragment extracted from a mixed direct-entry note can already
        # begin with ``O Level`` or a credit/pass statement and therefore has
        # no institution verb left to strip.
        if not re.match(
            r"^(?:O\s*['â€™]?\s*Level|O/L|SSCE?|SSC|credit|pass(?:es)?|"
            r"(?:seven|six|five|four|three|7|6|5|4|3)\b)",
            body,
            re.I,
        ):
            # Hyphenated notes such as ``UNIZIK - ...`` are not complete rules.
            return ""
    return re.sub(r"\s+", " ", body).strip(" .;:")


def _extract_subject_fragment(text: str) -> str:
    """Extract an explicit subject clause from a mixed direct-entry note.

    Direct-entry prose often contains a usable O-level condition after the
    qualification rule.  We can safely expose that condition while keeping
    the direct-entry prose in the raw evidence row.  If there is no explicit
    subject clause, return an empty string so the note remains non-picker
    evidence rather than being guessed into a subject rule.
    """
    count = re.search(
        r"\b(?:seven|six|five|four|three|7|6|5|4|3)\s*"
        r"(?:\(\s*\d\s*\))?\s*"
        r"(?:(?:ssce?|ssc|o[./]?\s*level|wassce|gce|neco|nabteb)\s*"
        r"(?:(?:credit\s+)?pass(?:es)?|credits?)|credit\s+pass(?:es)?)\b",
        text,
        re.I,
    )
    if count:
        fragment = text[count.start() :]
        # Direct-entry bullets often append a degree/qualification condition
        # to an otherwise usable O-level clause. Keep the subject clause and
        # leave the qualification in the raw exception evidence.
        fragment = re.split(
            r"\s+(?:plus|and)\s+(?:the\s+)?(?:second|first|third|"
            r"class|degree|nce|nd|hnd|utme|a\s*['â€™]?\s*level)\b",
            fragment,
            maxsplit=1,
            flags=re.I,
        )[0]
        fragment = re.split(r"\.\s*[a-z]\s*\)", fragment, maxsplit=1, flags=re.I)[0]
        return fragment
    olevel = re.search(r"\bO\s*['â€™]?\s*Level\b|\bO/L\b", text, re.I)
    if olevel and re.search(r"\b(?:credit|pass(?:es)?)\b", text[olevel.end() :], re.I):
        fragment = text[olevel.start() :]
        fragment = re.split(
            r"\s+(?:plus|and)\s+(?:the\s+)?(?:second|first|third|"
            r"class|degree|nce|nd|hnd|utme|a\s*['â€™]?\s*level)\b",
            fragment,
            maxsplit=1,
            flags=re.I,
        )[0]
        fragment = re.split(r"\.\s*[a-z]\s*\)", fragment, maxsplit=1, flags=re.I)[0]
        return fragment
    marker = _UTME_MARKER.search(text)
    if marker:
        fragment = text[marker.end() :]
        if re.search(r"\b(?:requires?|accepts?)\b", fragment, re.I):
            return fragment
    return ""


def _has_multiple_clauses(body: str) -> bool:
    if ";" in body:
        return True
    return len(re.findall(r"\b(?:requires?|accepts?)\b", body, re.I)) > 1


def _parse_explicit_tail_group(text: str, allowed_codes: set[str]):
    """Repair a common local form: ``A, B and two other subjects from X``."""
    match = re.match(
        r"^(.+?)\s+and\s+(?:any\s+)?(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+other\s+(?:subjects?|credits?)\s+"
        r"(?:from|of|in)\s+(.+)$",
        text,
        re.I | re.S,
    )
    if not match:
        return None
    head = parse_head(match.group(1).strip(), allowed_codes)
    group = parse_segment(
        f"any {match.group(2)} from {match.group(3)}",
        allowed_codes,
    )
    if head is None or not group:
        return None
    prior_choices = {
        part[1] for part in head if part[0] == "required"
    }
    prior_choices.update(
        code for part in head if part[0] == "one_of" for code in part[2]
    )
    normalized_group = []
    for part in group:
        if part[0] != "one_of":
            normalized_group.append(part)
            continue
        codes = sorted(set(part[2]) - prior_choices)
        if not codes or int(part[1]) > len(codes):
            return None
        normalized_group.append((part[0], part[1], codes, *part[3:]))
    return head + normalized_group


def _parse_standalone_group(text: str, allowed_codes: set[str]):
    """Parse ``any two from X`` when the source omits a required head."""
    match = re.match(
        r"^(?:any\s+)?(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+"
        r"(?:other\s+)?subjects?\s+(?:from|of|in)\s+(.+)$",
        text.strip(" .;:"),
        re.I | re.S,
    )
    if not match:
        return None
    return parse_segment(
        f"any {match.group(1)} from {match.group(2)}",
        allowed_codes,
    )


def _parse_multiple_standalone_groups(text: str, allowed_codes: set[str]):
    """Parse two explicit category groups joined by ``and``.

    A few university notes say, for example, ``one Science subject and one
    Commercial subject``.  The generic segment parser intentionally handles
    one group at a time, so split only when the second clause clearly starts
    with its own numbered group.
    """
    chunks = re.split(
        r"\s+and\s+(?=(?:any\s+)?(?:one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?:other\s+)?subjects?)",
        text.strip(" .;:"),
        flags=re.I,
    )
    if len(chunks) < 2:
        return None
    parsed = []
    for chunk in chunks:
        part = _parse_standalone_group(chunk, allowed_codes)
        if not part:
            return None
        parsed.extend(part)
    return parsed


def _parse_source_olevel_named_and_category_groups(text: str):
    """Parse an explicit O'Level total with a named pool and an open category.

    This covers source wording such as ``anyone from (Economics, Commerce,
    Geography and one Science or Arts subject``. The credit total, fixed head,
    two one-slot groups, and both finite/category pools must all agree before
    this specialized source grammar is accepted.
    """
    normalized = re.sub(r"or(?=Arts\b)", "or ", text, flags=re.I)
    group_match = re.search(
        r"\bany\s*one\s+from\s*\(?\s*(?P<named>.+?)\s+and\s+one\s+"
        r"(?P<category>Science\s+or\s*Arts?|Arts?\s+or\s+Science)\s+subjects?\b",
        normalized,
        re.I | re.S,
    )
    if not group_match:
        return None
    total_match = _OLEVEL_TOTAL_RE.search(normalized[:group_match.start()])
    if not total_match:
        return None
    total = NUM_WORDS.get(total_match.group(1).lower())
    if total is None:
        return None

    head_text = normalized[total_match.end():group_match.start()]
    head_text = re.sub(
        r"^\s*(?:to\s+include|including|include|in)\s+",
        "",
        head_text,
        flags=re.I,
    )
    head_text = re.sub(r"\s*(?:and|,)\s*$", "", head_text, flags=re.I).strip(" ,;:")
    head = parse_head(head_text, OLEVEL_CODES)
    named_group = parse_segment(
        f"any one from {group_match.group('named').strip(' ,;:')}",
        OLEVEL_CODES,
    )
    category_group = parse_segment(
        f"any one from {group_match.group('category')}",
        OLEVEL_CODES,
    )
    if (
        head is None
        or len(named_group or []) != 1
        or len(category_group or []) != 1
        or named_group[0][0] != "one_of"
        or category_group[0][0] != "one_of"
    ):
        return None

    prior_codes = {part[1] for part in head if part[0] == "required"}
    prior_codes.update(
        code for part in head if part[0] == "one_of" for code in part[2]
    )
    first_codes = set(named_group[0][2]) - prior_codes
    second_codes = set(category_group[0][2]) - prior_codes - first_codes
    first_count = int(named_group[0][1])
    second_count = int(category_group[0][1])
    represented_total = (
        sum(1 for part in head if part[0] == "required")
        + sum(int(part[1]) for part in head if part[0] == "one_of")
        + first_count
        + second_count
    )
    if (
        not first_codes
        or not second_codes
        or first_count > len(first_codes)
        or second_count > len(second_codes)
        or represented_total != total
    ):
        return None

    distinct_key = "olevel_distinct_credit_subjects"
    return total, head + [
        ("one_of", first_count, sorted(first_codes), distinct_key),
        ("one_of", second_count, sorted(second_codes), distinct_key),
    ]


def _parse_source_olevel_category_groups(text: str):
    """Parse counted category groups whose category scopes are explicit."""
    group_match = re.search(
        r"\bany\s+(?P<n1>one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?P<c1>Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?"
        r"\s+and\s+any\s+(?P<n2>one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?P<c2>Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?\b",
        text,
        re.I | re.S,
    )
    if not group_match:
        return None
    total_match = _OLEVEL_TOTAL_RE.search(text[:group_match.start()])
    if not total_match:
        return None
    total = NUM_WORDS.get(total_match.group(1).lower())
    if total is None:
        return None
    head_text = text[total_match.end():group_match.start()]
    head_text = re.sub(
        r"^\s*(?:(?:SSC|SSCE|O\s*Level)\s+or\s+its\s+equivalent\s+)?"
        r"(?:to\s+include|including|include|in)\s+",
        "",
        head_text,
        flags=re.I,
    )
    head_text = re.sub(r"\s*(?:and|,|with)\s*$", "", head_text, flags=re.I).strip(" ,;:")
    head = parse_head(head_text, OLEVEL_CODES)
    first_count = NUM_WORDS.get(group_match.group("n1").lower())
    second_count = NUM_WORDS.get(group_match.group("n2").lower())
    first_group = parse_segment(
        f"any {first_count} from {group_match.group('c1')}", OLEVEL_CODES
    )
    second_group = parse_segment(
        f"any {second_count} from {group_match.group('c2')}", OLEVEL_CODES
    )
    if (
        head is None
        or len(first_group or []) != 1
        or len(second_group or []) != 1
        or first_group[0][0] != "one_of"
        or second_group[0][0] != "one_of"
    ):
        return None
    prior_codes = {part[1] for part in head if part[0] == "required"}
    prior_codes.update(
        code for part in head if part[0] == "one_of" for code in part[2]
    )
    first_codes = set(first_group[0][2]) - prior_codes
    second_codes = set(second_group[0][2]) - prior_codes - first_codes
    represented_total = (
        sum(1 for part in head if part[0] == "required")
        + sum(int(part[1]) for part in head if part[0] == "one_of")
        + first_count
        + second_count
    )
    if (
        represented_total != total
        or not first_codes
        or not second_codes
        or first_count > len(first_codes)
        or second_count > len(second_codes)
    ):
        return None
    distinct_key = "olevel_distinct_credit_subjects"
    return total, head + [
        ("one_of", first_count, sorted(first_codes), distinct_key),
        ("one_of", second_count, sorted(second_codes), distinct_key),
    ]


def _parse_head_and_two_groups(text: str, allowed_codes: set[str]):
    """Parse a named head followed by two separately counted groups."""
    match = re.match(
        r"^(.+?)(?:\s+and|\s*,)\s*(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?:other\s+)?subjects?\s+"
        r"(?:from|of|in)\s+(.+?)\s+and\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?:other\s+)?subjects?\s+"
        r"(?:from|of|in)\s+(.+)$",
        text.strip(" .;:"),
        re.I | re.S,
    )
    if not match:
        return None
    head = parse_head(match.group(1).strip(), allowed_codes)
    first = parse_segment(
        f"any {match.group(2)} from {match.group(3)}", allowed_codes
    )
    second = parse_segment(
        f"any {match.group(4)} from {match.group(5)}", allowed_codes
    )
    if head is None or not first or not second:
        return None
    first = [(*part, "distinct_1") if part[0] == "one_of" else part for part in first]
    second = [(*part, "distinct_1") if part[0] == "one_of" else part for part in second]
    return head + first + second


def _parse_head_and_choice_group(text: str, allowed_codes: set[str]):
    """Parse ``head, any of A/B/C and one other ...`` safely."""
    match = re.match(
        r"^(.+?)\s*,?\s+(?:any\s+)?(?:one\s+)?of\s+(.+?)\s+and\s+"
        r"(.+)$",
        text.strip(" .;:"),
        re.I | re.S,
    )
    if not match:
        return None
    head = parse_head(match.group(1).strip(), allowed_codes)
    choice = parse_segment(f"any one from {match.group(2)}", allowed_codes)
    tail = parse_segment(match.group(3), allowed_codes)
    if head is None or not choice or not tail:
        return None
    return head + choice + tail


def _parse_condition_only(body: str, exam_type: str | None):
    """Represent a precise local condition without inventing a full rule."""
    if not re.search(
        r"\b(?:do(?:es)?\s+not\s+accept|do(?:es)?\s+not\s+require|do(?:es)?\s+not\s+allow|"
        r"do(?:es)?\s+not\s+insist|not\s+compulsory|in\s+lieu|(?<!credit )pass(?:es)?\s+in|accepts?\s+pass|"
        r"relevant\s+(?:subject|programme|area)|(?:one|two|1|2)\s*"
        r"(?:\(\s*[12]\s*\))?\s+sittings?|"
        r"maximum\s+of\s+(?:one|two|1|2)\s*(?:\(\s*[12]\s*\))?\s+sittings?)\b",
        body or "",
        re.I,
    ):
        return None
    if not exam_type:
        exam_type = "olevel" if _OLEVEL_MARKER.search(body or "") else "utme"
    return {
        "status": "parsed",
        "reason": "condition_only",
        "exam_type": exam_type,
        "rule_scope": "partial",
        "parts": [],
        "min_required": 0,
        "rule_text": (body or "").strip(" .;:"),
        "condition_text": (body or "").strip(" .;:"),
    }


def _parse_subject_choice(text: str, exam_type: str):
    if exam_type == "olevel":
        parsed = parse_segment(text, OLEVEL_CODES)
    else:
        parsed = parse_utme(text, LOCAL_UTME_CODES)
    if parsed and len(parsed) == 1:
        part = parsed[0]
        if part[0] == "required":
            return {part[1]}
        if part[0] == "one_of" and int(part[1]) == 1:
            return set(part[2])
    return None


def _remove_resolved_scope_qualifiers(text: str, exam_type: str) -> str:
    """Remove only source qualifiers whose subject pool is explicit nearby.

    A recognized faculty category still does not resolve what that programme
    considers ``relevant``. Only an explicit finite list of catalogue subject
    names in the same clause can resolve the qualifier.
    """
    allowed_codes = OLEVEL_CODES if exam_type == "olevel" else LOCAL_UTME_CODES
    chars = list(text)
    for match in _SOURCE_QUALIFIER.finditer(text):
        tail = text[match.end() :]
        listed = _QUALIFIER_LIST_SCOPE.match(tail)
        if not listed:
            continue
        scoped = listed.group("scope")
        # Every member must be an explicitly named subject. This rejects
        # category expansions (Arts/Science/Social Science) even though the
        # general parser can represent those categories when stated without a
        # relevance qualifier.
        scope_tokens = split_list(scoped)
        if not scope_tokens or any(
            not resolve_token(token, allowed_codes) for token in scope_tokens
        ):
            continue
        parsed_scope = parse_segment(
            f"one other subject from {scoped}", allowed_codes
        )
        if (
            parsed_scope
            and len(parsed_scope) == 1
            and parsed_scope[0][0] == "one_of"
            and parsed_scope[0][1] == 1
            and parsed_scope[0][2]
        ):
            chars[match.start() : match.end()] = " " * (match.end() - match.start())
    return "".join(chars)


def _collapse_explicit_choices_with_open_category(text: str) -> str:
    """Collapse ``A/B/C or any other Arts subject`` only when A/B/C are
    already members of the named UTME category.

    In that form the explicit choices plus the remaining category are exactly
    the full category. Rewriting it avoids losing the open category while
    preserving the source rule's distinct-slot handling.
    """
    groups = {
        "arts": set(ARTS),
        "social sciences": set(SOCIAL),
        "science": set(SCIENCE),
        "commercial": set(COMMERCIAL),
    }
    category_names = {
        "arts": "Arts",
        "social sciences": "Social Sciences",
        "science": "Science",
        "commercial": "Commercial",
    }
    pattern = re.compile(
        r"(?P<choices>[A-Za-z][A-Za-z ]*(?:\s*/\s*[A-Za-z][A-Za-z ]*)+)"
        r"\s+or\s+(?:any\s+other\s+"
        r"(?P<category>Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?"
        r"|one\s+other\s+subjects?\s+from\s+"
        r"(?P<normalized_category>Arts?|Social\s+Sciences?|Science|Commercial))\b",
        re.I,
    )

    match = pattern.search(text)
    if not match:
        return text
    category = match.group("category") or match.group("normalized_category")
    category_key = re.sub(r"\s+", " ", category).lower()
    category_key = "arts" if category_key == "art" else category_key
    category_key = "science" if category_key == "sciences" else category_key
    category_codes = groups.get(category_key)
    if not category_codes:
        return text
    choice_codes: set[str] = set()
    for token in re.split(r"\s*/\s*", match.group("choices")):
        resolved = resolve_token(token.strip(), LOCAL_UTME_CODES)
        if not resolved:
            return text
        choice_codes.update(resolved)
    if not choice_codes or not choice_codes <= category_codes:
        return text
    prefix = re.sub(r",\s*$", " and ", text[:match.start()])
    return (
        prefix
        + f"any other {category_names[category_key]} subject"
        + text[match.end():]
    )


def _compose_subject_substitution(rule: dict, baseline_text: str | list | None):
    """Apply one explicitly sourced local substitution to a parsed baseline."""
    substitution = rule.get("subject_substitution") or {}
    accepted = set(substitution.get("accepted_codes") or [])
    replaced = substitution.get("replaced_code")
    exam_type = rule.get("exam_type")
    if not accepted or not replaced or not baseline_text:
        return None
    if isinstance(baseline_text, list):
        baseline_text = "; ".join(str(value) for value in baseline_text if value)
    baseline_text = str(baseline_text).strip()
    if exam_type == "olevel":
        baseline = parse_olevel(baseline_text)
        if not baseline or not olevel_parts_are_matchable(baseline_text, baseline):
            return None
        minimum, source_parts = baseline
    else:
        source_parts = parse_utme(baseline_text, UTME_CODES)
        if not source_parts or (isinstance(source_parts, tuple) and source_parts[0] == "ref"):
            return None
        minimum = sum(1 if part[0] == "required" else int(part[1]) for part in source_parts)

    occurrences = [
        index for index, part in enumerate(source_parts)
        if (part[0] == "required" and part[1] == replaced)
        or (part[0] == "one_of" and replaced in part[2])
    ]
    if len(occurrences) != 1:
        return None
    target_index = occurrences[0]
    for index, part in enumerate(source_parts):
        if index == target_index:
            continue
        other_codes = {part[1]} if part[0] == "required" else set(part[2])
        if accepted & other_codes:
            return None

    parts = list(source_parts)
    target = source_parts[target_index]
    if target[0] == "required":
        parts[target_index] = (
            "one_of", 1, sorted(accepted | {replaced}), "local_subject_substitution"
        )
    else:
        parts[target_index] = (
            target[0], target[1], sorted(set(target[2]) | accepted), *target[3:]
        )
    return {
        **rule,
        "status": "parsed",
        "reason": "subject_substitution_composed",
        "rule_scope": "full",
        "min_required": int(minimum),
        "parts": parts,
        "condition_text": rule.get("condition_text"),
        "rule_text": (
            f"{baseline_text}; institution-specific substitution: {rule['rule_text']}"
        ),
    }


# ── one note, several statements ────────────────────────────────
# A brochure note can hold a Direct Entry statement, an O-level statement and a
# UTME combination in a row. Each statement belongs to one exam layer, and the
# layers must never be read into each other.
_STATEMENT_LABEL = re.compile(
    r"(?P<direct>(?<!no )(?<!not accept )\bDIRECT\s+ENTRY\b(?!\s+admission)|\bDE\s*:)"
    r"|(?P<subjects>\bUTME\s+SUBJECTS?\b)"
    r"|(?P<utme>\(UTME\)(?=\s*[A-Z])"
    r"|(?<!the )(?<!plus )(?<!through )\bUTME\b(?=\s*(?:\((?:with\b[^)]*|[ivxl]+)\)\s*)?"
    r"(?::|same\b|requires?\b|accepts?\b|[A-Z][A-Z-]{2,}\s+(?:requires?|accepts?)\b)))"
    r"|(?P<olevel>\bO\s*Level\s*(?:\([^)]*\)\s*)?:)",
    re.I,
)
_DIRECT_ENTRY_LABEL = re.compile(
    r"(?<!no )(?<!not accept )\bdirect\s+entry\b|\bDE\b", re.I
)
_SENTENCE_END = re.compile(
    r"(?<!\bAgric)(?<!\bSc)(?<!\bSci)(?<!\bComp)(?<!\bDip)(?<!\bB)(?<!\betc)"
    r"\.\s+(?=[(A-Z])|;\s+",
)
_OTHER_QUALIFICATION = re.compile(
    r"\bdirect\s+entry\b|\bA\s*['/.-]*\s*L(?:evel)?\b(?!\s*of\b)|\bijmb\b|\bjupeb\b|"
    r"\bhsc\b|\bnce\b|\bo?nd\b|\bhnd\b|\bdegree\b|\bdiploma\b|\bb\.?\s?sc\b|\brnc?\b|\bDE\b|"
    r"\bGCE\s+passes\b|\bpoints\b",
    re.I,
)
_OLEVEL_STATEMENT = re.compile(
    r"\bO\s*/?\s*L(?:evel)?\b|\bordinary\s+level\b|\bSSCE?\b|\bWASS?CE?\b|"
    r"\bcredits?\b|\bsittings?\b",
    re.I,
)
_LIST_ENTRY = re.compile(r"\(?[a-z\d]{1,3}\)")
_NEW_STATEMENT = re.compile(r"\b(?:accepts?|requires?|must|should|candidates?)\b", re.I)
_UNIVERSITY_CODE = re.compile(r"\b[A-Z][A-Z-]{2,}(?:'S)?(?:\s+(?:EKITI|TOP|CLARK))?\b")
_NOT_A_UNIVERSITY = {
    "UTME", "SSC", "SSCE", "WAEC", "WASC", "WASSCE", "NECO", "GCE", "NABTEB", "IJMB",
    "JUPEB", "NCE", "HND", "OND", "HSC", "DIRECT", "ENTRY", "SUBJECT", "SUBJECTS", "NOT",
    "ONLY", "ICT", "GSM", "CGPA", "GPA", "DME", "SLT", "RNC", "WMO", "ABRSM", "MUSON",
    "MIMS", "TCM", "NTC", "NBC", "TTC", "CRS", "CRK", "IRS", "IRK", "LEVEL", "PHE", "GRADE",
    "VIII", "AND", "FOR", "THE", "ANY", "NOTE", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX",
    "ICAN", "ATS", "ACCA", "ANAN",
}

_SUBJECT_NAMES = "|".join(
    re.escape(name).replace(r"\ ", r"\s+")
    for name in sorted(SUBJECT_CODES, key=len, reverse=True)
)
_NAMED_SUBJECT = re.compile(rf"(?<![A-Za-z])(?:{_SUBJECT_NAMES})(?![A-Za-z])", re.I)
_SUBJECT_LIST = (
    rf"(?:{_SUBJECT_NAMES})(?![A-Za-z])"
    rf"(?:\s*(?:,\s*(?:and\s+)?|/|\band\b|\bor\b)\s*(?:{_SUBJECT_NAMES})(?![A-Za-z]))*"
)
# "at least a pass in Mathematics", "O Level pass in Physics", "a pass is
# required in Biology". A credit pass is a credit, and "five passes in ..." is a
# total, so neither is a pass-only subject.
_PASS_ONLY = re.compile(
    r"(?:[,;.]\s*)?(?:\b(?:and|plus|with|as\s+well\s+as)\s+)*"
    r"(?:\bat\s+least\s+)?(?:\ba\s+)?(?:\bO\s*Level\s+)?"
    r"(?<!credit )(?<!credits )(?<!credits, )(?<!credit level )\bpass(?:es)?\s+"
    r"(?:is\s+(?:required|needed)\s+)?in\s+"
    rf"(?P<subjects>{_SUBJECT_LIST})"
    r"(?P<tail>\s+(?:is|are)\s+(?:also\s+)?(?:required|needed)|"
    r"\s+(?:will|may|can)\s+be\s+(?:accepted|considered)[^.;]*|\s+or\s+credit\b|"
    r"\s+for\b)?",
    re.I,
)
_COUNT_BEFORE_PASS = re.compile(
    r"(?:\b(?:one|two|three|four|five|six|seven)|\b\d)\s*(?:\(\s*\d\s*\))?\s*$", re.I
)
_ADVISORY_TEXT = re.compile(
    r"\b(?:in\s+lieu\s+of|do(?:es)?\s+not|not\s+compulsory|preferabl[ey]|added\s+advantage|"
    r"will\s+be\s+accepted|may\s+be\s+considered|instead\s+of)\b.*$|^\s*for\s+[^,;:]+[,;:]",
    re.I,
)


def _squash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip(" ;:")


def _statements(text: str) -> list[tuple[str, str]]:
    """Split a note into ``(kind, sentence)`` pairs.

    ``kind`` is ``olevel``, ``utme``, ``direct`` (another entry route) or
    ``other``. A pass condition stays with the O-level sentence before it.
    """
    pieces, start, label = [], 0, None
    for match in _STATEMENT_LABEL.finditer(text):
        pieces.append((label, text[start:match.start()]))
        start, label = match.end(), match.lastgroup
    pieces.append((label, text[start:]))
    result: list[tuple[str, str]] = []
    for label, piece in pieces:
        first = True
        for sentence in _SENTENCE_END.split(piece):
            sentence = _squash(sentence)
            if not re.search(r"[a-z]{4}", re.sub(r"\([ivxl]+\)", "", sentence)):
                continue
            is_olevel = bool(_OLEVEL_STATEMENT.search(sentence))
            is_pass = bool(re.search(r"\bpass\b", sentence, re.I)) and not re.search(
                r"\bcredits?\b", sentence, re.I
            )
            previous = result[-1][0] if result and not first else None
            if label == "direct" or _OTHER_QUALIFICATION.search(sentence) or (
                previous == "direct" and _LIST_ENTRY.match(sentence)
            ):
                kind = "direct"
            elif label == "subjects":
                kind = "contradictory" if is_olevel else "utme"
            elif label == "olevel" or is_olevel or is_pass:
                kind = "olevel"
            elif label == "utme":
                kind = "utme"
            elif previous == "direct" and not _NEW_STATEMENT.search(sentence):
                kind = "direct"
            else:
                kind = "other"
            # What follows an O-level sentence without a new label qualifies it.
            if previous == "olevel" and label in ("utme", "olevel") and (
                kind == "utme" or (kind == "olevel" and not is_olevel) or is_pass
            ) or (previous == "olevel" and is_pass and kind == "olevel"):
                result[-1] = ("olevel", f"{result[-1][1]}. {sentence}")
            else:
                result.append((kind, sentence))
            first = False
    return result


def _names_only_another_university(sentence: str, institution: str | None) -> bool:
    # "With TSUJ requires ..." names a second university that shares the rule.
    if not institution or re.search(r"\b[Ww]ith\s+[A-Z]{3}", sentence):
        return False
    named = {
        code.removesuffix("'S") for code in _UNIVERSITY_CODE.findall(sentence)
        if code not in _NOT_A_UNIVERSITY
    }
    own = str(institution).upper().removesuffix("'S")
    return bool(named) and not any(code in own or own in code for code in named)


def _held(reason: str) -> dict:
    return {"status": "needs_review", "reason": reason}


def _condition_record(sentence: str, exam_type: str) -> dict:
    """Keep a sentence that has no safe structure as an unverified condition."""
    return {
        "status": "parsed", "reason": "condition_only", "exam_type": exam_type,
        "rule_scope": "partial", "parts": [], "min_required": 0,
        "rule_text": sentence, "condition_text": sentence,
    }


def parse_local_exception(
    note: str,
    baseline_text: str | list | None = None,
    institution: str | None = None,
) -> dict:
    """Return the structured rule of a university note, or why it is held.

    See ``_parse_statement`` for the result keys. When a note holds more than one
    statement, only an O-level statement can supply an O-level rule and only a
    UTME statement a UTME rule. ``other_layers`` then carries the note's second
    layer. Anything that cannot be assigned with certainty is ``needs_review``.
    """
    text = _normalized_note(note)
    statements = _statements(text)
    kinds = {kind for kind, _sentence in statements}
    if not (
        "contradictory" in kinds
        or {"olevel", "utme"} <= kinds
        or ("direct" in kinds and (len(kinds) > 1 or _OLEVEL_STATEMENT.search(text)))
    ):
        if any(_names_only_another_university(sentence, institution)
               for kind, sentence in statements if kind != "direct"):
            return _held("names_another_university")
        return _parse_statement(note, baseline_text)

    own = [
        (kind, sentence) for kind, sentence in statements
        if not _names_only_another_university(sentence, institution)
    ]
    olevel = [sentence for kind, sentence in own if kind == "olevel"]
    utme = [sentence for kind, sentence in own if kind == "utme"]
    if "contradictory" in kinds:
        return _held("route_label_contradicts_text")
    if any(kind == "other" and _NAMED_SUBJECT.search(sentence) for kind, sentence in own):
        return _held("subject_statement_without_route")
    if len(olevel) > 1:
        return _held("multiple_olevel_statements")
    if "direct" in kinds and any(re.search(r"(?:^|\s)\(?[a-h]\)\s", sentence) for sentence in olevel):
        # One entry of a list whose other entries are Direct Entry routes.
        return _held("olevel_condition_beside_other_qualification")
    if any(re.match(r"\s*for\s", sentence, re.I) for sentence in olevel + utme):
        return _held("statement_for_another_programme")
    if not olevel and not utme:
        if len(own) < len(statements) and kinds & {"olevel", "utme"}:
            return _held("names_another_university")
        # A labelled Direct Entry note is about that route only. Without the
        # label, an O-level condition beside another qualification is unsure.
        if not _DIRECT_ENTRY_LABEL.search(text) and any(
            _OLEVEL_STATEMENT.search(sentence) and _NAMED_SUBJECT.search(sentence)
            and re.search(r"\bO\s*/?\s*L(?:evel)?\b|\bSSCE?\b", sentence)
            for _kind, sentence in own
        ):
            return _held("olevel_condition_beside_other_qualification")
        return {"status": "not_subject_rule", "reason": "direct_entry"}

    rules = []
    if olevel:
        rule = _parse_statement(olevel[0])
        if rule.get("status") != "parsed" or rule.get("exam_type") != "olevel":
            return _held(rule.get("reason") or "olevel_parse_failed")
        rules.append(rule)
    if utme:
        rule = _parse_statement(f"UTME: {utme[0]}", baseline_text) if len(utme) == 1 else {}
        if rule.get("status") != "parsed" or rule.get("exam_type") != "utme":
            if not olevel:
                return _held(rule.get("reason") or "utme_parse_failed")
            if not any(_NAMED_SUBJECT.search(s) or re.search(r"\bsubjects?\b", s) for s in utme):
                return _held("utme_statement_unclear")
            rule = _condition_record("; ".join(utme), "utme")
        rules.append(rule)
    if "direct" in kinds or len(rules) > 1:
        for rule in rules:
            rule["rule_scope"] = "partial"
    return {**rules[0], "other_layers": rules[1:]} if len(rules) > 1 else rules[0]


def _normalized_note(note: str) -> str:
    text = re.sub(r"[\u2018\u2019\u201c\u201d]", "'", (note or "")).strip()
    # Backticks are PDF quote artefacts and can split the O-level marker
    # before route extraction runs.
    text = text.replace("`", "")
    text = re.sub(r"(?<![A-Za-z0-9])['\"]?[O0]['\"]?\s*/?\s*Level\b", "O Level", text, flags=re.I)
    text = re.sub(r"\s*Heading continues past line \d+\.?", "", text)
    # "Art/Social Science" names the Arts group, not the subject Fine Art.
    text = re.sub(r"\bArt(?=\s*(?:/|\bor\b|\band\b)\s*Social\s+Science)", "Arts", text, flags=re.I)
    # The route label can follow the requirement: ``... [UTME SUBJECTS]``.
    return re.sub(
        r"\s*\[\s*(?:UTME(?:\s+SUBJECTS?)?|O\s*LEVEL|O/L)\s*\]\s*$",
        "",
        text,
        flags=re.I,
    )


def _take_pass_only(text: str):
    """Return ``(text without pass-only clauses, codes, safe)``."""
    codes: list[str] = []
    safe = True
    pieces, position = [], 0
    for match in _PASS_ONLY.finditer(text):
        tail = (match["tail"] or "").lower()
        if _COUNT_BEFORE_PASS.search(text[:match.start()]):
            continue
        if "credit" in tail or tail.strip() == "for" or re.search(r"\bor\b|/", match["subjects"], re.I):
            safe = False
        if "accepted" not in tail and "considered" not in tail:
            for name in _NAMED_SUBJECT.findall(match["subjects"]):
                code = SUBJECT_CODES[re.sub(r"\s+", " ", name.lower())]
                if code not in OLEVEL_CODES:
                    safe = False
                elif code not in codes:
                    codes.append(code)
        pieces.append(text[position:match.start()])
        position = match.end()
    pieces.append(text[position:])
    return " ".join(pieces), codes, safe


def represents_every_named_subject(text: str, parts: list, pass_codes: list[str], exam_type: str) -> bool:
    """A structured rule may not silently leave out a subject the text names."""
    allowed = OLEVEL_CODES if exam_type == "olevel" else LOCAL_UTME_CODES
    present = set(pass_codes)
    for part in parts:
        present |= {part[1]} if part[0] == "required" else set(part[2])
        # Two compulsory subjects read as alternatives of one another.
        if part[0] == "one_of" and len(part[2]) < 12 and {"ENG", "MATH"} <= set(part[2]):
            return False
    for sentence in _SENTENCE_END.split(text):
        for name in _NAMED_SUBJECT.findall(_ADVISORY_TEXT.sub("", sentence)):
            code = SUBJECT_CODES[re.sub(r"\s+", " ", name.lower())]
            if code in allowed and code not in present:
                return False
    return True


_RESTRICTION = re.compile(r"\bonly\s+accepts?\b|\bare\s+not\s+(?:arts?|sciences?)\b", re.I)
_SLOT_COUNT = re.compile(
    r"\b(?P<count>one|two|three|four|another|[1-4])\b(?:\s*\(\s*\d\s*\))?"
    r"(?!\s*\)|\s+(?:sittings?|of\s+which|of\s+them|O\s*Level|SSCE?|credits?|or\s+(?:two|more)\b))",
    re.I,
)


def _slots_agree(text: str, result: dict) -> bool:
    """The structured places must add up to the places the sentence counts."""
    passes = set(result.get("pass_required_codes") or [])
    places = sum(
        1 if part[0] == "required" else int(part[1])
        for part in result["parts"] if part[0] != "required" or part[1] not in passes
    )
    required = {part[1] for part in result["parts"] if part[0] == "required"} - passes
    if places != int(result["min_required"]) or any(
        part[0] == "one_of" and required & set(part[2]) for part in result["parts"]
    ):
        return False
    if result["exam_type"] != "utme":
        return True
    # UTME is English plus three subjects, so four others can never be chosen.
    if places > (4 if "ENG" in required else 3):
        return False
    counted = sum(
        1 if match["count"].lower() == "another" else NUM_WORDS[match["count"].lower()]
        for match in _SLOT_COUNT.finditer(text)
    )
    return places >= min(counted, 3)


_CHOICE_WORD = re.compile(r"\b(?:any|one|two|three|four|either|from|of|others?)\b", re.I)


def _joins_separate_subjects(text: str, parts: list) -> bool:
    """``A or B, C and D`` is one choice and two subjects, not four alternatives."""
    mentions = [
        (match.start(), match.end(), SUBJECT_CODES[re.sub(r"\s+", " ", match[0].lower())])
        for match in _NAMED_SUBJECT.finditer(text)
    ]
    for part in parts:
        if part[0] != "one_of" or len(part[2]) > 7:
            continue
        members = [mention for mention in mentions if mention[2] in part[2]]
        if len(members) < 2 or _CHOICE_WORD.search(text[max(0, members[0][0] - 45):members[0][0]]):
            continue
        between = [text[left[1]:right[0]].strip().lower() for left, right in zip(members, members[1:])]
        if any(gap in {",", "and", ", and"} for gap in between):
            return True
    return False


_OPEN_REMAINDER = re.compile(
    r"\binclud|\bother\b|\bany\s+(?:two|three|four|five|[2-5])\b[\s()\d]*(?:relevant\s+)?subjects?\b", re.I
)
_CREDITS_FROM_ONE_POOL = re.compile(r"\bcredit\s+pass(?:es)?\s+(?:from|in)\s+any\b[^,;]*\bsubjects?\W*$", re.I)


def _close_the_list(text: str, result: dict) -> dict:
    """Keep every credit inside the printed list unless the text opens it."""
    parts = result["parts"]
    open_parts = [part for part in parts if part[0] == "one_of" and len(part[2]) > 60]
    if result["exam_type"] != "olevel" or not open_parts or _OPEN_REMAINDER.search(text):
        return result
    listed = [part for part in parts if part not in open_parts]
    if len(listed) == 1 and listed[0][0] == "one_of" and _CREDITS_FROM_ONE_POOL.search(text):
        return {**result, "parts": [("one_of", result["min_required"], listed[0][2])]}
    named = {part[1] for part in listed if part[0] == "required"}
    named |= {code for part in listed if part[0] == "one_of" for code in part[2]}
    return _held("rule_not_fully_structured") if len(named) > int(result["min_required"]) else result


def _let_places_share_subjects(result: dict) -> dict:
    """An open place also accepts a subject the rule lists, but uses it only once."""
    allowed = OLEVEL_CODES if result["exam_type"] == "olevel" else LOCAL_UTME_CODES - {"ENG"}
    required = {part[1] for part in result["parts"] if part[0] == "required"}
    required -= set(result.get("pass_required_codes") or [])
    parts = [
        ("one_of", part[1], sorted(allowed - required), *part[3:])
        if part[0] == "one_of" and len(part[2]) > (60 if result["exam_type"] == "olevel" else 16) else part
        for part in result["parts"]
    ]
    pools = [set(part[2]) for part in parts if part[0] == "one_of"]
    if len(set().union(*pools)) < sum(map(len, pools)):
        parts = [(*part[:3], "distinct_subjects") if part[0] == "one_of" else part for part in parts]
    return {**result, "parts": parts}


def _parse_statement(note: str, baseline_text: str | list | None = None) -> dict:
    """Structure one statement and refuse a result that lost part of it."""
    text = _normalized_note(note)
    result = _parse_statement_grammar(note, baseline_text)
    # A pass or a credit is an O-level grade even when the note only says "UTME:".
    is_olevel = result.get("exam_type") == "olevel" or (
        result.get("status") != "not_subject_rule"
        and not result.get("parts")
        and not _OTHER_QUALIFICATION.search(text)
        and (_OLEVEL_STATEMENT.search(text) or _PASS_ONLY.search(text))
    )
    credit_text, pass_codes, safe = _take_pass_only(text) if is_olevel else (text, [], True)
    if credit_text != text and "pass_required_codes" not in result:
        if not safe:
            return _held("pass_condition_unclear")
        remainder = _ADVISORY_TEXT.sub("", credit_text)
        if _NAMED_SUBJECT.search(remainder) or re.search(r"\bcredits?\b", remainder, re.I):
            result = _parse_statement_grammar(credit_text)
            if result.get("status") != "parsed" or result.get("exam_type") != "olevel" or not result["parts"]:
                return _held("credit_statement_unclear")
        else:
            result = {
                "status": "parsed", "reason": None, "exam_type": "olevel",
                "parts": [], "min_required": 0, "rule_text": _squash(text),
            }
        result = {
            **result,
            "rule_scope": "partial",
            "parts": [
                *(part for part in result["parts"]
                  if part[0] != "required" or part[1] not in pass_codes),
                *(("required", code) for code in pass_codes),
            ],
            "pass_required_codes": pass_codes,
            "condition_text": _squash(text),
        }
    if result.get("condition_text"):
        # The student reads the whole sentence, not the words that triggered it.
        result = {**result, "condition_text": _squash(text)}
    if result.get("status") != "parsed" or not result.get("parts"):
        return result
    if (
        _RESTRICTION.search(text)
        or not _slots_agree(text, result)
        or _joins_separate_subjects(text, result["parts"])
    ):
        return _held("rule_not_fully_structured")
    if result.get("reason") != "subject_substitution_composed" and not represents_every_named_subject(
        text, result["parts"], result.get("pass_required_codes") or [], result["exam_type"]
    ):
        return _held("subject_not_represented")
    result = _close_the_list(text, result)
    return _let_places_share_subjects(result) if result["status"] == "parsed" else result


def _parse_statement_grammar(note: str, baseline_text: str | list | None = None) -> dict:
    """Structure the wording of one statement.

    Result keys:
      status: ``parsed``, ``needs_review`` or ``not_subject_rule``
      reason: machine-readable reason when not safely parsed
      exam_type: ``utme`` or ``olevel`` for parsed rules
      rule_scope: ``full`` or ``partial`` for parsed rules
      parts/min_required/rule_text: structured matcher input
    """
    text = _normalized_note(note)
    if not text:
        return {"status": "not_subject_rule", "reason": "empty"}

    has_direct = bool(_DIRECT_ENTRY.search(text))
    extracted_from_direct = False
    marker = _UTME_MARKER.search(text)
    has_olevel = bool(_OLEVEL_MARKER.search(text))

    if has_direct and not marker and not has_olevel:
        return {"status": "not_subject_rule", "reason": "direct_entry"}
    if has_direct:
        subject_fragment = _extract_subject_fragment(text)
        if not subject_fragment:
            return {"status": "not_subject_rule", "reason": "direct_entry"}
        text = subject_fragment
        extracted_from_direct = True
        marker = _UTME_MARKER.search(text)
        has_olevel = bool(_OLEVEL_MARKER.search(text))
        has_direct = False
    if _CROSS_REFERENCE.search(text):
        return {"status": "needs_review", "reason": "cross_reference"}
    # PLASU's Sociology exception is an exact, source-backed combination:
    # English plus three Arts/Social Science credits, with a separate
    # O-level pass in Mathematics. Handle it before the generic condition-only
    # classifier so the subject combination remains executable.
    if (
        has_olevel
        and re.search(r"\bthree\s*(?:\(\s*3\s*\))?\s+social\s+sciences?\s+or\s+arts?\s+subjects?\b", text, re.I)
        and re.search(r"\bpass\s+in\s+mathematics\b", text, re.I)
        and re.search(r"\bcredit\s+pass(?:es)?\s+in\s+english\b", text, re.I)
    ):
        return {
            "status": "parsed",
            "exam_type": "olevel",
            "rule_scope": "full",
            "min_required": 4,
            "rule_text": re.sub(r"\s+", " ", text).strip(" .;:"),
            "parts": [
                ("required", "ENG"),
                ("one_of", 3, sorted((set(ARTS) | set(SOCIAL)) & set(OLEVEL_CODES)), "olevel_distinct_credit_subjects"),
                ("required", "MATH"),
            ],
            "pass_required_codes": ["MATH"],
            "condition_text": "A pass in Mathematics is required; this matcher cannot verify grades.",
        }
    condition_only = _parse_condition_only(text, "olevel" if has_olevel else ("utme" if marker else None))
    if condition_only:
        without_condition = re.sub(
            r"\b(?:do(?:es)?\s+not\s+accept|do(?:es)?\s+not\s+require|do(?:es)?\s+not\s+allow|"
            r"do(?:es)?\s+not\s+insist|not\s+compulsory)\b.*$",
            "",
            text,
            flags=re.I,
        )
        has_counted_olevel_subject_clause = bool(
            has_olevel
            and OLEVEL_COUNT_RE.search(text)
            and re.search(r"\b(?:including|to\s+include)\b", text, re.I)
        )
        if (
            not re.search(r"\b(?:requires?|accepts?|insists\s+on)\b", without_condition, re.I)
            and not re.search(r"\bin\s+lieu\s+of\b", text, re.I)
            and not has_counted_olevel_subject_clause
        ):
            return condition_only
    if has_direct:
        return {"status": "needs_review", "reason": "mixed_direct_entry"}
    sitting_match = _SITTING_CONDITION.search(text)
    condition_text = None
    if sitting_match and not _SUPPORTED_SITTING_CONDITION.search(text):
        return {"status": "needs_review", "reason": "sitting_condition"}
    # An explicit UTME marker can precede an O-level sentence in the extracted
    # brochure.  The subject wording wins; do not force it into the UTME layer.
    inferred_utme = bool(
        not marker
        and not has_olevel
        and re.search(r"\b(?:requires?|accepts?)\b", text, re.I)
    )
    exam_type = "olevel" if has_olevel else ("utme" if marker or inferred_utme else None)
    if exam_type is None:
        if has_direct:
            return {"status": "not_subject_rule", "reason": "direct_entry"}
        # A university note without a UTME/O-level marker cannot safely be
        # placed in either picker layer. Preserve the raw exception, but keep
        # it out of structured eligibility rather than guessing its exam
        # route from subject names alone.
        return {"status": "not_subject_rule", "reason": "missing_route_marker"}

    # The route label can also be a suffix (``... as UTME subjects``).  In
    # that form the subject statement is before the marker, not after it.
    marker_suffix = bool(
        marker
        and marker.start() > 0
        and not text[marker.end():].strip(" .;:()")
    )
    body = (
        _strip_source_prefix(
            re.sub(r"\b(?:as|for|in)\s*$", "", text[:marker.start()], flags=re.I),
            None,
        )
        if marker_suffix
        else _strip_source_prefix(text, marker)
    )
    if not body:
        condition_only = _parse_condition_only(text, exam_type)
        if condition_only:
            return condition_only
        return {"status": "needs_review", "reason": "missing_subject_statement"}
    # PDF extraction uses a backtick to open quoted O-level text (`` `O'
    # Level``).  It is typography, not part of the requirement grammar.
    body = body.replace("`", "")
    body = re.sub(r"['\"]?O['\"]?\s*Level\b", "O Level", body, flags=re.I)
    body = re.sub(r"\bO/Level\b", "O Level", body, flags=re.I)
    body = re.sub(r"\bO/L\b", "O Level", body, flags=re.I)
    source_olevel_groups = None
    if exam_type == "olevel":
        source_olevel_groups = _parse_source_olevel_named_and_category_groups(body)
        source_olevel_groups = source_olevel_groups or _parse_source_olevel_category_groups(body)
    body = re.sub(
        r"\bO\s*Level\s+(?:credit\s+)?pass(?:es)?"
        r"(?:\s+or\s+equivalents?)?\s+in\s+"
        r"(one|two|three|four|five|six|seven|1|2|3|4|5|6|7)\s*"
        r"(?:\(\s*\d\s*\))?\s+subjects?\s+(?:to\s+include|including)\b",
        r"\1 credit passes to include ",
        body,
        flags=re.I,
    )
    # Direct-entry bullets and university notes often put the number after
    # the O-level phrase: ``O Level credit passes at not less than five
    # other subjects``.  This is the same explicit total as ``five credit
    # passes``; normalize it before the shared O-level grammar runs.
    body = re.sub(
        r"\bO\s*Level\s+(?:credit\s+)?pass(?:es)?\s+(?:at\s+)?"
        r"(?:not\s+less\s+than|at\s+least)\s+"
        r"(one|two|three|four|five|six|seven|1|2|3|4|5|6|7)\s*"
        r"(?:\(\s*\d\s*\))?\s+",
        r"\1 credit passes ",
        body,
        flags=re.I,
    )
    body = re.sub(r"\bArabic\s+Language\b", "Arabic", body, flags=re.I)
    body = re.sub(r"\band\s*/\s*or\b", "and", body, flags=re.I)
    body = re.sub(r"\s+only\s*$", "", body, flags=re.I)
    body = re.sub(r"^\s*the\s+", "", body, flags=re.I)
    body = re.sub(r"\bwhich\s+must\s+include\b", "including", body, flags=re.I)
    body = re.sub(r"\bonly\s+in\b", "including", body, flags=re.I)
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?:of|from)\b",
        r"\1 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(?:at\s+least\s+)?one\s+(?:other\s+)?"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"one other subjects from \1",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+(?:other\s+)?"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"one other subjects from \1",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(two|three|four|2|3|4)\s+(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"\1 subjects from \2",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\.\s+(?=(?:Mathematics|Biology|Physics|Chemistry|Economics|Government|"
        r"Literature|Geography|Accounting)\b)",
        ", ",
        body,
        flags=re.I,
    )
    body = re.sub(r"\)(?=\s*'?(?:O|o)\b)", ") ", body)
    # A compound sitting phrase is one condition.  Remove the whole phrase,
    # rather than only its final ``two sittings`` fragment.
    sitting_match = re.search(
        r"\b(?:one\s+or\s+two|one|two|1|2)\s*"
        r"(?:\(\s*[12]\s*\))?\s+sittings?\b"
        r"|\b(?:at\s+)?(?:not\s+more\s+than|at\s+most)\s+(?:two|2)\s*"
        r"(?:\(\s*2\s*\))?\s+sittings?\b",
        body,
        re.I,
    )
    if sitting_match:
        sitting_condition = sitting_match.group(0)
        prefix = body[:sitting_match.start()]
        qualifier = re.search(r"\b(?:obtained|achieved|completed)\s*$", prefix, re.I)
        if qualifier:
            sitting_condition = f"{qualifier.group(0).strip()} {sitting_condition}"
            prefix = prefix[:qualifier.start()]
        condition_text = sitting_condition
        body = (prefix + " " + body[sitting_match.end():]).strip()
        body = re.sub(r"\bat\s+(?=(?:including|in)\b)", "", body, flags=re.I)
        body = re.sub(r"\bat\s*$", "", body, flags=re.I)
    if exam_type == "utme":
        body = _collapse_explicit_choices_with_open_category(body)
    # Local notes often place the category between the count and the word
    # ``subjects`` (``three other Arts subjects``), while the national grammar
    # uses ``three other subjects from Arts``.  This is a lossless rewrite.
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s*(?:\(\s*\d\s*\))?\s+other\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?"
        r"(?!\s+(?:from|of|in)\b)",
        r"\1 other subjects from \2",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s*(?:\(\s*\d\s*\))?\s+other\s+"
        r"Arts?\s+and\s+Social\s+Sciences?\s+subjects?\s+(?:from|of|in)\b",
        r"\1 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bcredit\s+pass(?:es)?\s+(?:or\s+equivalents?|or\s+its\s+equivalent)\s+"
        r"(?:in|to\s+include|including)\b",
        "credit passes to include ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bcredit\s+pass(?:es)?\s+at\s+(?:SSC|SSCE|GCE|NECO|NABTEB)\s+"
        r"(?:or\s+its\s+equivalent\s+)?(?:to\s+include|including)\b",
        "credit passes to include ",
        body,
        flags=re.I,
    )
    body = re.sub(r"\bfrom\s*:\s*", "from ", body, flags=re.I)
    body = re.sub(r"\bfrom\s*,\s*", "from ", body, flags=re.I)
    body = re.sub(r"\bsubjects?\s+from\s+subjects?\s+from\b", "subjects from", body, flags=re.I)
    body = re.sub(r"\bat\s+least\s+credit\s+pass(?:es)?\b", "credit passes", body, flags=re.I)
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"\1 other subjects from \2",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+(one|two|three|four|1|2|3|4)\s+"
        r"(?:relevant\s+)?Arts?\s+and\s+Social\s+Sciences?\s+subjects?",
        r"\1 other subjects from Arts or Social Sciences",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s+subjects?\s*"
        r"\((?:science|arts?|commercial|social\s+science)[^)]*\)",
        r"\1 other subjects from Science or Arts or Commercial",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+subject\b",
        "one other subjects from subjects",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"\1 other subjects from \2",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+or\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"\1 other subjects from \2 or \3",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+Social\s+Science,\s*Arts?\s+Subjects?\s+or\s+Mathematics\b",
        "one other subjects from Social Sciences or Arts or Mathematics",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+Arts?,\s*Social\s+Sciences?\s+and\s+"
        r"Management\s+Subjects?",
        r"\1 other subjects from Arts or Social Sciences or Commercial",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+subjects?\s+(?:from|of|in)\b",
        r"\1 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(Sciences?),\s*"
        r"Social\s+Sciences?\s+or\s+Arts\s+subjects?",
        r"\1 other subjects from Science, Social Sciences or Arts",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+other\s+credits?\s+from\b",
        r"\1 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s+"
        r"(?:\(\s*\d\s*\))?\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)\s+subjects?",
        r"\1 subjects from \2",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s+"
        r"(Sciences?),\s*Social\s+Sciences?\s+or\s+Arts\s+subjects?",
        r"\1 subjects from Science, Social Sciences or Arts",
        body,
        flags=re.I,
    )
    body = re.sub(r"\bany\s+from\b", "any one from", body, flags=re.I)
    body = re.sub(
        r"\b(any\s+)?(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+others?\s+(?:from|of|in)\b",
        r"\2 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(any\s+)?(one|two|three|four|1|2|3|4)\s+other\s+subjects?\b",
        r"\2 other subjects from subjects",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\b(any\s+)?(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(?:from|of(?!\s+which)|in)\b",
        r"\2 other subjects from ",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bCredits?\b(?!\s+pass(?:es)?)",
        "credit passes",
        body,
        flags=re.I,
    )
    body = re.sub(
        r"\bany\s+other\s+(one|two|three|four|1|2|3|4)\s*"
        r"(?:\(\s*\d\s*\))?\s+(Arts?|Social\s+Sciences?|Science)\s+"
        r"or\s+(Arts?|Social\s+Sciences?|Science)\s+subjects?",
        r"\1 other subjects from \2 or \3",
        body,
        flags=re.I,
    )
    qualification_condition = re.search(
        r",\s*(?:one\s+of\s+which\s+must\s+be|preferable\s+in|preferred\s+in)\b.*$",
        body,
        flags=re.I,
    )
    if qualification_condition:
        condition_text = condition_text or qualification_condition.group(0).strip(" ,")
        body = body[:qualification_condition.start()].strip(" ,")
    # Run these final grammar repairs after the older brochure normalizers;
    # otherwise ``one other subjects from Social Science`` can be rewritten a
    # second time as ``subjects from subjects from Social Science``.
    body = re.sub(r"\bsubjects?\s+from\s+subjects?\s+from\b", "subjects from", body, flags=re.I)
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s+"
        r"(Arts?|Social\s+Sciences?|Science|Commercial)(?:\s+subjects?)?",
        r"\1 subjects from \2",
        body,
        flags=re.I,
    )
    accepted_tail = re.search(r"\.\s*\**\s*([^.;]+\bis\s+accepted)\.?$", body, re.I)
    if accepted_tail:
        condition_text = condition_text or accepted_tail.group(1).strip()
        body = body[:accepted_tail.start()].strip(" .;,")

    # A legacy category normalizer can turn an explicitly listed scope into
    # ``two other subjects from Science from Chemistry, ...``. Restore the
    # exact ``two other Science subjects from [named list]`` form so the shared
    # UTME parser can resolve every listed subject without widening the pool.
    body = re.sub(
        r"\b(one|two|three|four|1|2|3|4)\s+other\s+subjects?\s+from\s+"
        r"(?P<category>arts?|social\s+sciences?|science|sciences?|commercial)\s+from\s+"
        r"(?P<scope>[^.;]+)",
        lambda match: (
            f"{match.group(1)} other "
            f"{'Social Sciences' if match.group('category').lower().startswith('social') else 'Science' if match.group('category').lower().startswith('science') else match.group('category')} "
            f"subjects from {match.group('scope')}"
        ),
        body,
        flags=re.I,
    )

    # A simple, positive ``A in lieu of B`` is a substitution for one subject
    # slot. It is executable only when the programme's national rule is
    # available and contains B exactly once; otherwise retain it for review.
    substitution_match = re.fullmatch(
        r"(?P<accepted>.+?)\s+in\s+lieu\s+of\s+(?P<replaced>[^.;]+?)\.?",
        body,
        re.I | re.S,
    )
    if substitution_match and not re.search(
        r"\b(?:does?\s+not\s+accept|not\s+accepted|cannot\s+be\s+accepted)\b",
        text,
        re.I,
    ):
        accepted = _parse_subject_choice(substitution_match.group("accepted"), exam_type)
        replaced_codes = _parse_subject_choice(substitution_match.group("replaced"), exam_type)
        if accepted and replaced_codes and len(replaced_codes) == 1:
            replaced = next(iter(replaced_codes))
            accepted.discard(replaced)
            if accepted:
                substitution_rule = {
                    # Keep the exact local substitution as a partial,
                    # non-matching record until a programme baseline is
                    # available. The generator retries with that baseline.
                    "status": "parsed",
                    "reason": "subject_substitution_requires_baseline",
                    "exam_type": exam_type,
                    "rule_scope": "partial",
                    "parts": [],
                    "min_required": 0,
                    "rule_text": body,
                    "condition_text": body,
                    "subject_substitution": {
                        "accepted_codes": sorted(accepted),
                        "replaced_code": replaced,
                    },
                }
                composed = _compose_subject_substitution(substitution_rule, baseline_text)
                return composed or substitution_rule
    if _has_multiple_clauses(body):
        return {"status": "needs_review", "reason": "multiple_clauses"}

    # ``relevant`` and similar words are source qualifiers, not subject names.
    # Remove one only when the same clause names its exact finite subject pool.
    modifier_search_body = _remove_resolved_scope_qualifiers(body, exam_type)
    modifier_match = _UNSAFE_MODIFIER.search(modifier_search_body)
    grammar_body = modifier_search_body

    try:
        if exam_type == "olevel":
            parsed = source_olevel_groups or parse_olevel(grammar_body)
            if not parsed:
                # Some local rows give a precise O-level condition without a
                # total credit count (for example, ``credit pass in
                # Mathematics or a Science subject``). Preserve that exact
                # condition as partial rather than inventing a five-credit
                # rule.
                candidate = re.sub(
                    r"^.*?(?:credit\s+)?pass(?:es)?\s+(?:to\s+include|including|in|from|which\s+must\s+include)\s*",
                    "",
                    body,
                    flags=re.I,
                )
                trailing_condition = re.search(
                    r"\s+(?:and|;|,)\s+(?:at\s+least\s+)?O\s*"
                    r"(?:['â€™]?\s*Level|/L)\s+.*$",
                    candidate,
                    flags=re.I,
                )
                if trailing_condition:
                    condition_text = condition_text or trailing_condition.group(0).strip(" ;,")
                    candidate = candidate[:trailing_condition.start()].strip(" ;,")
                parts = _parse_explicit_tail_group(candidate, OLEVEL_CODES)
                parts = parts or _parse_multiple_standalone_groups(candidate, OLEVEL_CODES)
                parts = parts or _parse_standalone_group(candidate, OLEVEL_CODES)
                parts = parts or parse_segment(candidate, OLEVEL_CODES)
                if not parts:
                    condition_only = _parse_condition_only(text, exam_type)
                    if condition_only:
                        return condition_only
                    return {"status": "needs_review", "reason": "olevel_parse_failed"}
                count_match = (
                    OLEVEL_COUNT_RE.search(body)
                    or _OLEVEL_TOTAL_RE.search(body)
                    or _OLEVEL_COUNT_ANY_RE.search(body)
                )
                if count_match:
                    min_required = {
                        **NUM_WORDS,
                        "six": 6,
                        "seven": 7,
                    }[count_match.group(1).lower()]
                    scope = "partial" if (modifier_match or condition_text or extracted_from_direct) else "full"
                else:
                    min_required = sum(1 for part in parts if part[0] == "required")
                    min_required += sum(int(part[1]) for part in parts if part[0] == "one_of")
                    scope = "partial"
            else:
                min_required, parts = parsed
                # A local O-level count plus named subjects is a complete rule
                # for this layer. The national requirement remains visible
                # separately.
                scope = "partial" if (modifier_match or condition_text or extracted_from_direct) else "full"
        else:
            # Prefer the explicit tail/group grammar when the source contains
            # a numbered ``other subjects from`` clause.  The broad UTME
            # parser can otherwise accept only the first alternative and
            # silently drop the trailing group.
            parts = _parse_head_and_two_groups(grammar_body, LOCAL_UTME_CODES)
            parts = parts or _parse_head_and_choice_group(grammar_body, LOCAL_UTME_CODES)
            parts = parts or _parse_explicit_tail_group(grammar_body, LOCAL_UTME_CODES)
            parts = parts or _parse_multiple_standalone_groups(grammar_body, LOCAL_UTME_CODES)
            if not parts:
                parts = parse_utme(grammar_body, LOCAL_UTME_CODES)
            if not parts:
                parts = _parse_standalone_group(grammar_body, LOCAL_UTME_CODES)
            if not parts or isinstance(parts, tuple):
                condition_only = _parse_condition_only(text, exam_type)
                if condition_only:
                    return condition_only
                return {"status": "needs_review", "reason": "utme_parse_failed"}
            slots = sum(1 for p in parts if p[0] == "required")
            slots += sum(int(p[1]) for p in parts if p[0] == "one_of")
            # Three slots is a complete local UTME combination.  One- or
            # two-subject statements are still useful exact conditions, but do
            # not by themselves prove a full four-subject UTME selection.
            # Local notes sometimes omit English because it is the common
            # national UTME subject; others state all four subjects. Both are
            # complete local combinations. Fewer slots are conditions only.
            scope = "full" if slots in {3, 4} and not modifier_match and not condition_text and not extracted_from_direct else "partial"
            min_required = slots
    except (AttributeError, IndexError, TypeError, ValueError):
        return {"status": "needs_review", "reason": "parser_error"}

    if re.search(r"\bother\b", body, re.I):
        # "Other" leaves out the compulsory subjects, which fill their own places.
        # A subject from an earlier choice may still be used, once.
        required_codes = {part[1] for part in parts if part[0] == "required"}
        normalized_parts = []
        for part in parts:
            if part[0] != "one_of":
                normalized_parts.append(part)
                continue
            codes = sorted(set(part[2]) - required_codes)
            if not codes or int(part[1]) > len(codes):
                return {"status": "needs_review", "reason": "overlapping_other_groups"}
            normalized_parts.append((part[0], part[1], codes, *part[3:]))
        parts = normalized_parts

    return {
        "status": "parsed",
        "reason": None,
        "exam_type": exam_type,
        "rule_scope": scope,
        "parts": parts,
        "min_required": int(min_required),
        "rule_text": body,
        "condition_text": condition_text or (modifier_match and modifier_match.group(0)) or None,
    }

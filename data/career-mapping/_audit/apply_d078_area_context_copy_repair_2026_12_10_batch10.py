"""Clarify four official-statistics Economics area items and existing task links."""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH10.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH10.md"
AS_OF = "2026-12-10"

DISTRIBUTION = "area_enrichment_item:d078-econ-distributional-analysis"
LABOUR = "area_enrichment_item:d078-econ-labour-statistics"
NATIONAL_ACCOUNTS = "area_enrichment_item:d078-econ-national-accounts-measurement"
PUBLIC_FINANCE = "area_enrichment_item:d078-econ-public-finance-statistics"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-world-bank-poverty-inequality-handbook": {
        "title": "Handbook on Poverty and Inequality",
        "publisher": "World Bank",
        "url": "https://documents.worldbank.org/en/publication/documents-reports/documentdetail/488081468157174849",
        "locator": "Overview: tools for measuring, describing, monitoring, evaluating and analyzing poverty and inequality.",
        "supports": "Explaining that poverty measurement depends on a defined welfare measure, threshold, population and survey data, and that headcount, poverty-gap and distribution measures answer different questions.",
        "limits": "Published in 2009; use it for foundational measurement logic and check current datasets, poverty lines and national statistical methods for present-day analysis.",
        "accessed": AS_OF,
    },
    "src:d078-ilo-21st-icls-work-employment-2023": {
        "title": "Resolution concerning statistics of work, employment and labour underutilization (including amendments)",
        "publisher": "International Labour Organization, 21st International Conference of Labour Statisticians",
        "url": "https://www.ilo.org/resource/resolution-concerning-statistics-work-employment-and-labour",
        "locator": "Resolution adopted October 2023; amendments to the 19th ICLS resolution on work, employment and labour underutilization.",
        "supports": "Explaining why employment and labour-underutilization indicators depend on defined statistical concepts and standards, and why analysts must check which standards a particular survey implements.",
        "limits": "An international standard does not prove that every national survey has implemented every amendment; consult the dataset's own questionnaire and methodology.",
        "accessed": AS_OF,
    },
    "src:d078-nbs-nlfs-methodology-2024": {
        "title": "Nigeria Labour Force Survey (Q2 2024–Q2 2025): methodology and documentation",
        "publisher": "National Bureau of Statistics, Nigeria",
        "url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/152/related-materials",
        "locator": "Survey catalogue lists the methodology, questionnaire, sampling and scope documentation, data-processing materials, and labour statistics report for the Q2 2024–Q2 2025 survey.",
        "supports": "Applying indicator definitions to the actual Nigerian survey: population and time coverage, questions, sample design, processing and the survey's reported indicators.",
        "limits": "The catalogue documents this survey release; definitions, coverage and reference periods must be checked again for another release or data source.",
        "accessed": AS_OF,
    },
    "src:d078-unsd-system-national-accounts-2025": {
        "title": "System of National Accounts 2025",
        "publisher": "United Nations Statistics Division and Intersecretariat Working Group on National Accounts",
        "url": "https://unstats.un.org/unsd/econstats/national-accounts/sna2025",
        "locator": "Adopted by the UN Statistical Commission at its 56th session in 2025; international recommendations for integrated production, income and expenditure accounts, including updated guidance on digitalization and other emerging issues.",
        "supports": "Defining the purpose of national accounts and distinguishing the current international standard from the methods used in a specific country's published series.",
        "limits": "Adoption as an international standard does not show that each country has implemented or rebased its data to the 2025 SNA.",
        "accessed": AS_OF,
    },
    "src:d078-nbs-gdp-methodology": {
        "title": "GDP Methodology",
        "publisher": "National Bureau of Statistics, Nigeria",
        "url": "https://nigerianstat.gov.ng/page/gdp-methodology",
        "locator": "NBS methodology page identifies the 2008 SNA, ISIC Revision 4 and CPC Version 2; describes quarterly GDP by production approach, source data, 46 activities, and current/constant price series.",
        "supports": "Contextualizing GDP interpretation in Nigeria using the methodology stated for the published NBS series, rather than assuming that a newer international standard has already been applied.",
        "limits": "A published methodology page may not describe every later rebasing, release or revision; verify the notes attached to the exact series being analyzed.",
        "accessed": AS_OF,
    },
    "src:d078-imf-gfsm-2014-and-update": {
        "title": "Government Finance Statistics Manual and update overview",
        "publisher": "International Monetary Fund, Statistics Department",
        "url": "https://www.imf.org/en/data/statistics/government-finance-statistics-manual",
        "locator": "The IMF describes GFSM 2014 as the current framework for fiscal statistics and reports that its update is underway with target completion in December 2027; the framework supports fiscal analysis and harmonization with other statistical standards.",
        "supports": "Explaining common fiscal-statistics categories and the need to check framework version and national implementation when comparing government revenue, spending, assets, liabilities and balances.",
        "limits": "An international manual does not prove the coverage, timing basis or implementation status of any particular country's fiscal dataset.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    DISTRIBUTION: {
        "label": "Measure how income, poverty and access are spread across groups",
        "meaning": "Distributional analysis asks who receives what and how much across a population. Economists may compare income (money received), consumption (goods and services people use), poverty (falling below a chosen basic-needs threshold), or access to services. The measure must fit the question: income alone does not describe every part of people's living conditions.",
        "plain_language_meaning": "Distributional analysis asks who receives what and how much across a population. Economists may compare income (money received), consumption (goods and services people use), poverty (falling below a chosen basic-needs threshold), or access to services. The measure must fit the question: income alone does not describe every part of people's living conditions.",
        "why_it_matters": "Choose the people and outcome being compared, then calculate a suitable measure, such as how many people fall below a poverty line or how unequal income is across the full population. Compare groups or years only when definitions, prices and survey adjustments line up. Explain what the chosen measure leaves out.",
        "field_context": "In economics and policy, a Gini coefficient summarizes inequality across a whole income or consumption distribution, while a poverty headcount gives the share below a chosen line and a poverty gap shows how far below it people are on average. These measures answer different questions; none identifies the cause of the pattern.",
        "contextual_use": "For the task of analyzing distribution, poverty and development outcomes, begin by naming the population and what is being distributed: income, household consumption, service access or another outcome. Use a poverty measure for shortfalls below a defined line, or an inequality measure to summarize differences across the full distribution. Compare subgroups only with comparable data, and do not treat a single index as a full account of welfare.",
        "learner_output": "A short table or chart note that names the population, outcome and data source; reports a suitable poverty or inequality measure; explains how groups or years were compared; and states the uncertainty and what the measure cannot show.",
        "limitations": [
            "A poverty count changes when the poverty line or the measure of living standards changes; state both clearly.",
            "An inequality index summarizes a distribution but does not show every group's circumstances or explain why the differences arose.",
            "Comparisons can mislead when survey coverage, sampling weights, price adjustments or definitions differ.",
        ],
        "prerequisites": [
            "Basic percentages, averages and charts, and the ability to describe who each observation represents.",
            "Survey-data literacy, including survey weights (adjustments that help a sample represent its population).",
            "For comparisons across years, understand how changes in prices affect the value of money.",
        ],
        "valid_alternatives": [
            "Gini coefficient and Lorenz curve: summarize inequality across the full distribution. The curve shows cumulative shares; the Gini condenses the gap from equal shares into one number. Neither shows the cause of inequality or identifies every affected group.",
            "Poverty headcount and poverty gap: the headcount is the share below a stated poverty line; the gap also reflects how far below the line people are. Both depend on the chosen line and living-standard measure.",
            "Quantile or subgroup comparisons: compare selected parts of the distribution, such as regions or income groups, to show where differences are concentrated. They need enough comparable data in each group.",
            "Multidimensional poverty: combines selected measures such as health, education and living conditions. The result depends on which dimensions and cutoffs are chosen, so it is not interchangeable with income poverty.",
        ],
        "complements": [
            "Use both a poverty measure and a wider inequality measure when the question asks about shortfalls among poorer households and differences across the full population; report them as different findings.",
            "Use labour-market measures to describe work and job access alongside income or consumption, rather than treating one indicator as a full measure of wellbeing.",
        ],
    },
    LABOUR: {
        "label": "Understand what official work statistics say about employment",
        "meaning": "Labour statistics describe whether people are working for pay or profit, without work and seeking and available for work, or outside the labour force during a stated period. Other measures capture people who have work but want and are available for more hours. The survey's questions and definitions determine who is counted in each group.",
        "plain_language_meaning": "Labour statistics describe whether people are working for pay or profit, without work and seeking and available for work, or outside the labour force during a stated period. Other measures capture people who have work but want and are available for more hours. The survey's questions and definitions determine who is counted in each group.",
        "why_it_matters": "A headline unemployment rate does not describe everyone who wants more work. Read it with measures of participation, employment and hours, and check the reference period (the days or weeks people were asked about), the population covered, survey design and definitions before comparing places or years.",
        "field_context": "In Nigerian economic analysis, the NBS Labour Force Survey reports employment, unemployment, participation, hours and other job characteristics. Its methodology and questionnaire show how respondents were classified. International standards are updated over time, so check whether the survey uses the relevant standard instead of assuming every country counts work in the same way.",
        "contextual_use": "For official-statistics analysis, use this item when the question concerns who is working, looking for work, available to start, or working fewer hours than they want. For a Nigerian result, check the NBS survey's population coverage, interview period, question wording and sampling notes first. Compare like with like, and use more than the unemployment rate when the question concerns unmet need for work or job conditions.",
        "learner_output": "A comparison table or short policy note naming the survey, population and reference period; defining each reported indicator in plain words; comparing only compatible groups or years; and explaining what the figures cannot establish about job quality or people's reasons for being out of work.",
        "limitations": [
            "An international definition is not proof that a national survey has implemented it; check the survey's own documentation.",
            "Unemployment, by itself, does not count every person who wants more hours or has another unmet need for work.",
            "Differences in age coverage, questions, survey timing or sampling can make headline rates unsuitable for direct comparison.",
        ],
        "prerequisites": [
            "Basic ideas about jobs, pay, working hours and the people a survey is intended to represent.",
            "Ability to read a survey table and distinguish a percentage of the working-age population from a percentage of the labour force.",
            "Basic awareness that a household survey uses a sample and that survey weights adjust results to better represent the population.",
        ],
        "valid_alternatives": [
            "Administrative records, such as registrations or benefit claims, can answer questions about people who appear in that system; they do not automatically cover everyone working or seeking work.",
            "Firm or worker records can answer a defined workplace or employee question when access and coverage are suitable; they do not replace a population labour-force survey.",
        ],
        "complements": [
            "Informality, earnings and hours measures add details about the type and amount of work; they answer different questions from whether someone is employed.",
            "Compare NBS definitions with ILO recommendations only after checking the survey's actual methodology and period.",
        ],
    },
    NATIONAL_ACCOUNTS: {
        "label": "Understand how a country's production, income and spending are counted",
        "meaning": "National accounts are connected tables that describe production, income and spending across an economy. Gross domestic product (GDP) summarizes production within a country: one way to calculate it is to add the value each producer adds after subtracting goods and services it used from other producers. Related totals show the economy from income and spending sides.",
        "plain_language_meaning": "National accounts are connected tables that describe production, income and spending across an economy. Gross domestic product (GDP) summarizes production within a country: one way to calculate it is to add the value each producer adds after subtracting goods and services it used from other producers. Related totals show the economy from income and spending sides.",
        "why_it_matters": "When reading GDP or a sector figure, check whether values use prices from that year or have been adjusted to remove price changes, which activities are included, and which version of the data is being used. These details affect whether a change reflects more production, higher prices, a revised method or a revised source.",
        "field_context": "For Nigerian GDP analysis, use the method stated for the NBS series being studied. The NBS methodology page describes a series using the 2008 System of National Accounts, the international framework for compiling economy-wide accounts. The UN adopted the 2025 SNA as the newer international standard, but that does not mean Nigeria's published series has already moved to it.",
        "contextual_use": "For sector and policy analysis, use national accounts when the question concerns the size or change of the whole economy or a production sector. Before comparing GDP, check the NBS release notes for the method, price basis, covered activities and revisions. Use labour or household data when the question is specifically about people's jobs, income or living conditions; GDP alone cannot answer those questions.",
        "learner_output": "A short explanation of a GDP or sector trend that identifies the statistical release and accounting method, states whether price changes have been removed, notes any coverage or revision limits, and avoids treating GDP as a direct measure of how well households are doing.",
        "limitations": [
            "GDP measures economic production under stated accounting rules; it does not show how income is shared or whether people's wellbeing improved.",
            "Current-price totals include price changes; constant-price totals adjust for them, but the result still depends on the published method and reference period.",
            "A new international standard does not mean that every country's data have been updated to it. Follow the method attached to the series you use.",
        ],
        "prerequisites": [
            "Basic ideas about production, income, spending and prices.",
            "Ability to read a statistical release and find its source, period, revisions and methods notes.",
            "Basic understanding that a price rise can increase money totals even when the amount produced does not rise.",
        ],
        "valid_alternatives": [
            "Use a cited official summary when you need the published result but do not need to reconstruct how the accounts were compiled.",
            "Use household or firm data for a question about a specific group or business. These data can explain experiences hidden by economy-wide totals, but they do not replace GDP accounts.",
            "Production, income and spending calculations are different views of the same national-accounts framework when the data are complete and consistent; they are not unrelated measures of economic activity.",
        ],
        "complements": [
            "Price indices help separate changes in the amount produced from changes in prices; state which series and adjustment you used.",
            "Labour-force and household surveys describe jobs and living conditions that GDP totals do not show on their own.",
        ],
    },
    PUBLIC_FINANCE: {
        "label": "Read government revenue, spending and debt statistics",
        "meaning": "Public-finance statistics organize money received by government, resources it uses, borrowing, and what it owes or owns. They also state which public institutions are included. A shared framework such as the IMF's Government Finance Statistics Manual (GFSM) gives common categories so analysts can interpret fiscal tables more consistently.",
        "plain_language_meaning": "Public-finance statistics organize money received by government, resources it uses, borrowing, and what it owes or owns. They also state which public institutions are included. A shared framework such as the IMF's Government Finance Statistics Manual (GFSM) gives common categories so analysts can interpret fiscal tables more consistently.",
        "why_it_matters": "When reading a fiscal table, identify which level of government it covers, the period, and when transactions are recorded. On a cash basis, a payment is recorded when money is received or paid; on an accrual basis, it is recorded when the economic activity or obligation occurs. Those choices can change how totals line up across reports.",
        "field_context": "In economic and policy analysis, these statistics help describe tax collection, public spending, borrowing and debt. GFSM 2014 is the IMF's current published framework and is being updated; its categories support consistent analysis, but a country or dataset may use different coverage or timing rules. Read the notes for the particular budget or statistical series.",
        "contextual_use": "For official-statistics and policy analysis, use this item to examine how much government receives, spends or borrows and how those totals change. State whether the data cover federal, state, local or broader public institutions, and whether records are cash-based or accrual-based. Distinguish approved budget plans from recorded results; a deficit or debt total alone does not show what caused it or whether a policy worked.",
        "learner_output": "A short fiscal-data note identifying the source, government bodies covered, reporting period, recording basis and categories; explaining a selected revenue, spending, balance or debt measure; and stating what the total does not reveal about policy effects or service quality.",
        "limitations": [
            "A deficit or debt figure depends on which government bodies, transactions and time period are included; it is not comparable until those boundaries match.",
            "Budget documents usually describe what government plans or authorizes; they are not automatically records of what was collected or spent.",
            "GFSM 2014 is being updated, and national practices differ. Check the framework and methods stated for each dataset rather than assuming a label guarantees full implementation.",
        ],
        "prerequisites": [
            "Basic ideas about taxes, public spending, borrowing and debt.",
            "Ability to read a budget or statistical table and identify its period and institutional coverage.",
            "A basic distinction between a plan, a payment, a recorded expense and an amount still owed.",
        ],
        "valid_alternatives": [
            "Use budget documents to study intended allocations and policy priorities; compare them with recorded results before describing actual spending.",
            "Use a public-debt table when the question is specifically about what government owes; it does not provide the full picture of revenue and spending.",
            "Use national accounts for economy-wide production and income questions; use fiscal statistics for more detailed questions about government finances.",
        ],
        "complements": [
            "National accounts place government activity within the wider economy, but do not replace detailed fiscal tables.",
            "Budget execution and audit records can help explain why planned allocations differ from collected revenue or recorded spending; they are separate evidence sources.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    DISTRIBUTION: ["src:d078-world-bank-poverty-inequality-handbook"],
    LABOUR: ["src:d078-ilo-21st-icls-work-employment-2023", "src:d078-nbs-nlfs-methodology-2024"],
    NATIONAL_ACCOUNTS: ["src:d078-unsd-system-national-accounts-2025", "src:d078-nbs-gdp-methodology"],
    PUBLIC_FINANCE: ["src:d078-imf-gfsm-2014-and-update"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-econ-distribution-development-and-welfare|{DISTRIBUTION}": "Use this item to describe who receives income or consumption, who falls below a defined poverty line, or how outcomes differ across groups. Choose measures that match the question and report the population and data source. A single poverty or inequality index cannot explain why the pattern arose or describe every part of wellbeing.",
    f"area-task:d078-econ-official-statistics-sector-and-policy-analysis|{LABOUR}": "Use labour statistics to compare who is working, looking and available for work, or seeking more hours. Name the survey, population and period, and check its definitions and sample notes before comparing groups or years. An unemployment rate alone does not describe every unmet need for work or the quality of jobs.",
    f"area-task:d078-econ-official-statistics-sector-and-policy-analysis|{NATIONAL_ACCOUNTS}": "Use national accounts when the question concerns gross domestic product (GDP), a standard total for production in a country, or one production sector. Check the release's method, whether price changes have been removed, covered activities and revisions. Nigeria's National Bureau of Statistics states the method for each series; the UN's 2025 System of National Accounts, an updated international accounting framework, does not mean Nigeria's published series has adopted it.",
    f"area-task:d078-econ-official-statistics-sector-and-policy-analysis|{PUBLIC_FINANCE}": "Use fiscal statistics to study government revenue, spending, balances or debt. State which public institutions are covered, the reporting period and whether entries are recorded when money moves or when an obligation occurs. Keep planned budget allocations separate from recorded results, and do not treat a balance or debt figure alone as evidence that a policy succeeded.",
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    source_ids = {source_id for refs in SOURCE_IDS_BY_ITEM.values() for source_id in refs}
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        for field in fields:
            node.pop(field, None)
        for name in ("evidence", "source_references"):
            if isinstance(node.get(name), list):
                node[name] = [ref for ref in node[name] if not (isinstance(ref, dict) and ref.get("id") in source_ids)]
        for ctx in node.get("area_task_contexts", []) or []:
            if f"{ctx.get('task_family_id')}|{node_id}" in TASK_EXPLANATIONS:
                ctx.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    changed_pairs = set(TASK_EXPLANATIONS)
    for edge in view["edges"]:
        if f"{edge.get('source')}|{edge.get('target')}" in changed_pairs:
            edge.pop("explanation", None)
    return digest(view)


def write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.replace(temp, path)
    except Exception:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    missing = set(COPY) - set(nodes)
    if missing:
        raise ValueError(f"Missing nodes: {sorted(missing)}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        if source_id in registry and registry[source_id] != source:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:economics-applied-analysis":
            raise AssertionError(f"Unexpected area ownership: {node_id} -> {node.get('area_id')}")
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [{"id": sid, "title": registry[sid]["title"], "url": registry[sid]["url"], "locator": registry[sid]["locator"], "source_role": "area_item_evidence"} for sid in SOURCE_IDS_BY_ITEM[node_id]]
        for name in ("evidence", "source_references"):
            collection = node.setdefault(name, [])
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if not any((current.get("id"), current.get("url"), current.get("locator")) == key for current in collection if isinstance(current, dict)):
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "area_id": node["area_id"], "fields_before": before_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": SOURCE_IDS_BY_ITEM[node_id]})

    task_rows = []
    embedded_rows = []
    seen = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if edge.get("relationship") == "task_has_area_learning_item" and pair in TASK_EXPLANATIONS:
            task_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": edge.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
            edge["explanation"] = TASK_EXPLANATIONS[pair]
            seen.add(pair)
    if seen != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Task edges missing or duplicated: {sorted(set(TASK_EXPLANATIONS) - seen)}")
    for node_id in COPY:
        for ctx in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{ctx.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                embedded_rows.append({"node_id": node_id, "task_family_id": ctx["task_family_id"], "old_explanation": ctx.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
                ctx["explanation"] = TASK_EXPLANATIONS[pair]
    if len(task_rows) != 4 or len(embedded_rows) != 4:
        raise AssertionError(f"Expected four task edges and contexts; got {len(task_rows)} and {len(embedded_rows)}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside copy/source/task-explanation scope changed")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_explanation_only_batch",
        "scope": "Four existing selectable Economics official-statistics area items, their four existing task links and embedded task contexts. No graph membership, ownership, requirement lane, alternatives topology or sequence changed.",
        "source_search": {
            "queries": [
                "World Bank Handbook on Poverty and Inequality: poverty and inequality measures, populations and survey evidence",
                "ILO 21st ICLS 2023 amended work/employment/labour-underutilization resolution and NBS Nigeria Labour Force Survey methodology catalogue",
                "United Nations Statistics Division 2025 SNA adoption and NBS Nigeria GDP methodology",
                "IMF GFSM 2014 framework, cash/accrual recording, coverage and current update timeline",
            ],
            "source_ids": list(SOURCES),
            "limits": "International standards do not prove national implementation. The NBS pages describe the specific published methods/releases located, and analysts must recheck the metadata attached to the exact series they use. No indicator alone explains causes or captures all welfare or policy effects.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(task_rows), "embedded_task_contexts_rewritten": len(embedded_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "task_edges": task_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection, rendered first-use checks and learner comprehension remain open.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair — Batch 10",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Economics area items about income and poverty distributions, labour-market measurement, national accounts, and government finance statistics. The copy now defines terms such as consumption, survey weights, GDP/value added, current versus constant prices, and cash versus accrual recording in place. Each item distinguishes the question it answers from nearby measures and explains limitations in plain language.",
        "",
        "Rewrote four existing task-edge explanations and their four embedded contexts to explain why the item helps with that particular task. IDs, ownership, visibility, selection, requirement lane, alternatives topology, route membership and sequence were preserved.",
        "",
        "## Sources checked",
        "",
        "- [World Bank, Handbook on Poverty and Inequality](https://documents.worldbank.org/en/publication/documents-reports/documentdetail/488081468157174849) — foundational poverty and distribution measurement; its age is recorded as a limit.",
        "- [ILO 21st ICLS resolution](https://www.ilo.org/resource/resolution-concerning-statistics-work-employment-and-labour) — 2023 amendments to international work and labour-statistics standards.",
        "- [NBS Nigeria Labour Force Survey catalogue](https://microdata.nigerianstat.gov.ng/index.php/catalog/152/related-materials) — survey-specific questionnaire, scope, sample design and methodology documentation.",
        "- [United Nations Statistics Division, 2025 SNA](https://unstats.un.org/unsd/econstats/national-accounts/sna2025) — international adoption and the role of integrated national accounts.",
        "- [NBS Nigeria GDP Methodology](https://nigerianstat.gov.ng/page/gdp-methodology) — published Nigeria-series method states 2008 SNA and describes the GDP production approach and price series.",
        "- [IMF Government Finance Statistics Manual](https://www.imf.org/en/data/statistics/government-finance-statistics-manual) and [GFSM manuals](https://www.imf.org/en/data/statistics/government-finance-statistics-manual/gfs) — GFSM 2014 and its update status; [IMF explanation of GFS](https://www.imf.org/external/pubs/ft/gfs/manual/aboutgfs.htm) — fiscal categories and cash/accrual recording.",
        "",
        "## Validation",
        "",
        f"- Four item nodes, four task links, four embedded contexts and {len(SOURCES)} source records updated or added.",
        "- Protected-field hash matched; graph JSON and gzip round-trip matched.",
        "- Runtime projection, rendered desktop/mobile review and learner comprehension remain open.",
        "",
        f"Before/after copy and edge values are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(task_rows), "contexts": len(embedded_rows), "sources": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()

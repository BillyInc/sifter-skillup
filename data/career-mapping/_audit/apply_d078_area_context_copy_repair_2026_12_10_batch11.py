"""Clarify reproducible-research and time-series Economics copy and links."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH11.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH11.md"
AS_OF = "2026-12-10"

REPRO = "area_enrichment_item:d078-econ-reproducible-research"
TIME_SERIES = "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting"
ECONOMETRICS = "area_enrichment_item:d078-econ-applied-econometrics"
MICRODATA = "area_enrichment_item:d078-econ-nigeria-microdata"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-aea-data-code-policy-2026": {
        "title": "Data and Code Availability Policy",
        "publisher": "American Economic Association",
        "url": "https://www.aeaweb.org/journals/data/data-code-policy/",
        "locator": "Policy adopted February 2026: data, code and computational details should support replication; source data, access conditions, code, metadata and restricted-data exceptions must be documented.",
        "supports": "Explaining what a usable economics analysis package records and why lawful access restrictions must be disclosed rather than bypassed by publishing protected data.",
        "limits": "This is a journal policy, not a universal legal standard; its specific requirements apply to AEA submissions.",
        "accessed": AS_OF,
    },
    "src:d078-world-bank-dime-reproducible-research": {
        "title": "Reproducible Research",
        "publisher": "World Bank DIME Wiki, Development Impact Evaluation",
        "url": "https://dimewiki.worldbank.org/Reproducible_Research",
        "locator": "Guidance identifies data documentation, data publication, code publication and output publication as elements of reproducible research, while noting limits on reproducing experimental conditions.",
        "supports": "Describing a reproducibility package as records and materials that let another analyst inspect and rerun the computational steps.",
        "limits": "World Bank DIME guidance is written for impact-evaluation research; local ethical, contractual and legal limits still govern data access and sharing.",
        "accessed": AS_OF,
    },
    "src:d078-fpp3-forecasting-3e": {
        "title": "Forecasting: Principles and Practice, third edition",
        "publisher": "OTexts; Rob J. Hyndman and George Athanasopoulos, Monash University",
        "url": "https://otexts.com/fpp3/",
        "locator": "Free online undergraduate/MBA text with chapters on time-series graphics, features, forecasting, ARIMA, evaluation and practical forecasting issues; modified 5 December 2026.",
        "supports": "Explaining ordered time-series observations, trend/seasonal patterns, baseline comparisons, forecast evaluation and uncertainty at an accessible level.",
        "limits": "An instructional text does not determine the right model for a particular Nigerian economic series or validate a forecast without out-of-sample evaluation.",
        "accessed": AS_OF,
    },
    "src:d078-statsmodels-arima-tutorial": {
        "title": "Autoregressive Integrated Moving Average (ARIMA) Tutorial",
        "publisher": "statsmodels documentation",
        "url": "https://www.statsmodels.org/stable/examples/notebooks/generated/autoregressive_integrated_moving_average.html",
        "locator": "Official tutorial estimates ARIMA on quarterly macroeconomic data; describes past-value and past-error components, date indexing, model checking and forecasting.",
        "supports": "Describing statsmodels as a Python software library for fitting and inspecting time-series models, and ARIMA as a model using a series' history and past forecast errors.",
        "limits": "Software implementation does not choose a valid economic model, make data revisions disappear, or prove causal effects.",
        "accessed": AS_OF,
    },
    "src:d078-eviews-time-series-tutorial": {
        "title": "Time Series Estimation tutorial",
        "publisher": "EViews",
        "url": "https://www.eviews.com/Learning/timeseries.html",
        "locator": "Official tutorial covers date/frequency handling, lags, trends and seasonality, serial-correlation checks, ARMA/ARIMA estimation and forecasting.",
        "supports": "Describing the EViews workflow and the kinds of time-series analysis supported by its software.",
        "limits": "The software's commands do not determine whether a specification fits a research question or whether the forecast is reliable.",
        "accessed": AS_OF,
    },
    "src:d078-stata-time-series": {
        "title": "Time series",
        "publisher": "StataCorp",
        "url": "https://www.stata.com/features/time-series/",
        "locator": "Official feature documentation lists dated-series handling, ARIMA, seasonal models, forecasting, prediction intervals and other time-series methods.",
        "supports": "Describing Stata's software support for fitting and checking time-series models and producing forecasts with uncertainty ranges.",
        "limits": "Feature availability does not establish that a model or comparison is suitable for a specific dataset.",
        "accessed": AS_OF,
    },
    "src:d078-r-arima-documentation": {
        "title": "ARIMA Modelling of Time Series",
        "publisher": "R Project for Statistical Computing",
        "url": "https://stat.ethz.ch/R-manual/R-devel/library/stats/html/arima0.html",
        "locator": "R stats reference documents fitting ARIMA models to a univariate time series and forecasting from the fitted model.",
        "supports": "Describing an R route for code-based ARIMA analysis and forecasting.",
        "limits": "The function documentation describes software behavior, not the assumptions or evidence needed for a valid forecast.",
        "accessed": AS_OF,
    },
    "src:d078-imf-nowcasting-2025": {
        "title": "Parameter Proliferation in Nowcasting: Issues and Approaches",
        "publisher": "International Monetary Fund, Working Paper 25/217",
        "url": "https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025217-source-pdf.pdf",
        "locator": "Introduction defines nowcasting as estimating a current or very recent state before official data arrive, using partially available higher-frequency information; it notes later revisions and increasing forecast uncertainty with longer horizons.",
        "supports": "Defining nowcasting and explaining why timely indicators, revisions, model complexity and uncertainty matter in macroeconomic forecasting.",
        "limits": "A working paper demonstrates issues and methods using China real GDP; its estimates are not Nigerian forecasts and working-paper findings are not IMF policy.",
        "accessed": AS_OF,
    },
    "src:d078-cbn-statistics-time-series-database": {
        "title": "CBN Statistics Database",
        "publisher": "Central Bank of Nigeria",
        "url": "https://statistics.cbn.gov.ng/shop",
        "locator": "Official database describes time-series data in monetary and financial, external, fiscal and real sectors, including macroeconomic indicators and sector statistics.",
        "supports": "Showing a Nigerian source of ordered official economic series that can be considered for time-series analysis after checking definitions, frequency, revisions and coverage.",
        "limits": "A database listing is not a guarantee that every series is complete, current or comparable; inspect metadata and the release notes for each indicator.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    REPRO: {
        "label": "Save enough detail for someone else to rerun your analysis",
        "meaning": "Reproducible research keeps a clear record of where data came from, how they were changed, and which code and software produced each result. Another researcher with lawful access can follow the instructions and rerun the steps to see whether the same tables or figures are produced. Re-running a calculation does not prove that the measures, study design or conclusion are correct.",
        "plain_language_meaning": "Reproducible research keeps a clear record of where data came from, how they were changed, and which code and software produced each result. Another researcher with lawful access can follow the instructions and rerun the steps to see whether the same tables or figures are produced. Re-running a calculation does not prove that the measures, study design or conclusion are correct.",
        "why_it_matters": "For an economic analysis, record each data source and change; describe what each column means; keep the code and software versions; and write instructions for making the tables again. A replication package is the set of data or access instructions, code, notes and supporting files needed to repeat those steps. It should respect privacy, licences and data agreements.",
        "field_context": "Economics journals and research organizations often ask authors to share enough material for an independent check. The American Economic Association's policy allows exceptions for restricted data: authors must explain the access limits and provide code and other permitted materials. That does not mean confidential records should be placed in a public folder.",
        "contextual_use": "For building and analyzing economic evidence, use this item when results need to be checked, updated or handed to another researcher. Keep source and change notes, a data dictionary (what each column means), analysis code, software-version details and plain instructions for reproducing key tables. If records are restricted, state who may access them and how; do not publish data you are not allowed to share.",
        "learner_output": "A small analysis package with data sources or lawful access instructions, a data dictionary, clean code, software-version notes, a README (a guide to the files and steps), reproduced tables or figures, and a note on privacy and sharing limits.",
        "limitations": [
            "Reproducing the same calculation does not show that the data, model, causal claim or interpretation is correct.",
            "Restricted or licensed records may not be shared publicly; document the access conditions and follow the agreement.",
            "A different software version or missing input can change results, so record the working environment and any later corrections.",
        ],
        "prerequisites": [
            "A saved analysis with organized input data and code or clearly recorded analysis steps.",
            "Basic file organization and the ability to describe how a source table was changed before analysis.",
            "Awareness that privacy rules, licences and data-use agreements can limit access or sharing.",
        ],
        "valid_alternatives": [
            "Use an open package when the data and code may lawfully be shared; include a guide that lets another researcher rerun the main steps.",
            "Use a restricted-data package when records cannot be public: share permitted code and documentation, preserve the data securely, and explain how an authorized researcher can apply for access.",
            "Follow the journal, funder or institution's specified archive and checklist; requirements differ, but source records, methods and access limits should remain clear.",
        ],
        "complements": [
            "Version control keeps a dated history of code changes so an analyst can see what changed and when.",
            "A data-management plan records how information is collected, stored, protected and shared across a project.",
        ],
    },
    TIME_SERIES: {
        "label": "Study economic changes over time and estimate what may happen next",
        "meaning": "Time-series analysis studies repeated measurements placed in time order, such as monthly prices or quarterly production. The order matters: nearby values may be related, and the pattern may rise, fall or repeat at similar times. A forecast uses information available at a stated date to estimate a later value. It is a conditional estimate, not a promise or a claim about what caused a change.",
        "plain_language_meaning": "Time-series analysis studies repeated measurements placed in time order, such as monthly prices or quarterly production. The order matters: nearby values may be related, and the pattern may rise, fall or repeat at similar times. A forecast uses information available at a stated date to estimate a later value. It is a conditional estimate, not a promise or a claim about what caused a change.",
        "why_it_matters": "Forecasting estimates a future value; nowcasting estimates the current or very recent value before official figures are released. Compare either estimate with a simple reference, such as the last observed value, and check it against later real results. Show a range of plausible values as well as the central estimate, because forecasts become less certain further into the future.",
        "field_context": "Economists use ordered data to describe and forecast prices, output, employment and financial indicators. Nigeria's Central Bank Statistics Database lists economic series across several sectors. Check each series' definitions, frequency (how often it is recorded), release date and revisions. A data vintage means the version available at the time the forecast was made; saving it helps a fair later check.",
        "contextual_use": "Use this item when you need to estimate a future value or current conditions before official figures arrive. Keep measurements in date order, describe longer-term movement and repeating patterns, then compare a time-based model with a simple reference. Check it on later dates, say how far ahead it predicts, and show a range of plausible values. A current estimate before release is a nowcast.",
        "learner_output": "A chart or table showing the observed history, simple reference forecast and selected model forecast; the period and data version used; a check against later observations; a range showing uncertainty; and a short note about assumptions and limits.",
        "limitations": [
            "A sudden policy change, crisis, data revision or change in measurement can make a past pattern a poor guide to the future.",
            "A forecast range describes uncertainty under the model and available data; it cannot include every possible shock.",
            "A forecast says what may happen under the stated model, not what caused a change or what a policy will achieve.",
        ],
        "prerequisites": [
            "Basic charts, averages and the ability to read dates and values in order.",
            "Know whether the measure is recorded monthly, quarterly or yearly and what each value represents.",
            "Basic regression and model-checking knowledge; reserve later dates for checking forecasts rather than randomly mixing past and future records.",
        ],
        "valid_alternatives": [
            "A simple reference forecast carries forward the latest value or repeats the last seasonal pattern; use it to see whether a complex model adds value.",
            "ARIMA is a forecasting method for one ordered measure. It uses earlier values and earlier forecast errors to estimate a later value; it is one option, not a universal solution.",
            "A model using several economic indicators can help when those indicators are relevant and available at forecast time; align their dates and avoid using information that would not yet have been released.",
            "Machine-learning forecasts can model complex patterns when enough suitable data are available; test them on later periods and against simpler forecasts before using them.",
        ],
        "complements": [
            "Nowcasting uses partial, faster-arriving indicators to estimate the present before a complete official release; label it separately from a future forecast.",
            "Applied econometrics helps learners fit and check statistical relationships; a good forecast may use those skills, but prediction alone does not establish cause and effect.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    REPRO: ["src:d078-aea-data-code-policy-2026", "src:d078-world-bank-dime-reproducible-research"],
    TIME_SERIES: [
        "src:d078-fpp3-forecasting-3e",
        "src:d078-statsmodels-arima-tutorial",
        "src:d078-eviews-time-series-tutorial",
        "src:d078-stata-time-series",
        "src:d078-r-arima-documentation",
        "src:d078-imf-nowcasting-2025",
        "src:d078-cbn-statistics-time-series-database",
    ],
}

EDGE_EXPLANATIONS: dict[str, dict[str, str]] = {
    f"area-task:d078-econ-construct-and-analyze-data|{REPRO}": {
        "relationship": "task_has_area_learning_item",
        "text": "For building and analyzing economic evidence, use this option when another researcher needs to check or update your result. Record data sources, changes, code, software versions and steps for recreating the main tables. If the data cannot be shared, state why and how authorized access works; do not publish restricted records.",
    },
    f"area-task:econ-03|{TIME_SERIES}": {
        "relationship": "task_has_area_learning_item",
        "text": "Use this item when you need to estimate a future value or the current period before official figures arrive. Keep past observations in date order, compare the model with a simple reference forecast, and test on later dates. State the forecast horizon and uncertainty range; neither a forecast nor a nowcast explains what caused the outcome.",
    },
    f"{TIME_SERIES}|{ECONOMETRICS}": {
        "relationship": "builds_on",
        "text": "The learning path places basic applied econometrics first: it teaches how to fit and check statistical relationships. Time-series work adds the fact that measurements arrive in date order and may be related to earlier values. This optional prerequisite applies to the time-series specialization; it does not block other Economics learning.",
    },
    f"{MICRODATA}|{TIME_SERIES}": {
        "relationship": "supports",
        "text": "Use NBS survey microdata when comparable survey rounds measure the same economic indicator; check their dates, questions, population and sampling notes, and whether the same households are followed. The CBN Statistics Database provides ordered official series across economic sectors. Either source can support a time analysis only when its definitions, frequency and coverage fit the question.",
    },
    f"{TIME_SERIES}|domain-item:d078-eviews-tool": {
        "relationship": "tool_for",
        "text": "Use EViews when you want a desktop workflow for dating a series, adding past-value terms, modeling seasonal patterns, fitting models that use past values and earlier errors, checking leftover errors and producing forecasts. Its commands help run the analysis; compare forecasts with later observations to judge how well they worked.",
    },
    f"domain-item:d078-statsmodels|{TIME_SERIES}": {
        "relationship": "tool_for",
        "text": "Statsmodels is a Python library for statistical analysis. Use it when you want code to fit and inspect a time-series model such as ARIMA, which uses earlier values and earlier forecast errors. Save the code, data dates and software version so the analysis can be repeated; the library does not select a valid model for you.",
    },
    f"domain-item:stata-quantitative-social-science-workflow|{TIME_SERIES}": {
        "relationship": "tool_for",
        "text": "Use Stata's time-series commands to graph dated observations, estimate models such as ARIMA (based on earlier values and forecast errors), check diagnostics and produce forecasts with uncertainty ranges. Choose it when its workflow fits your data and study; still test predictions on later dates and explain the model's limits.",
    },
    f"domain-item:r-statistical-computing|{TIME_SERIES}": {
        "relationship": "tool_for",
        "text": "Use R for a code-based time-series workflow when you need to document and rerun data preparation, charts, model fitting and forecast checks. R's stats package includes ARIMA modeling, and the open Forecasting: Principles and Practice text teaches a broader forecasting workflow. Record package versions and compare results with a simple reference forecast.",
    },
    f"domain-item:d078-python|{TIME_SERIES}": {
        "relationship": "tool_for",
        "text": "Use Python to write a repeatable script for preparing dated economic data, making charts and running a chosen forecasting library such as statsmodels. Python is the programming language; the model and forecasting method are chosen separately. Keep the data version and code, then check the forecast against later observations.",
    },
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
            if f"{ctx.get('task_family_id')}|{node_id}" in EDGE_EXPLANATIONS:
                ctx.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    for edge in view["edges"]:
        if f"{edge.get('source')}|{edge.get('target')}" in EDGE_EXPLANATIONS:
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
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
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

    edge_rows = []
    edge_seen = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair not in EDGE_EXPLANATIONS:
            continue
        wanted = EDGE_EXPLANATIONS[pair]
        if edge.get("relationship") != wanted["relationship"]:
            raise AssertionError(f"Unexpected relationship type: {pair} -> {edge.get('relationship')}")
        edge_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": edge.get("explanation"), "new_explanation": wanted["text"]})
        edge["explanation"] = wanted["text"]
        edge_seen.add(pair)
    if edge_seen != set(EDGE_EXPLANATIONS):
        raise AssertionError(f"Expected relationship edges missing: {sorted(set(EDGE_EXPLANATIONS) - edge_seen)}")

    embedded_rows = []
    for node_id in COPY:
        for ctx in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{ctx.get('task_family_id')}|{node_id}"
            if pair in EDGE_EXPLANATIONS:
                embedded_rows.append({"node_id": node_id, "task_family_id": ctx["task_family_id"], "old_explanation": ctx.get("explanation"), "new_explanation": EDGE_EXPLANATIONS[pair]["text"]})
                ctx["explanation"] = EDGE_EXPLANATIONS[pair]["text"]
    if len(embedded_rows) != 2:
        raise AssertionError(f"Expected two task contexts, got {len(embedded_rows)}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside copy/source/relationship-explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_explanation_only_batch",
        "scope": "Two existing selectable Economics area items, their existing task/sequence/support/tool relationships and two nested task contexts. No graph membership, ownership, requirement lane, route, edge topology or sequence changed.",
        "source_search": {
            "queries": [
                "AEA 2026 data and code availability policy and World Bank DIME reproducible research guidance",
                "Forecasting Principles and Practice third edition time-series patterns, forecast comparison and evaluation",
                "Official statsmodels, EViews, Stata and R time-series documentation for ARIMA and forecast workflows",
                "IMF working paper defining nowcasting and explaining real-time data revisions and forecast uncertainty",
                "Central Bank of Nigeria official Statistics Database time-series sectors and indicators",
            ],
            "source_ids": list(SOURCES),
            "limits": "Journal and organizational reproducibility policies are not universal legal rules. Public documentation does not authorize sharing restricted data. Software documentation describes features rather than validating a forecast. IMF working-paper examples are not Nigerian forecasts. Model choice and accuracy must be checked against the exact series and information available at forecast time.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "relationship_explanations_rewritten": len(edge_rows), "task_edge_explanations_rewritten": 2, "embedded_task_contexts_rewritten": len(embedded_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "task_edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection, rendered first-use checks and learner comprehension remain open.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 11",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote two selectable Economics area items: reproducible research and time-series analysis/forecasting. The first now explains what another researcher must be able to rerun, distinguishes repeatable computation from correct evidence, and makes privacy and restricted-data handling explicit. The second defines time-series data, forecasts, nowcasts, repeated patterns, data versions and uncertainty in plain language.",
        "",
        "Nine existing relationship explanations were made specific: two task links, the existing applied-econometrics prerequisite, the microdata-support link, and separate links to EViews, statsmodels, Stata, R and Python. The two task contexts were also updated. This explains tool differences and use without changing tools, ownership, items, requirement lanes, relationships, routes or sequence.",
        "",
        "## Sources checked",
        "",
        "- [AEA Data and Code Availability Policy](https://www.aeaweb.org/journals/data/data-code-policy/) — current economics journal policy and restricted-data handling.",
        "- [World Bank DIME Reproducible Research](https://dimewiki.worldbank.org/Reproducible_Research) — data documentation, code and output components.",
        "- [Forecasting: Principles and Practice, 3rd ed.](https://otexts.com/fpp3/) — accessible forecasting foundations and evaluation.",
        "- [statsmodels ARIMA tutorial](https://www.statsmodels.org/stable/examples/notebooks/generated/autoregressive_integrated_moving_average.html), [EViews time-series tutorial](https://www.eviews.com/Learning/timeseries.html), [Stata time-series features](https://www.stata.com/features/time-series/), and [R ARIMA documentation](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/arima0.html) — software-specific capabilities and limits.",
        "- [IMF nowcasting working paper](https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025217-source-pdf.pdf) — current-period estimates, data release delays/revisions and horizon uncertainty; its China example is not a Nigeria forecast.",
        "- [Central Bank of Nigeria Statistics Database](https://statistics.cbn.gov.ng/shop) — official economic time-series availability by sector.",
        "",
        "## Validation",
        "",
        f"- Two item nodes, {len(edge_rows)} relationships, two task contexts and {len(SOURCES)} source records updated or added.",
        "- Protected-field hash matched; graph JSON and gzip round-trip matched.",
        "- Runtime projection, rendered desktop/mobile review and learner comprehension remain open.",
        "",
        f"Before/after copy and relationship values are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "relationships": len(edge_rows), "task_contexts": len(embedded_rows), "sources": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()

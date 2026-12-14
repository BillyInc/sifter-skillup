"""Clarify four Economics area items and their existing task/sequence links."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH9.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH9.md"
AS_OF = "2026-12-10"

ABM = "area_enrichment_item:d078-econ-agent-based-modeling"
ECONOMETRICS = "area_enrichment_item:d078-econ-applied-econometrics"
EVALUATION = "area_enrichment_item:d078-econ-causal-evaluation"
CAUSAL_ML = "area_enrichment_item:d078-econ-causal-ml"
CASEVO = "domain-item:d078-casevo-tool"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-mesa-abm-docs-2026": {
        "title": "Mesa: Agent-based modeling in Python",
        "publisher": "Mesa documentation",
        "url": "https://mesa.readthedocs.io/stable/",
        "locator": "Overview: Mesa is a Python agent-based modeling framework with model and agent components, visualization, data collection and analysis tools.",
        "supports": "Distinguishing the ABM method from Mesa software and describing what the framework helps implement and collect.",
        "limits": "Software documentation does not validate an economic model, its rules, empirical fit or policy claims.",
        "accessed": AS_OF,
    },
    "src:d078-casevo-preprint-2024": {
        "title": "Casevo: A Cognitive Agents and Social Evolution Simulator",
        "publisher": "arXiv preprint",
        "url": "https://arxiv.org/abs/2412.19498",
        "locator": "Abstract: a multi-agent simulation framework integrating large language models for simulated social phenomena and decision-making; the paper demonstrates a U.S. 2020 midterm-election debate scenario.",
        "supports": "Describing Casevo as a research framework that integrates language models into agents and limiting claims to the paper's demonstrated simulation.",
        "limits": "A preprint and one demonstration do not establish that generated agents represent real populations or predict actual social behaviour.",
        "accessed": AS_OF,
    },
    "src:d078-aea-applied-econometrics-jep-2017": {
        "title": "The State of Applied Econometrics: Causality and Policy Evaluation",
        "publisher": "American Economic Association, Journal of Economic Perspectives",
        "url": "https://www.aeaweb.org/articles?id=10.1257/jep.31.2.3",
        "locator": "Athey and Imbens (2017), abstract: identification strategies, causal interpretation of regression, external validity, robustness and sensitivity analyses, and machine learning for causal effects.",
        "supports": "Distinguishing ordinary economic relationship estimates from causal claims and explaining why design assumptions and sensitivity checks matter.",
        "limits": "The article reviews applied-econometrics developments; it does not make every regression causal or every advanced method appropriate.",
        "accessed": AS_OF,
    },
    "src:d078-world-bank-impact-evaluation-2e": {
        "title": "Impact Evaluation in Practice, Second Edition",
        "publisher": "World Bank Group and Inter-American Development Bank",
        "url": "https://www.worldbank.org/en/programs/sief-trust-fund/publication/impact-evaluation-in-practice",
        "locator": "Chapters 3-8 cover counterfactuals, randomized assignment, instrumental variables, regression discontinuity, difference-in-differences and matching. The full text explains assumptions including similar pre-program trends for difference-in-differences and observed/unobserved selection limits for matching.",
        "supports": "Defining a counterfactual and explaining how common evaluation designs create comparisons and rely on different assumptions.",
        "limits": "A methods handbook does not select a valid design for a particular intervention; local data, ethics, implementation and assumptions still require review.",
        "accessed": AS_OF,
    },
    "src:d078-double-debiased-ml-econometrics-journal-2018": {
        "title": "Double/debiased machine learning for treatment and structural parameters",
        "publisher": "The Econometrics Journal, Oxford University Press",
        "url": "https://onlinelibrary.wiley.com/doi/10.1111/ectj.12097",
        "locator": "Chernozhukov et al. (2018), abstract: flexible statistical or machine-learning estimates can create regularization bias and overfitting; DML combines orthogonal scores with cross-fitting and illustrates treatment-effect applications under stated conditions.",
        "supports": "Describing double/debiased machine learning as a way to use flexible prediction models within a specified causal-estimation framework, including sample splitting/cross-fitting.",
        "limits": "The method does not create causal identification; its guarantees depend on the paper's conditions and a suitable research design.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    ABM: {
        "label": "Agent-based economic modelling: simulate decisions and interactions among households, firms or other actors",
        "meaning": "Agent-based modelling (ABM) represents people, firms or other actors separately in a computer simulation, a runnable simplified model of a process. The researcher gives each actor rules for decisions and interaction, then runs the model to see what group or market patterns those rules produce. The result shows what follows from the assumptions; it does not automatically show what happens in a real economy.",
        "plain_language_meaning": "Agent-based modelling (ABM) represents people, firms or other actors separately in a computer simulation, a runnable simplified model of a process. The researcher gives each actor rules for decisions and interaction, then runs the model to see what group or market patterns those rules produce. The result shows what follows from the assumptions; it does not automatically show what happens in a real economy.",
        "why_it_matters": "Use it when an economic question depends on separate households, businesses or institutions responding to one another—for example, exchange or how wealth is spread—and one average or equation would hide those interactions. Change plausible rules or starting values, such as how much each household initially owns, and compare repeated runs. These are scenarios from the model, not forecasts or measured policy effects.",
        "field_context": "For an economic model, state what each actor represents, what resources or information it has, how it chooses, and which other actors it can affect. Those are modeling choices, not direct observations of every real person's behaviour. Compare the resulting patterns with relevant evidence where possible and show which conclusions change when the rules change.",
        "contextual_use": "Use ABM for this task when a market or group pattern depends on interacting decisions. Model households, their resources and exchange rules, run repeated rounds, and compare how wealth is spread under different rules. Skip it when a summary of observed data or a simpler model written as equations answers the question.",
        "learner_output": "A small, documented simulation with a description of its actors and decision rules, starting values such as each household's initial resources, results from repeated runs, a comparison of alternative rules, and a note showing what the model cannot establish about real households or markets.",
        "limitations": [
            "Results depend on the actors, rules, starting values and interactions the researcher programmed; changing them can change the result.",
            "Repeated runs show how the model behaves under its rules. They do not by themselves measure uncertainty about a real policy effect or prove that actual households behave that way.",
            "A clear animation or detailed model is not evidence that its assumptions match the economy; compare the model with relevant data and explain remaining gaps.",
        ],
        "prerequisites": [
            "Basic economic ideas related to the question, such as resources, exchange, prices or incentives.",
            "A clear account of who or what the simulated actors represent and the evidence behind their decision rules.",
            "Basic Python programming for Mesa, or the equivalent skills for another justified platform; know that code is the instructions, while ABM is the modeling approach.",
        ],
        "valid_alternatives": [
            "Use an equation-based economic model when the mechanism can be described without representing many separately interacting actors.",
            "Use a spreadsheet scenario when there are only a few actors, steps and assumptions that can be checked by hand.",
            "Mesa is a Python framework for building ABMs, not a different research method. Casevo is a more specialized research framework using language-model agents; use it only when language-based agent decisions are central and its limits can be checked.",
        ],
        "complements": [
            "Mesa supplies reusable Python components for model actors, visualization and collecting model or actor results; the researcher still defines the economic question and rules.",
            "Sensitivity checks rerun a model after changing plausible rules or starting values, to show which findings depend on those choices.",
            "Casevo adds large language models (computer systems that generate text) to simulated agents. Its research paper demonstrates one debate scenario; it does not establish that generated agents reproduce real voters or predict election results.",
        ],
    },
    ECONOMETRICS: {
        "label": "Applied econometrics: estimate economic relationships and check what the results depend on",
        "meaning": "Econometrics uses statistical models—a mathematical summary of measured information—to study economic data such as prices, wages, employment or spending. It estimates how measured quantities relate while accounting for the factors included in the model. A relationship in observed data is an association; it does not by itself show that one quantity caused another.",
        "plain_language_meaning": "Econometrics uses statistical models—a mathematical summary of measured information—to study economic data such as prices, wages, employment or spending. It estimates how measured quantities relate while accounting for the factors included in the model. A relationship in observed data is an association; it does not by itself show that one quantity caused another.",
        "why_it_matters": "State the exact relationship or effect to estimate. Check model assumptions (conditions the calculation relies on) and diagnostic checks (patterns the model fails to explain). Repeat the analysis with reasonable data or model choices and report uncertainty (how precise the estimate is). A causal effect (a change attributed to a policy) also needs a study design that supports it.",
        "field_context": "In economics, the meaning of an estimate depends on how prices, income, employment or other quantities were measured and how the data were collected. Applied econometrics connects statistical analysis to economic questions; fitting a model to data does not by itself show cause and effect. Explain the population, period, measures and assumptions behind each result.",
        "contextual_use": "For building and analyzing economic evidence, first make a clear table of the relevant measures, then choose a statistical model that matches the question and data. For example, estimate how wages vary with education and experience, check whether the model leaves a systematic pattern unexplained, and compare reasonable model choices. Describe this as a relationship unless a separate study design justifies claiming that one factor caused another.",
        "learner_output": "A short analysis note that states the question, measures and period; gives the estimated relationship or effect and its uncertainty (how precise the estimate is); describes the model checks and other reasonable model choices; and explains which people, places and decisions the result does and does not cover.",
        "limitations": [
            "An estimate from a fitted statistical model can reflect a missing factor, inaccurate measurement, or who entered the dataset; the calculation alone cannot rule these out.",
            "Model checks can reveal some problems but cannot prove every assumption is true or that the chosen measures represent the intended economic idea.",
            "A result for one population or period may not apply to another market, policy or time. State the scope instead of treating the estimate as universal.",
        ],
        "prerequisites": [
            "Basic statistics, including averages, variation and how samples differ from the wider group they represent.",
            "Economic measurement: what each variable (a recorded feature such as a person's wage or education) represents, who or what each row represents, and when the information was collected.",
            "Data preparation and a research question that distinguishes describing a pattern from estimating a causal effect.",
        ],
        "valid_alternatives": [
            "Use descriptive analysis to summarize levels and differences when the question asks what the data show, not how quantities relate after accounting for other factors.",
            "Use randomized assignment or another credible causal-evaluation design when the question is whether a policy caused a change; explain how its comparison supports that claim and what assumptions it needs.",
            "Use time-series methods for measurements of one market across time, or panel-data methods when the same people, firms or places are recorded repeatedly. These methods fit those data structures but still need suitable assumptions.",
        ],
        "complements": [
            "Economic theory helps explain why a relationship may occur; the statistical estimate shows how it appears in the selected data, subject to the model and measurement choices.",
            "Causal evaluation adds a design for estimating what an intervention changed. It builds on careful economic measurement but is not required for every econometric question.",
            "Causal machine learning can extend econometric analysis when there is a defensible causal design and many measured factors; it does not replace that design.",
        ],
    },
    EVALUATION: {
        "label": "Estimate whether a programme caused a change using a credible comparison",
        "meaning": "Impact evaluation asks whether an intervention (a programme, policy or service) changed an outcome (a result measured for people, firms or places). Since we cannot observe the same unit both with and without it, researchers estimate a counterfactual (what likely would have happened without it). The difference between participants' outcomes and that estimated comparison is the causal effect, if the design's conditions hold.",
        "plain_language_meaning": "Impact evaluation asks whether an intervention (a programme, policy or service) changed an outcome (a result measured for people, firms or places). Since we cannot observe the same unit both with and without it, researchers estimate a counterfactual (what likely would have happened without it). The difference between participants' outcomes and that estimated comparison is the causal effect, if the design's conditions hold.",
        "why_it_matters": "Define what was offered, who or what could receive it, the result to measure and the time period. Then choose how to estimate the counterfactual and check whether delivery, missing records or other events weaken the comparison. A before-and-after change alone cannot show that the intervention caused it, because other things may have changed at the same time.",
        "field_context": "Economic and public-policy evaluations may examine employment, income, prices, service use or business activity. The design determines what effect can be estimated and for whom. Report implementation and context alongside the estimate; an effect found for one programme or population is not automatically the effect expected elsewhere.",
        "contextual_use": "Use this item to ask what changed because of an economic or public-policy programme, beyond whether it met its targets. Define the programme, outcome, who could receive it and when. Choose a comparison design whose conditions fit how the programme was introduced and the available records. If no credible comparison exists, report delivery and observed change without claiming the programme caused them.",
        "learner_output": "An evaluation plan and report naming the intervention, measured outcome, people or places covered, comparison design and the conditions it relies on; checks on delivery and data quality; the estimated change and its uncertainty (how precise it is); and a clear statement of who the result may apply to.",
        "limitations": [
            "No comparison design removes all assumptions. Explain why the comparison represents what would have happened without the intervention.",
            "A well-estimated effect may still apply only to the studied people, places, version of the programme or time period.",
            "Ethics, consent, practical delivery and who is excluded from the data affect what can be evaluated and how findings should be used.",
        ],
        "prerequisites": [
            "A clear programme or policy description, including who was offered it, when and how it was delivered.",
            "Basic statistics and a defined outcome measured for suitable people, firms or places over time.",
            "A comparison plan that states the assumptions needed to estimate what would have happened without the intervention.",
        ],
        "valid_alternatives": [
            "Randomized assignment uses chance to decide who is offered a programme. When ethical and practical, this can create a strong comparison; check whether people take up what they were offered and whether the programme affects people outside the assigned group.",
            "Difference-in-differences compares the before-to-after change in an affected group with the change in a comparison group. It relies on the groups having moved along similar trends before the programme, absent the intervention.",
            "Regression discontinuity compares units just above and below an eligibility cutoff. It is useful near that threshold when people cannot precisely manipulate their score and those close to the cutoff are otherwise comparable.",
            "An instrumental-variable design uses a separate source of variation that changes programme participation but affects the outcome only through that participation. The researcher must defend this condition with evidence and subject knowledge.",
            "Matching builds a comparison from nonparticipants who look similar to participants on recorded characteristics. It cannot balance unrecorded differences, so a causal interpretation requires a strong assumption that those unrecorded differences do not drive participation and outcomes.",
        ],
        "complements": [
            "Economic measurement defines the outcome consistently, such as employment or household spending, before and after the programme.",
            "Implementation records explain who received the programme and whether delivery differed across places or groups; they help interpret the estimated effect.",
            "Cost analysis can compare the resources used with the measured benefits, but it answers a different question from whether the programme caused a change.",
        ],
    },
    CAUSAL_ML: {
        "label": "Estimate whether a programme caused a change when many measured factors matter",
        "meaning": "Causal machine learning uses computer methods that learn patterns from examples to estimate a causal effect (the outcome difference attributed to an intervention). Double/debiased machine learning predicts measured background factors, adjusts the effect estimate to reduce sensitivity to prediction errors, and uses cross-fitting (fit prediction models on one part of the data, check them on another, then rotate). It still needs a credible comparison and supporting assumptions.",
        "plain_language_meaning": "Causal machine learning uses computer methods that learn patterns from examples to estimate a causal effect (the outcome difference attributed to an intervention). Double/debiased machine learning predicts measured background factors, adjusts the effect estimate to reduce sensitivity to prediction errors, and uses cross-fitting (fit prediction models on one part of the data, check them on another, then rotate). It still needs a credible comparison and supporting assumptions.",
        "why_it_matters": "This specialist extension can help when a causal question has many measured factors that are hard to represent with one simple formula, or when the effect may differ across clearly defined groups. Overfitting means a model fits its training records too closely and then predicts poorly on new records; cross-fitting helps limit that problem. The target effect and causal assumptions must be specified first.",
        "field_context": "In economic policy research, causal machine learning can flexibly account for many recorded factors when estimating a defined programme effect. It belongs after the question, the comparison used to estimate what would have happened without the programme, and the conditions behind that comparison are clear. The method can estimate different effects across groups, but the data must support fair comparisons within those groups.",
        "contextual_use": "Use double/debiased machine learning only when a credible comparison estimates what would likely have happened without the programme and many measured factors justify flexible models. Define the effect, split records for cross-fitting, check that intervention and comparison cases have similar backgrounds, and compare with a simpler model. If the task is only prediction, do not present it as what the programme caused.",
        "learner_output": "A report on the causal estimate that states the effect being estimated, intervention and comparison design, measured factors, how the data were split and reused, checks for comparable cases, uncertainty (how precise the estimate is), differences across groups if supported, and why a simpler model was or was not adequate.",
        "limitations": [
            "Flexible models cannot fix an unconvincing comparison, missing important factors, inaccurate measures or a weak causal design.",
            "If some types of people appear only in the intervention group or only in the comparison group, their outcomes cannot be fairly compared from these data; report that gap instead of extrapolating silently.",
            "Many group comparisons can produce unstable findings, especially when each group has few records. Treat differences between groups as uncertain and explain how those groups were chosen.",
        ],
        "prerequisites": [
            "Applied econometrics and knowledge of how to set up a credible comparison: define the effect and explain why the comparison can support it.",
            "Basic machine learning and data splitting, including why records used to check predictions should not also be used to fit them.",
            "Probability and statistics, plus enough programming to repeat the analysis and inspect its checks.",
        ],
        "valid_alternatives": [
            "Use a conventional econometric model when a smaller set of factors and a clearly stated relationship can be represented adequately and checked.",
            "Use estimates for a small, pre-planned set of groups when there is a clear reason to compare them and enough data; do not search many groups and report only the largest differences.",
            "Use predictive machine learning when the task is to predict a future or not-yet-known outcome. Prediction answers who or what is likely to have it; it does not answer what a policy caused.",
        ],
        "complements": [
            "Applied econometrics establishes the effect to estimate, what the data mean and how to check the model; causal machine learning depends on these foundations.",
            "Randomized or suitable non-randomized comparison designs provide the causal comparison; machine learning may help account for many recorded factors within that design.",
            "Sensitivity checks repeat the analysis under reasonable alternative choices. Comparing them with the flexible model shows whether those choices materially change the estimated effect.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    ABM: ["src:d078-mesa-abm-docs-2026", "src:d078-casevo-preprint-2024"],
    ECONOMETRICS: ["src:d078-aea-applied-econometrics-jep-2017"],
    EVALUATION: ["src:d078-world-bank-impact-evaluation-2e"],
    CAUSAL_ML: ["src:d078-aea-applied-econometrics-jep-2017", "src:d078-double-debiased-ml-econometrics-journal-2018"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-econ-computational-economic-scenarios|{ABM}": "Use agent-based modelling for this task when the economic pattern depends on separate households, firms or other actors making decisions and interacting. State the actors, rules and starting values at the beginning, then compare repeated runs. A simulated result follows from those assumptions; it does not by itself forecast the economy or estimate a real policy effect.",
    f"area-task:d078-econ-construct-and-analyze-data|{ECONOMETRICS}": "For this task, use applied econometrics when the question asks how measured economic quantities relate after accounting for stated factors. Explain the measures and model checks, and call a result causal only if a separate evaluation design supports that claim. Descriptive summaries may be enough when the task only asks what the data contain.",
    f"area-task:d078-econ-policy-and-program-evaluation|{EVALUATION}": "Choose impact evaluation for this task only when the question asks what an intervention changed. Define the measured outcome and comparison, explain why the design estimates what would have happened without the programme, and report its assumptions. If the available records support only delivery or before-and-after description, do not label that change a causal impact.",
    f"area-task:d078-econ-policy-and-program-evaluation|{CAUSAL_ML}": "This optional extension fits the evaluation task only after a credible comparison estimates what would likely have happened without the programme and many measured factors justify flexible models. It can help estimate a defined effect or supported differences across groups; it cannot create the comparison, repair missing factors or turn a prediction score into an effect caused by policy.",
}

SEQUENCE_EXPLANATION = {
    f"{ABM}|{CASEVO}": "Learn to describe the simulated actors, their rules, interactions and collected results before using Casevo. Casevo adds large language models (computer systems that generate text) to simulated agents, so the researcher must also check what input instructions (prompts) produce and whether repeated runs support the intended question. Its 2024 preprint demonstrates a debate scenario; it does not establish that generated agents represent real voters. This prerequisite applies only to the Casevo route, not to ABM generally.",
    f"{ECONOMETRICS}|{CAUSAL_ML}": "Causal machine learning depends on first defining the effect, the comparison that estimates what would have happened without the intervention, the conditions behind that comparison and the model checks used in applied econometrics. It adds flexible prediction models and cross-fitting (fitting prediction models on separate parts of the data) for some data-rich causal questions; it does not replace that foundation. This prerequisite applies only to the causal-ML route, not to prediction or every econometric analysis.",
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
    changed_pairs = set(TASK_EXPLANATIONS) | set(SEQUENCE_EXPLANATION)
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
        raise AssertionError(f"Expected four task edges and contexts, got {len(task_rows)} and {len(embedded_rows)}")

    sequence_rows = []
    sequence_seen = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair in SEQUENCE_EXPLANATION:
            if edge.get("relationship") != "prerequisite_for":
                raise AssertionError(f"Unexpected relationship type for {pair}")
            sequence_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": edge.get("explanation"), "new_explanation": SEQUENCE_EXPLANATION[pair]})
            edge["explanation"] = SEQUENCE_EXPLANATION[pair]
            sequence_seen.add(pair)
    if sequence_seen != set(SEQUENCE_EXPLANATION):
        raise AssertionError(f"Sequence edges missing or duplicated: {sorted(set(SEQUENCE_EXPLANATION) - sequence_seen)}")
    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside copy/source/explanation scope changed")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph does not match canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_explanation_only_batch",
        "scope": "Four existing selectable Economics area items, their four existing task links, and two existing prerequisite explanations. No graph membership or order changed.",
        "source_search": {
            "queries": [
                "official Mesa documentation for agent-based models and collected outputs",
                "American Economic Association applied econometrics, causal identification, robustness and causal ML",
                "World Bank Impact Evaluation in Practice counterfactuals and comparison-design assumptions",
                "Chernozhukov et al. double/debiased machine learning and cross-fitting",
                "Casevo preprint: language-model agents and scope of demonstration",
            ],
            "source_ids": list(SOURCES),
            "limits": "ABM and Casevo simulation outputs follow model rules and are not automatically real-world forecasts. Econometric association is not causal by default. Evaluation designs rely on distinct assumptions. Double/debiased ML reduces particular overfitting/regularization concerns under its conditions but does not create identification.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(task_rows), "embedded_task_contexts_rewritten": len(embedded_rows), "existing_prerequisite_edge_explanations_rewritten": len(sequence_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "task_edges": task_rows + sequence_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection, rendered first-use checks and learner comprehension remain open.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair — Batch 9",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Economics area items: agent-based economic modelling, applied econometrics, impact evaluation and causal machine learning. Each explanation defines technical terms where first used and distinguishes simulation from empirical findings, association from causation, and prediction from a causal effect. The alternatives now explain how random assignment, difference-in-differences, regression discontinuity, instrumental variables and matching differ and what each comparison assumes.",
        "",
        "Four task-item explanations, four embedded task contexts and two existing prerequisite explanations were made specific to their recorded route. The ABM-to-Casevo explanation limits claims to the Casevo preprint demonstration; the econometrics-to-causal-ML edge says why the foundation applies only to that route. IDs, ownership, route membership, lane, alternatives as nodes, edge membership and sequence were preserved.",
        "",
        "## Sources checked",
        "",
        "- [Mesa documentation](https://mesa.readthedocs.io/stable/) — software capabilities and collected model/agent outputs.",
        "- [American Economic Association, Athey and Imbens (2017)](https://www.aeaweb.org/articles?id=10.1257/jep.31.2.3) — causal identification, regression interpretation, robustness and causal ML.",
        "- [World Bank, Impact Evaluation in Practice, second edition](https://www.worldbank.org/en/programs/sief-trust-fund/publication/impact-evaluation-in-practice) — counterfactuals and distinct evaluation designs/assumptions.",
        "- [Chernozhukov et al. (2018), Double/debiased machine learning](https://onlinelibrary.wiley.com/doi/10.1111/ectj.12097) — flexible models, overfitting and cross-fitting under stated conditions.",
        "- [Casevo preprint (2024)](https://arxiv.org/abs/2412.19498) — language-model agents and the limits of its demonstrated scenario.",
        "",
        "## Validation",
        "",
        "- Four item nodes, four task links, four embedded contexts and two prerequisite explanations updated.",
        "- Protected-field hash matched; graph JSON and gzip round-trip matched.",
        "- Runtime projection and rendered desktop/mobile review remain open.",
        "",
        f"Before/after copy and edge values are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(task_rows), "sequence_edges": len(sequence_rows), "contexts": len(embedded_rows), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()

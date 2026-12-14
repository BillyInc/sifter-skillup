"""Repair thin/context-generic explanations on four D078 area items.

Copy and source-reference changes only. Route membership, item ownership,
selectability, requirement lanes, relationships, alternatives and edge topology
are protected by a before/after snapshot.
"""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.md"
AS_OF = "2026-12-12"

ECON_TEXT = "area_enrichment_item:econ-a1"
ECON_CLAIM = "area_enrichment_item:econ-c1"
ECON_CHECK = "area_enrichment_item:econ-c2"
SOC_ABM = "area_enrichment_item:soc-m3"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-aea-text-as-data-economic-analysis-2025": {
        "title": "Text as Data in Economic Analysis",
        "publisher": "American Economic Association, Journal of Economic Perspectives",
        "url": "https://www.aeaweb.org/articles?id=10.1257/jep.20231365",
        "locator": "Abstract and article overview: computational linguistics applied to company reports, earnings-call transcripts, patents and job postings; text can add economic measures not present in conventional data.",
        "supports": "Using defined text measures as economic evidence and explaining how those measures relate to economic questions and outcomes.",
        "limits": "A methods overview and examples; the article does not make every text source representative or every generated measure valid.",
        "accessed": AS_OF,
    },
    "src:d078-aea-generated-covariates-2026": {
        "title": "Performing Valid Inference with AI/ML-Generated Covariates: A Guide for Empirical Practice",
        "publisher": "American Economic Association, Papers and Proceedings",
        "url": "https://www.aeaweb.org/articles?id=10.1257/pandp.20261020",
        "locator": "Abstract and pp. 92-97: generated variables can carry measurement error into regression; discusses methods that can address the error without extensive validation data, with examples involving salary and remote work and FOMC-statement sentiment.",
        "supports": "Warning against treating computer-generated economic measures as error-free and showing that the analysis can account for their measurement error.",
        "limits": "The described corrections are method-specific and rely on their assumptions; they are not a universal substitute for checking a measure or documenting uncertainty.",
        "accessed": AS_OF,
    },
    "src:d078-nber-qualitative-measure-validation-2015": {
        "title": "Measuring the Measurement Error: A Method to Qualitatively Validate Survey Data",
        "publisher": "National Bureau of Economic Research",
        "url": "https://www.nber.org/papers/w21447",
        "locator": "Abstract and published-version summary: qualitative follow-up was compared with survey answers to examine direction and patterns of measurement error in one Liberia field experiment.",
        "supports": "A concrete economics example of checking recorded measures against additional evidence and interpreting measurement error in context.",
        "limits": "The study concerns specific behaviors and one study population; its results and intensive validation procedure are not universal or automatically transferable.",
        "accessed": AS_OF,
    },
    "src:d078-jasss-agent-based-validation-2024": {
        "title": "Methods That Support the Validation of Agent-Based Models: An Overview and Discussion",
        "publisher": "Journal of Artificial Societies and Social Simulation",
        "url": "https://doi.org/10.18564/jasss.5258",
        "locator": "Abstract and sections 1-3: model validation is judged against intended purpose; reviews empirical validation, sampling, visualization and other supporting methods; states that there is no one-size-fits-all validation method.",
        "supports": "Choosing checks for an agent-based model that fit its intended purpose, rather than treating a single test as universal proof.",
        "limits": "A discipline-spanning overview; its methods are validation supports, not a universal standard or guarantee of real-world accuracy.",
        "accessed": AS_OF,
    },
    "src:d078-jasss-themp-social-simulation-2026": {
        "title": "Harmonising Theory and Empirics: The THEMP Approach for Developing, Testing and Exploring Social Simulation Models",
        "publisher": "Journal of Artificial Societies and Social Simulation",
        "url": "https://doi.org/10.18564/jasss.6211",
        "locator": "Abstract and sections 1-2: describes theory-led exploration, empirically informed model development, testing and exploration; distinguishes model purposes including explanation, description and prediction.",
        "supports": "Explaining why social simulation should state its purpose and connect theoretical rules and empirical evidence where the intended use requires it.",
        "limits": "A recent proposed approach illustrated with one social-dilemma model; it is not a universal recipe or evidence that all simulations are predictive.",
        "accessed": AS_OF,
    },
}

REFS = {
    "src:d078-aea-text-as-data-economic-analysis-2025": {
        "title": SOURCES["src:d078-aea-text-as-data-economic-analysis-2025"]["title"],
        "url": SOURCES["src:d078-aea-text-as-data-economic-analysis-2025"]["url"],
        "locator": SOURCES["src:d078-aea-text-as-data-economic-analysis-2025"]["locator"],
        "source_role": "area_item_evidence",
    },
    "src:d078-aea-generated-covariates-2026": {
        "title": SOURCES["src:d078-aea-generated-covariates-2026"]["title"],
        "url": SOURCES["src:d078-aea-generated-covariates-2026"]["url"],
        "locator": SOURCES["src:d078-aea-generated-covariates-2026"]["locator"],
        "source_role": "area_item_evidence",
    },
    "src:d078-nber-qualitative-measure-validation-2015": {
        "title": SOURCES["src:d078-nber-qualitative-measure-validation-2015"]["title"],
        "url": SOURCES["src:d078-nber-qualitative-measure-validation-2015"]["url"],
        "locator": SOURCES["src:d078-nber-qualitative-measure-validation-2015"]["locator"],
        "source_role": "area_item_evidence",
    },
    "src:d078-jasss-agent-based-validation-2024": {
        "title": SOURCES["src:d078-jasss-agent-based-validation-2024"]["title"],
        "url": SOURCES["src:d078-jasss-agent-based-validation-2024"]["url"],
        "locator": SOURCES["src:d078-jasss-agent-based-validation-2024"]["locator"],
        "source_role": "area_item_evidence",
    },
    "src:d078-jasss-themp-social-simulation-2026": {
        "title": SOURCES["src:d078-jasss-themp-social-simulation-2026"]["title"],
        "url": SOURCES["src:d078-jasss-themp-social-simulation-2026"]["url"],
        "locator": SOURCES["src:d078-jasss-themp-social-simulation-2026"]["locator"],
        "source_role": "area_item_evidence",
    },
}

COPY: dict[str, dict[str, Any]] = {
    ECON_TEXT: {
        "label": "Create an economic measure from text or other records",
        "meaning": "Measurement turns an idea into a value that can be compared. Here, a researcher defines an economic idea, such as whether a company report discusses a supply disruption, and applies written rules or a computer method to text or other records. The result is a new measure, not a confirmed fact: check examples reviewed by people to see what it misses or mislabels.",
        "plain_language_meaning": "Measurement turns an idea into a value that can be compared. Here, a researcher defines an economic idea, such as whether a company report discusses a supply disruption, and applies written rules or a computer method to text or other records. The result is a new measure, not a confirmed fact: check examples reviewed by people to see what it misses or mislabels.",
        "what_it_is": "Define an economic idea that existing tables do not record clearly, then apply a documented human or computer procedure to suitable text, images or other records.",
        "why_it_matters": "Economic tables may not record every idea a study needs. Company reports, public statements or other text can add a measure, for example, of how firms describe supply problems. The added measure can extend the evidence, but it does not by itself show that a policy or event caused an economic outcome.",
        "field_context": "Use this in applied economics when prices, wages, budgets or survey tables do not directly record the idea in your question. Decide what counts before reviewing the records: counting every mention of a supply problem differs from counting only confirmed disruptions. That choice changes the measure.",
        "contextual_use": "Choose this optional item only when your question needs an economic idea that available records do not measure directly. Define the idea and labeling rules first, try them on examples reviewed by people, then apply them consistently. Check computer-generated values before relying on them; use an established measure or human coding when that is clearer or easier to check.",
        "learner_output": "A short measurement record: the idea being measured, what counts in each record, how labels were assigned, examples reviewed by people, mistakes found, and limits on the conclusions.",
        "limitations": [
            "A text measure reflects the documents collected and the rule used to label them; it can miss relevant records, groups, languages or meanings.",
            "A computer's ability to predict human labels does not prove that the labels capture the economic idea or support an unbiased estimate.",
            "A new measure supplies information; the research design still determines whether a comparison supports a cause-and-effect claim.",
        ],
        "prerequisites": [
            "A focused economic question and a plain-language description of the idea to measure.",
            "Knowledge of how the text or records were produced, whose information they cover and what is missing.",
            "A plan for checking how labeling mistakes could change the later comparison or conclusion.",
        ],
        "valid_alternatives": [
            "Use a published or administrative measure when its definition and coverage fit the question.",
            "Have people apply written labeling rules when the set of records is small enough to review carefully.",
            "Use a simpler existing measure only if it captures the needed idea; leave the new measure out if it cannot be checked well enough for its intended use.",
        ],
        "source_references": list(REFS.values()),
        "evidence": list(REFS.values()),
    },
    ECON_CLAIM: {
        "label": "Judge what an economic study can conclude",
        "meaning": "Economic inference means drawing a conclusion from information and a study design. A fall in prices after a subsidy is observed alongside the policy; it does not by itself show the subsidy caused the fall. A cause-and-effect claim needs a credible comparison that estimates what might have happened without the policy and assumptions about other changes. If the evidence cannot support that comparison, report the pattern without claiming a cause.",
        "plain_language_meaning": "Economic inference means drawing a conclusion from information and a study design. A fall in prices after a subsidy is observed alongside the policy; it does not by itself show the subsidy caused the fall. A cause-and-effect claim needs a credible comparison that estimates what might have happened without the policy and assumptions about other changes. If the evidence cannot support that comparison, report the pattern without claiming a cause.",
        "what_it_is": "State what an economic study's information and comparison can support, which assumptions its conclusion needs, and what remains uncertain.",
        "why_it_matters": "Policy readers may act on an economic conclusion. Separating a pattern from a cause-and-effect claim helps prevent an observed change from being presented as proof that a policy produced it. A prediction about what may happen is also different from evidence about what caused a past result.",
        "field_context": "When studying prices, jobs, household income or a policy, describe the groups and period in the comparison. If prices fell after a subsidy, check whether other changes could also explain the fall and whether the study provides a credible comparison for what might have happened without the subsidy.",
        "contextual_use": "Use this optional guide when interpreting an estimated economic relationship or a policy result. Name the outcome, comparison and period; explain the assumptions and other changes that may affect the result. Say a policy caused a change only when the design supports that conclusion. If it shows only a trend or association (two things observed together), describe that pattern instead. Prediction does not answer the cause question.",
        "learner_output": "A short interpretation naming the outcome, comparison, period, observed pattern or estimated effect, main assumptions, uncertainty and limit on any cause-and-effect claim.",
        "limitations": [
            "No research design removes every uncertainty; people who receive a programme may differ from those who do not, and other events may change at the same time.",
            "Inaccurate measures or missing groups can distort an estimate; explain who and which period the information represents.",
            "A result from one setting or period may not apply elsewhere without evidence that the conditions are similar.",
        ],
        "prerequisites": [
            "Basic statistical reasoning and an understanding of the economic question and outcome being compared.",
            "Knowledge of how the data were collected, which groups and periods they cover, and how the comparison was formed.",
            "A clear distinction between describing a pattern, predicting a value and estimating a cause-and-effect relationship.",
        ],
        "valid_alternatives": [
            "Random assignment, when feasible and ethical, to compare groups offered and not offered a programme.",
            "A quasi-experimental design (a non-random comparison created by a policy, rule or timing difference) when its assumptions fit the setting.",
            "Descriptive analysis when the available information does not support a cause-and-effect comparison; prediction when the goal is to anticipate an outcome.",
        ],
        "source_references": [REFS["src:d078-aea-text-as-data-economic-analysis-2025"], REFS["src:d078-aea-generated-covariates-2026"]],
        "evidence": [REFS["src:d078-aea-text-as-data-economic-analysis-2025"], REFS["src:d078-aea-generated-covariates-2026"]],
    },
    ECON_CHECK: {
        "label": "Check a computer-generated economic measure before using it",
        "meaning": "Validation is a check that a measure captures the idea it is meant to represent. Compare computer-generated values with records or examples reviewed by people, then count mistakes such as missed cases and wrong labels. Check whether errors differ across relevant groups, languages, places or periods. A measure that works on one set of records may fail on another.",
        "plain_language_meaning": "Validation is a check that a measure captures the idea it is meant to represent. Compare computer-generated values with records or examples reviewed by people, then count mistakes such as missed cases and wrong labels. Check whether errors differ across relevant groups, languages, places or periods. A measure that works on one set of records may fail on another.",
        "what_it_is": "Assess a computer-generated economic measure against suitable evidence and account for its possible mistakes before interpreting later comparisons or estimates.",
        "why_it_matters": "Economists can turn company reports or policy statements into measures such as how often a topic appears or what tone a statement expresses. If the system misses sector-specific wording or makes different errors across groups, later comparisons may be misleading. A check must fit the records and use in question.",
        "field_context": "For example, a computer may label earnings-call statements as expressing concern about prices. Compare those labels with carefully reviewed statements and inspect where errors occur before comparing firms or periods. The American Economic Association's recent guidance also shows that some statistical methods can account for error in generated variables without a large validation sample; those methods have their own assumptions.",
        "contextual_use": "Use this conditional item when a computer-generated value will enter an economic comparison or a calculation of economic relationships. Compare with independently reviewed examples when available; examine missed and wrong labels across the relevant records. If a large review sample is not feasible, use a method designed to account for generated-measure error and state its assumptions. Do not treat generated values as error-free facts.",
        "learner_output": "A validation note naming the intended idea, checked examples or error-correction method, missed and wrong labels, differences across relevant groups, and limits on the conclusions.",
        "limitations": [
            "A high match rate on one set does not establish accuracy in another language, group, industry, period or type of document.",
            "Some methods can account for error without extensive validation data, but their assumptions and limits must fit the economic analysis.",
            "Checking the measure does not establish that the overall study design supports a cause-and-effect claim.",
        ],
        "prerequisites": [
            "A clear definition of the economic idea the computer-generated values should capture.",
            "Knowledge of the intended records, language, population, period and later analysis.",
            "Ability to compare generated values with checked examples or to explain a method that accounts for generated-measure error.",
        ],
        "valid_alternatives": [
            "Have people label the records directly when the volume is manageable and the written rules are clear.",
            "Use a published or administrative measure whose definition and coverage fit the question.",
            "Use a statistical correction designed for generated-measure error when its assumptions fit; otherwise narrow the claim or omit the generated measure.",
        ],
        "source_references": [REFS["src:d078-aea-text-as-data-economic-analysis-2025"], REFS["src:d078-aea-generated-covariates-2026"], REFS["src:d078-nber-qualitative-measure-validation-2015"]],
        "evidence": [REFS["src:d078-aea-text-as-data-economic-analysis-2025"], REFS["src:d078-aea-generated-covariates-2026"], REFS["src:d078-nber-qualitative-measure-validation-2015"]],
    },
    SOC_ABM: {
        "label": "Model how social interactions create patterns",
        "meaning": "Agent-based modelling (ABM) uses a computer model with separate agents, such as people or organizations, represented by stated rules to explore how their interactions may create a wider social pattern. For example, simulated people influencing one another could help explore how a practice spreads through a group. The result shows what follows from the model's rules, not observed behaviour or a reliable forecast.",
        "plain_language_meaning": "Agent-based modelling (ABM) uses a computer model with separate agents, such as people or organizations, represented by stated rules to explore how their interactions may create a wider social pattern. For example, simulated people influencing one another could help explore how a practice spreads through a group. The result shows what follows from the model's rules, not observed behaviour or a reliable forecast.",
        "why_it_matters": "In Sociology and Social Anthropology, a model can make a proposed social process explicit: if people respond to peers in a particular way, do repeated interactions produce a group pattern? This can help examine an explanation's logic. Evidence about real people is still needed for claims about actual behaviour or likely outcomes.",
        "field_context": "Use this method for a question about how repeated choices or relationships could produce a larger social pattern, when those actions can be stated as clear rules. Start with a social explanation or evidence for the rules. State whether the model is exploring an idea, explaining an observed pattern or trying to predict; those purposes need different checks.",
        "contextual_use": "Choose this conditional item when exploring whether stated interactions could produce a social pattern. Define simulated people or groups, setting and rules, and explain why the rules fit the question. Change key assumptions to see whether results hold. Compare with evidence before making claims about real behaviour. Use interviews or observed records for direct accounts or counts; do not use an untested model as a forecast.",
        "learner_output": "A model note stating its purpose, represented people or groups, setting, rules and reasons for them; repeatable model steps; results from more than one scenario; and checks showing which findings change when assumptions change. Label every simulated result as simulated.",
        "limitations": [
            "A simulation shows what follows from its stated rules; it does not prove that real people follow those rules.",
            "A realistic-looking result, including text generated by artificial intelligence, does not show that simulated people represent a real population.",
            "Results may change when starting conditions, rule values or included relationships change; there is no single validation test for every agent-based model.",
        ],
        "prerequisites": [
            "A focused social question and a proposed process that explains how individual or group actions may produce a wider pattern.",
            "Basic ability to build or run a simulation with stated rules and record its outputs.",
            "A plan to check whether results change under different reasonable assumptions and, where the purpose requires, compare with relevant evidence.",
        ],
        "valid_alternatives": [
            "Use interviews, observation or documents to examine what people say or do in context.",
            "Use statistical analysis to describe or estimate patterns in observed records.",
            "Use a written theory or process diagram when stating the proposed mechanism is enough and a computer simulation adds little.",
        ],
        "source_references": [REFS["src:d078-jasss-agent-based-validation-2024"], REFS["src:d078-jasss-themp-social-simulation-2026"]],
        "evidence": [REFS["src:d078-jasss-agent-based-validation-2024"], REFS["src:d078-jasss-themp-social-simulation-2026"]],
    },
}

TASK_UPDATES = {
    "reviewed-economics-family-item:area-task:econ-04->area_enrichment_item:econ-a1": (
        "Use this optional route when existing economic tables do not directly record the idea your question needs. Define what counts in a text or record, then create a measure with documented human or computer steps. Check how it may be wrong before using it in later analysis; use an existing measure when it already fits.",
        "Show only when the task needs a new measure from text or other records. It is skippable; a new measure does not replace the study design needed to support a cause-and-effect claim.",
    ),
    "task_has_area_learning_item:area-task:d078-econ-construct-and-analyze-data->area_enrichment_item:econ-c1": (
        "Use this guide when interpreting an economic pattern or policy result. It helps distinguish what changed from what the evidence shows caused the change. Report a trend or association when the comparison cannot support a cause-and-effect claim.",
        "Show as useful and skippable when a learner is interpreting economic evidence. It does not block descriptive analysis or replace the method selected for the study.",
    ),
    "reviewed-economics-family-item:area-task:econ-04->area_enrichment_item:econ-c2": (
        "Use this after a computer-generated economic measure is created and before relying on it in a comparison or estimate. Check it against reviewed examples where available, or use a statistical method that accounts for generated-measure error and its assumptions. Do not treat the generated values as error-free facts.",
        "Show when the selected economic task uses a computer-generated measure. This check is conditional and skippable; use human coding or an established measure if those fit better.",
    ),
    "task_has_area_learning_item:area-task:soc-05->area_enrichment_item:soc-m3": (
        "Choose agent-based modelling when this task asks how stated actions and interactions could produce a wider social pattern. It lets learners examine a proposed process under explicit rules; the output is simulated, not direct evidence about what real people did. Use interviews, observations or statistical evidence when the task asks about actual accounts or how common a behaviour is.",
        "Keep this conditional and skippable. Select it only when a simulation helps answer the task's question; it never blocks progress to another suitable method or evidence source.",
    ),
}

CONTEXT_TASK_IDS = {
    "area-task:econ-04": [ECON_TEXT, ECON_CHECK],
    "area-task:d078-econ-construct-and-analyze-data": [ECON_CLAIM],
    "area-task:soc-05": [SOC_ABM],
}

NODE_RELATIONSHIP_TEXT = {
    ECON_TEXT: "ECON-A1 can support ECON-02 but does not substitute for its identification design; ECON-C2 governs human validation, error analysis and reproducibility.",
    ECON_CLAIM: "ECON-M1 may complement indicators; causal inference is not the same as prediction. ML tools are optional and require separate validation.",
    ECON_CHECK: "ECON-A1 can support ECON-02 but does not substitute for its identification design; ECON-C2 governs human validation, error analysis and reproducibility.",
    SOC_ABM: "SOC-T2 (Mesa) is an established open ABM framework; SOC-A2 (Casevo) is an experimental extension that builds on Mesa and adds LLM agents. The framework does not provide empirical validity.",
}

NODE_RELATIONSHIP_AFTER = {
    ECON_TEXT: "A measure created from text can add information to economic analysis, but it does not supply the comparison or study design needed to show that a policy caused an outcome. Check any computer-generated values before using them in later analysis.",
    ECON_CLAIM: "An economic measure can describe a pattern; this item asks whether the comparison supports a cause-and-effect conclusion. Prediction estimates what may happen, while causal analysis asks what produced an observed change. A computer-generated measure may help, but its errors must be considered.",
    ECON_CHECK: "This check applies to economic measures created from text or other records: examine possible errors before relying on generated values in later analysis. It addresses measurement error; a separate study design is still needed to support a policy cause-and-effect claim.",
    SOC_ABM: "Mesa is an open Python toolkit for building simulations with explicit agent rules and collecting results. Casevo is an experimental Mesa project that adds agents whose actions use a large language model (AI software that generates text from patterns learned in text). Use Mesa for explicit rules; consider Casevo only when AI-generated language is part of the question. Neither shows that simulated agents represent real people; compare results with relevant evidence when the model's purpose requires it.",
}


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def write_atomic(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, path)
    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def source_ref(source_id: str, role: str = "area_item_evidence") -> dict[str, str]:
    ref = copy.deepcopy(REFS[source_id])
    ref["id"] = source_id
    ref["source_role"] = role
    return ref


def append_source(target: dict[str, Any], field: str, ref: dict[str, Any]) -> None:
    entries = target.setdefault(field, [])
    key = (ref.get("id"), ref.get("url"), ref.get("locator"))
    if not any((row.get("id"), row.get("url"), row.get("locator")) == key for row in entries if isinstance(row, dict)):
        entries.append(copy.deepcopy(ref))


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    source_ids = set(SOURCES)
    for node_id, fields in COPY.items():
        node = next(node for node in view["nodes"] if node["id"] == node_id)
        for field in fields:
            node.pop(field, None)
        for field in ("source_references", "evidence"):
            node[field] = [r for r in node.get(field, []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
        task_ids = {task_id for task_id, item_ids in CONTEXT_TASK_IDS.items() if node_id in item_ids}
        for context in node.get("area_task_contexts", []) or []:
            if context.get("task_family_id") in task_ids:
                context.pop("explanation", None)
                context.pop("condition", None)
                context["source_references"] = [r for r in context.get("source_references", []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
        rels = node.get("relationships", []) or []
        if NODE_RELATIONSHIP_TEXT.get(node_id) in rels:
            rels.remove(NODE_RELATIONSHIP_TEXT[node_id])
        elif NODE_RELATIONSHIP_AFTER.get(node_id) in rels:
            rels.remove(NODE_RELATIONSHIP_AFTER[node_id])
    for edge_id in TASK_UPDATES:
        edge = next(edge for edge in view["edges"] if edge["id"] == edge_id)
        edge.pop("explanation", None)
        edge.pop("condition", None)
        edge["source_references"] = [r for r in edge.get("source_references", []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
        edge["evidence_source_ids"] = [sid for sid in edge.get("evidence_source_ids", []) or [] if sid not in source_ids]
        edge["evidence_source_ids"] = [sid for sid in edge.get("evidence_source_ids", []) or [] if sid not in source_ids]
    for source_id in source_ids:
        view["external_source_registry"].pop(source_id, None)
    return digest(view)


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    nodes = {node["id"]: node for node in graph["nodes"]}
    edges = {edge["id"]: edge for edge in graph["edges"]}
    if set(COPY) - set(nodes):
        raise KeyError(f"Missing canonical item nodes: {sorted(set(COPY) - set(nodes))}")
    if set(TASK_UPDATES) - set(edges):
        raise KeyError(f"Missing canonical task edges: {sorted(set(TASK_UPDATES) - set(edges))}")
    for node_id, fields in COPY.items():
        if nodes[node_id].get("contextual_use") is not None:
            raise ValueError(f"Refusing to overwrite an existing contextual-use edit on {node_id}")
    for source_id, source in SOURCES.items():
        existing = graph["external_source_registry"].get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Source ID collision: {source_id}")
    for node_id, old in NODE_RELATIONSHIP_TEXT.items():
        rels = nodes[node_id].get("relationships", []) or []
        if old not in rels and NODE_RELATIONSHIP_AFTER[node_id] not in rels:
            raise ValueError(f"Expected relationship note missing on {node_id}")

    before = protected_snapshot(graph)
    item_rows = []
    source_ids_by_item = {
        ECON_TEXT: ["src:d078-aea-text-as-data-economic-analysis-2025", "src:d078-aea-generated-covariates-2026", "src:d078-nber-qualitative-measure-validation-2015"],
        ECON_CLAIM: ["src:d078-aea-text-as-data-economic-analysis-2025", "src:d078-aea-generated-covariates-2026"],
        ECON_CHECK: ["src:d078-aea-text-as-data-economic-analysis-2025", "src:d078-aea-generated-covariates-2026", "src:d078-nber-qualitative-measure-validation-2015"],
        SOC_ABM: ["src:d078-jasss-agent-based-validation-2024", "src:d078-jasss-themp-social-simulation-2026"],
    }
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        added_refs = [source_ref(source_id) for source_id in source_ids_by_item[node_id]]
        for field, value in fields.items():
            if field not in ("source_references", "evidence"):
                node[field] = copy.deepcopy(value)
        for ref in added_refs:
            append_source(node, "source_references", ref)
            append_source(node, "evidence", ref)
        item_rows.append({
            "node_id": node_id,
            "area": node.get("area"),
            "fields_before": before_fields,
            "fields_after": {field: copy.deepcopy(node.get(field)) for field in fields if field not in ("source_references", "evidence")},
            "added_source_ids": source_ids_by_item[node_id],
            "source_roles": {sid: "area_item_evidence" for sid in source_ids_by_item[node_id]},
        })

    edge_rows = []
    for edge_id, (explanation, condition) in TASK_UPDATES.items():
        edge = edges[edge_id]
        row = {
            "edge_id": edge_id,
            "source": edge.get("source"),
            "target": edge.get("target"),
            "relationship": edge.get("relationship"),
            "requirement_lane": edge.get("requirement_lane"),
            "explanation_before": edge.get("explanation"),
            "condition_before": edge.get("condition"),
            "explanation_after": explanation,
            "condition_after": condition,
        }
        edge["explanation"] = explanation
        edge["condition"] = condition
        target_id = edge["target"]
        src_ids = source_ids_by_item[target_id]
        for source_id in src_ids:
            append_source(edge, "source_references", source_ref(source_id, "area_task_evidence"))
        edge["evidence_source_ids"] = list(dict.fromkeys([*(edge.get("evidence_source_ids") or []), *src_ids]))
        edge_rows.append(row)

    context_rows = []
    for task_id, item_ids in CONTEXT_TASK_IDS.items():
        for node_id in item_ids:
            node = nodes[node_id]
            contexts = [c for c in node.get("area_task_contexts", []) or [] if c.get("task_family_id") == task_id]
            if len(contexts) != 1:
                raise AssertionError(f"Expected one embedded context: {node_id} / {task_id}, got {len(contexts)}")
            context = contexts[0]
            edge_id = next(eid for eid, edge in edges.items() if edge.get("source") == task_id and edge.get("target") == node_id and eid in TASK_UPDATES)
            explanation, condition = TASK_UPDATES[edge_id]
            context_rows.append({"node_id": node_id, "task_family_id": task_id, "explanation_before": context.get("explanation"), "condition_before": context.get("condition"), "explanation_after": explanation, "condition_after": condition})
            context["explanation"] = explanation
            context["condition"] = condition
            for source_id in source_ids_by_item[node_id]:
                append_source(context, "source_references", source_ref(source_id, "area_task_evidence"))

    relationship_rows = []
    for node_id, old in NODE_RELATIONSHIP_TEXT.items():
        node = nodes[node_id]
        rels = node.setdefault("relationships", [])
        if old in rels:
            idx = rels.index(old)
            rels[idx] = NODE_RELATIONSHIP_AFTER[node_id]
        relationship_rows.append({"node_id": node_id, "text_before": old, "text_after": NODE_RELATIONSHIP_AFTER[node_id]})

    for source_id, source in SOURCES.items():
        graph["external_source_registry"][source_id] = copy.deepcopy(source)

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A graph field outside Batch 17 copy/source/explanation scope changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, raw)
    write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Canonical graph and gzip do not round-trip")

    report = {
        "as_of": AS_OF,
        "batch": 17,
        "status": "copy_applied_projection_pending",
        "scope": "Four existing selectable area items and their existing task/item contexts in Economics and Applied Economic Analysis and Sociology and Social Anthropology.",
        "items": item_rows,
        "edges": edge_rows,
        "embedded_task_contexts": context_rows,
        "node_relationship_annotations": relationship_rows,
        "source_search": {
            "queries": [
                "site:aeaweb.org/articles text as data economic analysis AEA 2025",
                "site:aeaweb.org/articles AI machine learning generated covariates measurement error inference AEA 2026",
                "site:nber.org/papers/w21447 qualitative validation survey measurement error economics",
                "site:jasss.soc.surrey.ac.uk validation agent-based models empirical sampling",
                "site:jasss.soc.surrey.ac.uk social simulation theory empirics model purpose validation 2026",
            ],
            "source_ids": list(SOURCES),
            "new_source_records": list(SOURCES),
            "search_finding": "Economic text measures can add variables absent from conventional data, but generated variables can carry error into downstream estimates. AEA guidance describes methods that can account for such error without extensive validation data in some settings. Agent-based model checks depend on intended purpose; documenting a model or using an AI agent is not evidence of representativeness.",
        },
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "protected_hash_match": before == after,
        "topology_or_requirement_changes": 0,
        "rendered_review": "Not performed; graph and runtime parity do not prove browser rendering or learner comprehension.",
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_report_md(report)
    print(json.dumps({"items": len(item_rows), "copy_fields": sum(len(row["fields_after"]) for row in item_rows), "task_edges": len(edge_rows), "relationship_notes": len(relationship_rows), "source_records": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True}, ensure_ascii=False))


def write_report_md(report: dict[str, Any]) -> None:
    lines = [
        "# D078 Area Context Copy Repair - Batch 17",
        "",
        f"**As of:** {report['as_of']}  ",
        "**Status:** Applied copy and evidence refinements; guarded runtime projection and full census pending.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four existing optional/conditional items: creating economic measures from text or records; checking computer-generated economic measures; matching economic conclusions to evidence; and agent-based modelling of social mechanisms. Added contextual-use explanations that tell learners when each item fits, what output it supports, when an alternative is clearer, and what the item cannot establish.",
        "",
        "Replaced four task/item explanations and conditions, updated four embedded task contexts and four existing relationship notes. The Economics explanation now distinguishes a new measure from the research design needed for a cause-and-effect conclusion. Validation copy distinguishes direct comparison against reviewed cases from statistical methods that account for generated-measure error when extensive validation data are unavailable. Agent-based modelling copy distinguishes theory exploration from evidence-backed claims and prediction; it does not claim every model has the same validation procedure.",
        "",
        "No requirement lane, ownership, selectability, route link, relation type, alternative membership, sequence topology or blocker changed.",
        "",
        "## External sources checked",
        "",
        "- [AEA, Text as Data in Economic Analysis](https://www.aeaweb.org/articles?id=10.1257/jep.20231365) - economic applications of company reports, transcripts, patents and job postings; text-derived measures add information but depend on the collected texts and measurement choices.",
        "- [AEA, Performing Valid Inference with AI/ML-Generated Covariates](https://www.aeaweb.org/articles?id=10.1257/pandp.20261020) - generated variables can carry measurement error; some methods can account for it without extensive validation data, under method-specific assumptions.",
        "- [NBER, Measuring the Measurement Error](https://www.nber.org/papers/w21447) - one field-study example of using qualitative evidence to check survey measures; its findings are bounded to its setting.",
        "- [JASSS, Methods That Support the Validation of Agent-Based Models](https://doi.org/10.18564/jasss.5258) - validation depends on the model's intended purpose and no single method applies universally.",
        "- [JASSS, THEMP approach to social simulation](https://doi.org/10.18564/jasss.6211) - integrates theory and empirical evidence across model design, testing and exploration, while distinguishing model purposes.",
        "- Existing [ODD protocol](https://doi.org/10.18564/jasss.4259), Mesa and Casevo evidence remains attached in the graph; ODD supports transparent description, not proof of validity.",
        "",
        "## Validation and remaining work",
        "",
        f"- Rewrote {len(report['items'])} items, {sum(len(row['fields_after']) for row in report['items'])} copy fields, {len(report['edges'])} task/item links and conditions, {len(report['embedded_task_contexts'])} embedded contexts, {len(report['node_relationship_annotations'])} item relationship notes, and added {len(report['source_search']['new_source_records'])} source records.",
        f"- Protected graph hash matched: `{report['protected_hash_match']}`; graph JSON/gzip round-trip passed; route and requirement changes: `{report['topology_or_requirement_changes']}`.",
        "- Runtime projection and the refreshed full copy census are pending. The preceding census recorded 7,435 audited copy units, 6,120 candidate term occurrences and 2,276 occurrences without a verified visible-explanation candidate; all candidate occurrences still require human accuracy and first-use review.",
        "- No tests, browser-rendered review, desktop/mobile inspection, non-expert review or learner-comprehension check is claimed.",
        "",
        f"Before/after text and source records: `{REPORT.relative_to(ROOT).as_posix()}`.",
    ]
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

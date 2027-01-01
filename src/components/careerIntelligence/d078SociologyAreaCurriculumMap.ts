import type { ProgrammeDomainConnection } from "@/types/career";

type SociologyOutcomeLink = {
  outcomeId: string;
  courseCode: string;
  connection: string;
  taskFamilyIds: readonly string[];
  additionalLearningItemIds: readonly string[];
};

export type SociologyCourseLink = {
  courseCode: string;
  curriculumContext: string;
  outcomes: readonly SociologyOutcomeLink[];
};

const researchDesignTask = "area-task:d078-social-research-evaluation-design-social-study";
const programmeEvaluationTask = "area-task:d078-social-research-evaluation-programme-evaluation";
const sociologyFieldworkTask = "area-task:d078-social-anthro-fieldwork-and-community-evidence";
const sociologyMixedAnalysisTask = "area-task:d078-social-anthro-qualitative-and-mixed-analysis";
const sociologyDocumentaryTask = "area-task:d078-social-anthro-secondary-and-documentary-research";
const sociologySurveyTask = "area-task:d078-social-anthro-survey-design-and-analysis";
const sociologyInterpretationTask = "area-task:d078-sociology-social-anthropology-interpret-social-evidence";
const sociologyInterviewTask = "area-task:d078-sociology-social-anthropology-qualitative-interview";
const populationChangeTask = "area-task:d078-human-geography-population-population-change";
const spatialPatternsTask = "area-task:d078-human-geography-population-spatial-patterns";
const behaviouralDesignTask = "area-task:d078-psychology-social-behaviour-behavioural-research-design";
const behaviouralGroupsTask = "area-task:d078-psychology-social-behaviour-group-identity-and-participation";
const behaviouralQuantitativeTask = "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis";
const behaviouralInterventionTask = "area-task:d078-psychology-social-behaviour-behavioural-insights-intervention";
const digitalTraceTask = "area-task:d078-computational-digital-social-science-digital-trace-content-analysis";
const reproducibleDataTask = "area-task:d078-computational-digital-social-science-reproducible-social-data";
const economicDistributionTask = "area-task:d078-econ-distribution-development-and-welfare";
const economicDataTask = "area-task:d078-econ-construct-and-analyze-data";
const economicStatisticsTask = "area-task:d078-econ-official-statistics-sector-and-policy-analysis";
const economicEvaluationTask = "area-task:d078-econ-policy-and-program-evaluation";
const policyInstitutionsTask = "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis";
const policyParticipationTask = "area-task:d078-politics-governance-public-policy-citizen-participation-process";
const policyEvidenceTask = "area-task:d078-politics-governance-public-policy-policy-evidence-brief";
const politicalSurveyTask = "area-task:d078-politics-governance-public-policy-political-survey-opinion";
const policyEvaluationTask = "area-task:d078-politics-governance-public-policy-monitoring-evaluation";

export const D078_SOCIOLOGY_AREA_CURRICULUM_MAP = {
  "D078:computational-digital-social-science": {
    application: "Sociology research and data outcomes provide a starting point for studying digital social life. This specialisation adds computational tools and reproducible workflows; course records do not establish that you have used or mastered them.",
    courses: [
      {
        courseCode: "SOC 301",
        curriculumContext: "Methods of Social Research and Statistics covers quantitative and qualitative research, method choice, data integrity and research ethics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 301:5", courseCode: "SOC 301", connection: "Distinguishing quantitative and qualitative approaches helps you choose and critique ways to study digital traces; computational collection and analysis are additional methods to learn.", taskFamilyIds: [digitalTraceTask], additionalLearningItemIds: ["area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification"] },
          { outcomeId: "programme-outcome:sociology:SOC 301:8", courseCode: "SOC 301", connection: "Research integrity and ethics are directly relevant when digital records can expose people or groups; platform-specific privacy and permission practice still needs to be learned.", taskFamilyIds: [digitalTraceTask], additionalLearningItemIds: ["area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification", "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method"] },
        ],
      },
      {
        courseCode: "SSC 401",
        curriculumContext: "Research Method II covers data collection and coding, analysis in relation to research objectives, and appropriate statistics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 401:2", courseCode: "SSC 401", connection: "Organising meaningful data supports a reproducible social-data workflow; versioning, cleaning and documenting digital datasets are additional practices.", taskFamilyIds: [reproducibleDataTask], additionalLearningItemIds: ["area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data"] },
          { outcomeId: "programme-outcome:sociology:SSC 401:4", courseCode: "SSC 401", connection: "The statistics outcome is a quantitative foundation, not training in text mining, network analysis or a particular software package.", taskFamilyIds: [reproducibleDataTask], additionalLearningItemIds: ["area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data", "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi"] },
        ],
      },
      {
        courseCode: "SSC 202",
        curriculumContext: "Introduction to Computer and its Application includes practical exposure to common application software and evaluating computer applications.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 202:3", courseCode: "SSC 202", connection: "Evaluating computer applications helps orient tool choice; programming, computational analysis and research-specific workflows are additional learning.", taskFamilyIds: [reproducibleDataTask], additionalLearningItemIds: ["area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data", "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi"] },
        ],
      },
    ],
  },
  "D078:economics-applied-analysis": {
    application: "Sociology outcomes on inequality and development help frame economic questions about people and institutions. This specialisation adds economic measurement and analysis; it does not assume that Sociology courses taught econometrics or economics software.",
    courses: [
      {
        courseCode: "SOC 302",
        curriculumContext: "Social Inequality covers stratification, mobility, inequality in Nigeria and the consequences of unequal social arrangements.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 302:1", courseCode: "SOC 302", connection: "Conceptual knowledge of inequality can inform comparisons of income, poverty, work and welfare; economic indicators and distributional analysis are additional skills.", taskFamilyIds: [economicDistributionTask], additionalLearningItemIds: ["area_enrichment_item:d078-econ-distributional-analysis", "area_enrichment_item:d078-econ-nigeria-microdata"] },
          { outcomeId: "programme-outcome:sociology:SOC 302:4", courseCode: "SOC 302", connection: "The Nigeria-specific inequality outcome gives local social context for economic comparisons; it does not itself teach microdata analysis or economic measurement.", taskFamilyIds: [economicDistributionTask, economicStatisticsTask], additionalLearningItemIds: ["area_enrichment_item:d078-econ-distributional-analysis", "area_enrichment_item:d078-econ-nigeria-microdata"] },
        ],
      },
      {
        courseCode: "SOC 407",
        curriculumContext: "Sociology of Development examines socio-economic development and distinguishes economic-development factors from sociological explanations.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 407:1", courseCode: "SOC 407", connection: "The outcome explicitly contrasts economic and sociological accounts of development; economic indicators, forecasting and econometrics are additional applied learning.", taskFamilyIds: [economicDistributionTask, economicDataTask], additionalLearningItemIds: ["area_enrichment_item:d078-econ-distributional-analysis", "area_enrichment_item:d078-econ-applied-econometrics"] },
        ],
      },
      {
        courseCode: "SSC 401",
        curriculumContext: "Research Method II covers data collection, coding and analysis, including the application of appropriate statistics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 401:4", courseCode: "SSC 401", connection: "The statistics outcome can support analysis of economic and social indicators; economic measurement, official-statistics interpretation and econometric modelling are distinct additions.", taskFamilyIds: [economicDataTask, economicStatisticsTask, economicEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-econ-public-finance-statistics", "area_enrichment_item:d078-econ-applied-econometrics", "area_enrichment_item:d078-econ-nigeria-microdata"] },
        ],
      },
    ],
  },
  "D078:human-geography-population": {
    application: "Sociology curriculum content can ground questions about Nigerian places, peoples and migration. The mapped outcomes do not claim demographic-analysis or GIS training; population measurement, projection and geospatial tools are additional learning.",
    courses: [
      {
        courseCode: "SOC 403",
        curriculumContext: "Regional Ethnography includes cultural regions of Africa and population migration in history. Its recorded outcome below concerns data used in sociological explanations, not demographic analysis.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 403:2", courseCode: "SOC 403", connection: "The course content supplies historical migration context; this outcome concerns assessing data in empirical explanations, not demographic analysis. Measuring population change and analysing its spatial distribution require additional demographic and geographic methods.", taskFamilyIds: [populationChangeTask, spatialPatternsTask], additionalLearningItemIds: ["area_enrichment_item:d078-human-geography-population-population-measures", "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection", "area_enrichment_item:d078-human-geography-population-spatial-analysis-method", "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool"] },
        ],
      },
      {
        courseCode: "SOC 206",
        curriculumContext: "Structure of the Nigerian Society includes the geography of Nigeria and its peoples alongside social institutions and change.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 206:5", courseCode: "SOC 206", connection: "The recorded geography-of-Nigeria outcome gives a place-and-people foundation for population questions; demographic measures, projections and GIS are additional applied skills.", taskFamilyIds: [populationChangeTask, spatialPatternsTask], additionalLearningItemIds: ["area_enrichment_item:d078-human-geography-population-population-measures", "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection", "area_enrichment_item:d078-human-geography-population-spatial-analysis-method", "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool"] },
        ],
      },
      {
        courseCode: "SOC 301",
        curriculumContext: "Methods of Social Research and Statistics covers quantitative and qualitative research methods and their appropriate use.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 301:5", courseCode: "SOC 301", connection: "Distinguishing quantitative and qualitative methods helps frame geographic evidence choices; spatial-data handling and geographic analysis are additional methods.", taskFamilyIds: [spatialPatternsTask], additionalLearningItemIds: ["area_enrichment_item:d078-human-geography-population-spatial-analysis-method"] },
        ],
      },
      {
        courseCode: "SSC 401",
        curriculumContext: "Research Method II includes data collection, coding, analysis and appropriate statistics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 401:4", courseCode: "SSC 401", connection: "The statistics outcome can support quantitative population work, but demographic estimation, projection and spatial analysis must be learned separately.", taskFamilyIds: [populationChangeTask, spatialPatternsTask], additionalLearningItemIds: ["area_enrichment_item:d078-human-geography-population-population-measures", "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection", "area_enrichment_item:d078-human-geography-population-spatial-analysis-method"] },
        ],
      },
    ],
  },
  "D078:politics-governance-public-policy": {
    application: "Sociology courses on political institutions, participation and Nigerian society can inform public-policy work. Policy analysis, evaluation and stakeholder practice are added applications, not assumed professional competence.",
    courses: [
      {
        courseCode: "SOC 305",
        curriculumContext: "Political Sociology covers the social and cultural contexts of political activity, political organisations, movements and participation.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 305:1", courseCode: "SOC 305", connection: "Social and cultural context helps frame institutional and policy questions; structured policy-evidence review is an additional practice.", taskFamilyIds: [policyInstitutionsTask, policyEvidenceTask], additionalLearningItemIds: ["area_enrichment_item:d078-a03-knowledge-institutions-policy", "area_enrichment_item:d078-a03-method-policy-evidence-review"] },
          { outcomeId: "programme-outcome:sociology:SOC 305:2", courseCode: "SOC 305", connection: "Knowledge of political organisations, unions and movements can inform stakeholder and participation analysis; applied mapping and policy tools are additional learning.", taskFamilyIds: [policyInstitutionsTask, policyParticipationTask], additionalLearningItemIds: ["area_enrichment_item:d078-a03-skill-stakeholder-mapping", "area_enrichment_item:d078-a03-method-policy-evidence-review"] },
          { outcomeId: "programme-outcome:sociology:SOC 305:3", courseCode: "SOC 305", connection: "The participation outcome connects to examining citizen voice and political opinion; survey design and nonresponse analysis require additional practice.", taskFamilyIds: [policyParticipationTask, politicalSurveyTask], additionalLearningItemIds: ["area_enrichment_item:d078-a03-method-policy-evidence-review", "area_enrichment_item:d078-a03-method-programme-evaluation"] },
        ],
      },
      {
        courseCode: "SOC 206",
        curriculumContext: "Structure of the Nigerian Society covers traditional political structures and contemporary political, educational, religious and economic institutions.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 206:2", courseCode: "SOC 206", connection: "Comparing Nigerian political structures can inform institutional analysis; public-record review and policy evaluation are additional applied methods.", taskFamilyIds: [policyInstitutionsTask, policyEvidenceTask], additionalLearningItemIds: ["area_enrichment_item:d078-a03-knowledge-institutions-policy", "area_enrichment_item:d078-a03-method-policy-evidence-review"] },
          { outcomeId: "programme-outcome:sociology:SOC 206:4", courseCode: "SOC 206", connection: "The outcome supplies Nigerian institutional context for policy questions; monitoring and evaluating a programme require additional evidence and methods.", taskFamilyIds: [policyInstitutionsTask, policyEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-a03-method-programme-evaluation", "area_enrichment_item:d078-a03-skill-stakeholder-mapping"] },
        ],
      },
    ],
  },
  "D078:psychology-social-behaviour": {
    application: "Psychology and social-psychology outcomes provide concepts for understanding behaviour in social context. Measurement, behavioural study design and intervention practice are additions; these links do not confer clinical training or licensure.",
    courses: [
      {
        courseCode: "SOC 104",
        curriculumContext: "Introduction to Psychology covers biological foundations of behaviour, attitudes and personality, social-system context, and methods used in psychological studies.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 104:1", courseCode: "SOC 104", connection: "The outcome introduces biological foundations of behaviour, not biological or clinical practice; this specialisation adds socially situated research and measurement.", taskFamilyIds: [behaviouralDesignTask, behaviouralGroupsTask], additionalLearningItemIds: ["area_enrichment_item:d078-a04-method-behavioural-research-design", "area_enrichment_item:d078-a04-knowledge-identity-groups-context"] },
          { outcomeId: "programme-outcome:sociology:SOC 104:2", courseCode: "SOC 104", connection: "Attitude, personality and perception concepts can inform questions about groups and behaviour; validated, context-appropriate measurement is additional learning.", taskFamilyIds: [behaviouralGroupsTask, behaviouralInterventionTask], additionalLearningItemIds: ["area_enrichment_item:d078-a04-knowledge-identity-groups-context", "area_enrichment_item:d078-a04-method-contextual-measure-adaptation"] },
          { outcomeId: "programme-outcome:sociology:SOC 104:8", courseCode: "SOC 104", connection: "Knowing methods used in psychological studies is a starting point; selecting, conducting and evaluating a specific design requires further practice.", taskFamilyIds: [behaviouralDesignTask], additionalLearningItemIds: ["area_enrichment_item:d078-a04-method-behavioural-research-design", "area_enrichment_item:d078-a04-method-contextual-measure-adaptation"] },
        ],
      },
      {
        courseCode: "PSY 204",
        curriculumContext: "Introduction to Social Psychology includes research methods, attitudes, attribution, group dynamics, social learning and prosocial behaviour.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:PSY 204:4", courseCode: "PSY 204", connection: "The outcome identifies social-psychology research methods; evaluating reliability, validity and ethical limits in a particular study is additional practice.", taskFamilyIds: [behaviouralDesignTask, behaviouralQuantitativeTask], additionalLearningItemIds: ["area_enrichment_item:d078-a04-method-behavioural-research-design", "area_enrichment_item:d078-a04-method-contextual-measure-adaptation"] },
          { outcomeId: "programme-outcome:sociology:PSY 204:6", courseCode: "PSY 204", connection: "The course outcome names group dynamics, attitudes and social learning concepts that can frame behavioural questions; intervention design and evaluation are additional skills.", taskFamilyIds: [behaviouralGroupsTask, behaviouralInterventionTask], additionalLearningItemIds: ["area_enrichment_item:d078-a04-knowledge-identity-groups-context", "area_enrichment_item:d078-a04-method-behavioural-research-design"] },
        ],
      },
    ],
  },
  "D078:social-research-evaluation": {
    application: "Research-methods outcomes are directly useful foundations for study design, data collection and interpretation. Specialisation items add applied sampling, digital collection and programme-evaluation practice; course outcomes are not proof of individual mastery.",
    courses: [
      {
        courseCode: "SOC 301",
        curriculumContext: "Methods of Social Research and Statistics covers research designs, quantitative and qualitative methods, method choice, data integrity and ethics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 301:2", courseCode: "SOC 301", connection: "Comparing method types and limitations supports feasible study design; sampling, measurement and field implementation need applied practice.", taskFamilyIds: [researchDesignTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement"] },
          { outcomeId: "programme-outcome:sociology:SOC 301:5", courseCode: "SOC 301", connection: "Recognising quantitative and qualitative approaches informs method selection; a complete design must still match question, population, evidence and inference limits.", taskFamilyIds: [researchDesignTask, programmeEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence", "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement"] },
          { outcomeId: "programme-outcome:sociology:SOC 301:8", courseCode: "SOC 301", connection: "Research integrity and ethics apply across study stages; consent, data protection and stewardship procedures need to be practised in context.", taskFamilyIds: [researchDesignTask, programmeEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship"] },
        ],
      },
      {
        courseCode: "SSC 302",
        curriculumContext: "Research Method I covers proposal development, study-specialisation description, sampling, data-collection methods and instruments.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 302:2", courseCode: "SSC 302", connection: "Research procedures support planning a social study; turning them into a defensible sample, instrument and field protocol requires applied work.", taskFamilyIds: [researchDesignTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement", "area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection"] },
          { outcomeId: "programme-outcome:sociology:SSC 302:4", courseCode: "SSC 302", connection: "Understanding experimental, non-experimental and quasi-experimental designs helps distinguish evaluation questions; choosing and implementing a valid design is further learning.", taskFamilyIds: [researchDesignTask, programmeEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence"] },
        ],
      },
      {
        courseCode: "SSC 401",
        curriculumContext: "Research Method II covers data collection and coding, analysis against research objectives, statistics and research reporting.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SSC 401:2", courseCode: "SSC 401", connection: "Collecting and organising data is a foundation for electronic fieldwork; tool configuration, validation and safe handling are additional skills.", taskFamilyIds: [researchDesignTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection", "area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship"] },
          { outcomeId: "programme-outcome:sociology:SSC 401:4", courseCode: "SSC 401", connection: "Applying statistics supports quantitative analysis; evaluation design, outcome indicators and causal interpretation require additional methods.", taskFamilyIds: [programmeEvaluationTask], additionalLearningItemIds: ["area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence", "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement"] },
        ],
      },
    ],
  },
  "D078:sociology-social-anthropology": {
    application: "Sociology and anthropology course content grounds inquiry into people, culture, family and institutions. This specialisation adds fieldwork, survey, documentary and analytic practice; a curriculum connection does not establish that a student has demonstrated those skills.",
    courses: [
      {
        courseCode: "SOC 102",
        curriculumContext: "Introduction to Anthropology covers anthropological perspectives and methods, human origins, cultural achievement and social systems.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 102:1", courseCode: "SOC 102", connection: "Anthropological perspectives and methods give a disciplinary foundation; conducting ethical fieldwork and analysing evidence are added practical skills.", taskFamilyIds: [sociologyFieldworkTask, sociologyMixedAnalysisTask], additionalLearningItemIds: ["area_enrichment_item:d078-soc-secondary-qual-analysis", "area_enrichment_item:d078-soc-caqdas-taguette-nvivo"] },
          { outcomeId: "programme-outcome:sociology:SOC 102:3", courseCode: "SOC 102", connection: "Human origins, cultural achievement and social systems provide comparative context; locally grounded evidence collection and interpretation require further practice.", taskFamilyIds: [sociologyFieldworkTask, sociologyInterpretationTask], additionalLearningItemIds: ["area_enrichment_item:d078-soc-secondary-qual-analysis"] },
        ],
      },
      {
        courseCode: "SOC 103",
        curriculumContext: "Introduction to African Societies and Culture covers peoples and cultures in Nigeria and Africa across historical and contemporary settings.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 103:5", courseCode: "SOC 103", connection: "Knowledge of Nigerian and African peoples and cultures can guide locally grounded inquiry; sampling, interviewing and comparing sources are additional practices.", taskFamilyIds: [sociologyFieldworkTask, sociologyInterpretationTask], additionalLearningItemIds: ["area_enrichment_item:d078-soc-secondary-qual-analysis", "area_enrichment_item:d078-soc-survey-design"] },
        ],
      },
      {
        courseCode: "SOC 203",
        curriculumContext: "Sociology of the Family examines family as a social unit and institution, family functions and their change across traditional and modern settings.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 203:5", courseCode: "SOC 203", connection: "Treating family as a social unit gives a substantive focus for field inquiry; interviewing, consent and careful interpretation are additional competencies to build.", taskFamilyIds: [sociologyInterviewTask, sociologyFieldworkTask], additionalLearningItemIds: ["area_enrichment_item:d078-soc-secondary-qual-analysis", "area_enrichment_item:d078-soc-caqdas-taguette-nvivo"] },
        ],
      },
      {
        courseCode: "SOC 301",
        curriculumContext: "Methods of Social Research and Statistics covers qualitative and quantitative methods, data integrity and research ethics.",
        outcomes: [
          { outcomeId: "programme-outcome:sociology:SOC 301:8", courseCode: "SOC 301", connection: "Integrity and ethics support responsible field and documentary work; practical consent, confidentiality and audit-trail procedures must still be learned.", taskFamilyIds: [sociologyFieldworkTask, sociologyDocumentaryTask, sociologySurveyTask], additionalLearningItemIds: ["area_enrichment_item:d078-soc-secondary-qual-analysis", "area_enrichment_item:d078-soc-survey-design"] },
        ],
      },
    ],
  },
} as const;

export type D078SociologyAreaId = keyof typeof D078_SOCIOLOGY_AREA_CURRICULUM_MAP;

type ProgrammeOutcomeRecord = {
  outcomeId?: string | null;
  courseCode?: string | null;
  courseTitle?: string | null;
  studentText: string;
  courseSummary?: string | null;
  sourceLocator?: Record<string, unknown>;
};

export function sociologyCurriculumConnectionForArea(
  areaId: string,
  connection?: ProgrammeDomainConnection | null,
) {
  if (connection?.programmeId !== "programme:social-sciences:sociology") return undefined;
  const mapping = D078_SOCIOLOGY_AREA_CURRICULUM_MAP[areaId as D078SociologyAreaId];
  if (!mapping) return undefined;

  const outcomesById = new Map<string, ProgrammeOutcomeRecord>();
  for (const outcome of connection.curriculumOutcomes ?? []) {
    if (outcome.outcomeId) outcomesById.set(outcome.outcomeId, outcome);
  }
  for (const theme of connection.programmeCurriculumThemes ?? []) {
    for (const outcome of theme.programmeOutcomes ?? []) {
      if (outcome.outcomeId) outcomesById.set(outcome.outcomeId, outcome);
    }
  }

  const courses = mapping.courses.flatMap((course) => {
    const outcomes = course.outcomes.flatMap((link) => {
      const outcome = outcomesById.get(link.outcomeId);
      if (!outcome || outcome.courseCode?.trim().toUpperCase() !== link.courseCode) return [];
      return [{ ...link, outcome }];
    });
    if (!outcomes.length) return [];
    return [{ ...course, courseTitle: outcomes[0].outcome.courseTitle ?? course.courseCode, outcomes }];
  });
  return courses.length ? { ...mapping, courses } : undefined;
}

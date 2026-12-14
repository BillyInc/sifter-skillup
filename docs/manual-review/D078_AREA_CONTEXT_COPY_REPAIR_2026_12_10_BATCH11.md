# D078 Area Context Copy Repair - Batch 11

**As of:** 2026-12-10  
**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote two selectable Economics area items: reproducible research and time-series analysis/forecasting. The first now explains what another researcher must be able to rerun, distinguishes repeatable computation from correct evidence, and makes privacy and restricted-data handling explicit. The second defines time-series data, forecasts, nowcasts, repeated patterns, data versions and uncertainty in plain language.

Nine existing relationship explanations were made specific: two task links, the existing applied-econometrics prerequisite, the microdata-support link, and separate links to EViews, statsmodels, Stata, R and Python. The two task contexts were also updated. This explains tool differences and use without changing tools, ownership, items, requirement lanes, relationships, routes or sequence.

## Sources checked

- [AEA Data and Code Availability Policy](https://www.aeaweb.org/journals/data/data-code-policy/) — current economics journal policy and restricted-data handling.
- [World Bank DIME Reproducible Research](https://dimewiki.worldbank.org/Reproducible_Research) — data documentation, code and output components.
- [Forecasting: Principles and Practice, 3rd ed.](https://otexts.com/fpp3/) — accessible forecasting foundations and evaluation.
- [statsmodels ARIMA tutorial](https://www.statsmodels.org/stable/examples/notebooks/generated/autoregressive_integrated_moving_average.html), [EViews time-series tutorial](https://www.eviews.com/Learning/timeseries.html), [Stata time-series features](https://www.stata.com/features/time-series/), and [R ARIMA documentation](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/arima0.html) — software-specific capabilities and limits.
- [IMF nowcasting working paper](https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025217-source-pdf.pdf) — current-period estimates, data release delays/revisions and horizon uncertainty; its China example is not a Nigeria forecast.
- [Central Bank of Nigeria Statistics Database](https://statistics.cbn.gov.ng/shop) — official economic time-series availability by sector.

## Validation

- Two item nodes, 9 relationships, two task contexts and 9 source records updated or added.
- Protected-field hash matched; graph JSON and gzip round-trip matched.
- Runtime projection, rendered desktop/mobile review and learner comprehension remain open.

Before/after copy and relationship values are recorded in `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH11.json`.

## Copy tightening after the first census

The first copy census flagged the technical expansion of ARIMA, the word forecast in the item heading and an overlong task-context field. The heading and method description were made plainer, and the task context was shortened while retaining the estimate/check workflow. No source claims, routes or sequencing changed; before/after values are in the batch report.

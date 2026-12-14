# D078 Area Context Copy Repair - Batch 14

**As of:** 2026-12-12  
**Status:** Applied copy and existing-relationship explanation repair; rendered and learner review remain open.

## Scope and changes

Rewrote four Human Geography and Population Studies learning items about spatial thinking, source/unit/scale checks, spatial analysis, and explaining mapped patterns. Added distinct student-facing explanations for three existing optional tools: GeoDa for interactive exploratory spatial statistics, GeoPandas for scripted joins and geometry operations, and PySAL esda for Python-based exploratory spatial statistics. The items define technical words at first use and tie examples and outputs to population, services, area boundaries and social conditions.

Rewrote the four existing task links and embedded task contexts to show where each option fits in the work. Clarified the existing method-to-data-check workflow and the three existing GeoDa/GeoPandas/esda comparison links. The comparison copy explains their overlap and different jobs. No node, item type, ownership, requirement lane, selectability, edge, relationship type, route, alternative topology or sequence order changed. Every affected learning item and tool remains skippable and non-blocking.

## Sources checked

- [Office for National Statistics, Choropleth maps](https://service-manual.ons.gov.uk/data-visualisation/chart-types/choropleth-maps) — rate mapping, geographic level, and alternative chart choice; treated as practical official-statistics guidance rather than a universal method rule.
- [GeoDa Center, GeoDa: An Introduction to Spatial Data Science](https://geodacenter.github.io/docs/Geoda_tour.pdf) — spatial weights, global and local Moran analysis, and exploratory maps.
- [GeoPandas, GeoDataFrame reference](https://geopandas.org/en/stable/docs/reference/geodataframe.html) — geometry-aware Python tables, coordinate reference systems, spatial joins and overlay operations.
- [PySAL, esda user guide](https://pysal.org/esda/stable/user-guide/index.html) — global and local spatial statistics, weights and permutation inference.
- [Anselin (1995), Local Indicators of Spatial Association - LISA](https://onlinelibrary.wiley.com/doi/10.1111/j.1538-4632.1995.tb00338.x/full) - defines the LISA family and explains local statistics such as Local Moran.
- [GeoDa glossary](https://geodacenter.github.io/glossary/) - spatial weights, random reshuffling/permutations, LISA and map projections.
- [U.S. Geological Survey, Geographic information system definition](https://www.usgs.gov/faqs/what-a-geographic-information-system-gis) - defines GIS as a computer system for analyzing and displaying location-linked information.
- [GeoPandas, Projections](https://geopandas.org/en/stable/projections.html) - coordinate reference systems and how map projections represent Earth's curved surface.

## What was already correct

- The four learning items were already assigned to the right Human Geography and Population Studies area and were individually selectable, skippable and non-blocking.
- Existing tool-item links already distinguished GeoDa's clustering exploration, GeoPandas joins/layer combinations, and esda's reproducible statistics. Those explanations and comparison topology were retained.
- The sequence edge already represented the method concept followed by a focused data-check workflow; its explanation was clarified without changing direction or order.

## Validation and limits

- 7 item/tool records, 4 task-edge explanations, 4 embedded contexts, 4 workflow/comparison explanations and 8 source records were updated or added.
- Protected-field hash matched; canonical graph JSON and gzip round-trip matched.
- The runtime projection and rendered desktop/mobile acceptance remain separate checks; no browser rendering or learner-comprehension claim is made.

Before/after copy and relationship text are recorded in `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH14.json`.

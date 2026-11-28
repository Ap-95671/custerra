# NOAA county flood-report pilot

This offline pilot evaluates whether daily gauge signals or local precipitation help identify dates in independent NOAA Storm Events county records. It leaves all frozen streamflow, wildfire and debris-flow releases intact. No candidate from this study feeds operational warnings.

## Inputs and method

- The outcome is a county-date with a published NOAA record of `Flood` or `Flash Flood`. The code expands the source’s start and end dates and deduplicates overlapping county-dates. Forecast-zone and ambiguous records are excluded. Missing catalogue reports indicate unrecorded outcomes.
- Approved USGS daily mean discharge supplies lagged ratios, changes and seven-day statistics. The Daymet v4 R1 nearest 1 km cell supplies lagged one-, three- and seven-day precipitation. The source DEM elevation is recorded for each reference pixel. These point measurements do not represent basin-wide rainfall or topography. Late approvals and reanalysis revision mean that retrospectively available inputs do not establish prospective forecast availability.
- The fixed split uses four development gauges in 2023, a 2024 calibration window, and a 2025 time holdout. Willamette and San Joaquin are excluded spatial sites. Wabash and Apalachicola add a second pair of spatially held-out basins. The 2023 site-specific flow percentile supplies a pre-holdout normalization threshold. Baselines are a pooled constant, month-of-year climatology and probabilistic persistence based on the previous day’s discharge state.
- The result contains missing-input counts by site and year, Brier score, precision–recall samples, average precision, calibration bins, 14-day block bootstrap intervals and standardized feature shifts. Intervals are conditional on the selected counties and do not capture reporting bias or dependence across all sites.
- A logistic hydrology candidate and a hydrology-plus-precipitation candidate use the same complete-input rows, with calibration reserved for 2024. The training eligibility check requires at least 20 positive training days. Training contained eight positive days among 1,432 usable samples, so both candidates were withheld.

## Results

| 2025 group | Scored days | NOAA report days | Best observed baseline by Brier | Brier | Average precision for that baseline |
| --- | ---: | ---: | --- | ---: | ---: |
| Development gauges, later dates | 1,356 | 18 | Calendar-month climatology | 0.012948 | 0.05544 |
| Willamette and San Joaquin | 716 | 11 | Probabilistic persistence | 0.015206 | 0.04909 |
| Wabash and Apalachicola | 716 | 0 | Pooled constant | 0.000031 | Unavailable |

The 95% block-bootstrap interval for average precision was 0.019–0.113 for the climatology on the first group and 0.007–0.235 for persistence on the spatial group. The additional sites have no positive catalogue outcomes in this window. Those records cannot establish the ability to detect flooding in those basins. Hydrology plus rainfall needs more independently confirmed events, catchment-scale inputs and prospective testing before model selection. No deployed classifier or calibrated flood probability is released.

## Reproduction

From `ml-service`, use the installed research dependencies.

```sh
python -m research.county_flood_labels acquire /private/tmp/custerra-county-flood
cmp /private/tmp/custerra-county-flood/manifest.json ../research/county-flood-report-pilot-v1-sources.json
python -m research.county_flood_labels evaluate /private/tmp/custerra-county-flood > /private/tmp/custerra-county-flood/results.json
```

Archive SHA-256 checks detect revised upstream bytes. Compare the [pinned source manifest](county-flood-report-pilot-v1-sources.json) and [results](county-flood-report-pilot-v1-results.json) before comparing any rerun. Preserve revisions separately when original downloads change. Source definition and product documentation are available from the [NOAA archive](https://www.ncei.noaa.gov/pub/data/swdi/stormevents/csvfiles/), [USGS Water Data API](https://api.waterdata.usgs.gov/docs/) and [ORNL Daymet v4 R1](https://doi.org/10.3334/ORNLDAAC/2129).

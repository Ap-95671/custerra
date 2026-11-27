# Research methodology and dataset audit

Research question: can four contemporaneous weather measurements classify the supplied historical fire/not-fire label in a geographically and temporally held-out subset? This is retrospective label classification, not future ignition, fire spread, traveler danger, or earthquake prediction.

Dataset: Faroudja Abid (2019), *Algerian Forest Fires*, UCI, DOI [10.24432/C5KW4N](https://doi.org/10.24432/C5KW4N). [UCI provenance/license](https://archive.ics.uci.edu/dataset/547/algerian+forest+fires+dataset) was reviewed November 1, 2026. Source covers two Algerian regions in June–September 2012 and carries CC BY 4.0. Preserve attribution and identify transformations. The original CSV remains unchanged with SHA-256 `3be9ea1575c093cf6bfa7b56110cedc827aa8ca7953bf571530f8cd9990e0a0c`. The source advertises 244 rows/no missing values; local parsing quarantines malformed row 171, leaving 243 usable rows. Label ascertainment was not independently verified and should not be assumed incident ground truth.

Features are temperature (C), relative humidity (%), wind (km/h), and total daily rain (mm). FWI components/indices are excluded as potential label proxies. Full-day rain can include information from after an incident, so it cannot support advance forecasting. No terrain, fuel, ignition, suppression, road exposure or independent event inventory is present. Missing/invalid finite features are not imputed; malformed records are rejected. Class counts and dates for each partition are measured in [results.json](results.json).

Fit: Bejaia June–July, 61 rows. Calibration: Bejaia August, 31. Test: Sidi Bel Abbes September, 30. Remaining valid records are excluded under the inherited fixed protocol. No random row split, test-fitted scaler, test-driven tuning, or nearby repeated-event split is used. Geography differs between fit/calibration and test; time advances. Adjacent days remain correlated, only one season/held-out region exists, and these splits do not prove generalization. Do not invent location resolution, sensor collection protocol or label metadata absent from the source.

The frozen standardized logistic regression and regularized sigmoid calibrator both use C=1; threshold is 0.5. Comparisons include majority-class and training-frequency baselines, uncalibrated logistic and calibrated logistic. Report precision/recall/F1, ROC-AUC, average precision, Brier, five-bin ECE, confusion counts and class-conditional error rates. Calibration is evaluated independently of discrimination; a lower Brier score alone is not proof of better calibration ([scikit-learn guidance](https://scikit-learn.org/stable/modules/calibration.html)). Do not use these thirty test outcomes for post-hoc model selection and call it independent validation.

Reproduction from `ml-service` with the pinned requirements installed:

```sh
python -m research.evaluate_v2
python -m pytest -q
```

The script reproduces existing artifacts and writes `research/results.json`; it records each held-out identity, research score and whether the current inference envelope would abstain. The two historical regions/date limits remain mandatory. Out-of-envelope inputs return a null runtime score, not a confident extrapolation. No unsupported predictive claims or new data downloads were added to the UI.

## V3 predeclared diagnostic extension (4 November 2026)

Before running the extension, fix two directions: train on June–July in one region, reserve August of that region for sigmoid calibration, and test on September of the other region. Swap regions for the second direction; do not select a direction or threshold after inspecting scores. The feature list and regularization remain unchanged. The earlier direction has already been examined, so neither this extension nor the swapped direction constitutes blinded external validation.

Report each direction separately. Compute a paired, circular moving-block bootstrap of held-out daily losses (block length seven rows, 2,000 replicates, seed 20261104). The percentile interval for model Brier loss minus the fixed training-frequency baseline is descriptive uncertainty conditional on a fitted model and one small month. It does not estimate geographic generalization or future-disaster uncertainty. Do not rewrite or deploy the research-v1 model artifact. No flood/landslide model may be inferred from these labels.

Reproduce with `cd ml-service && PYTHONPATH=. python -m research.evaluate_v3`. The existing checksum, malformed-row quarantine and strict spatial/temporal partitions remain mandatory.

## Postfire debris-flow research preparation

The additional target is retrospective occurrence of runoff-generated debris flow in an observed burned watershed during a recorded storm. Graber et al. (2026) report 8,981 observations, including 1,140 observed debris flows, from 80 burns across eight western U.S. states. Their released `Response=0` label records no observed debris flow under the study's collection methods. Limited sampling, heterogeneous data sources and the use of observed storm measurements bound the conclusions. The source distinguishes these runoff processes from shallow landsliding. The release page marks the dataset CC0 1.0 Universal and credits observation contributors in the CSV. [USGS release and attribution](https://www.usgs.gov/data/usgs-runoff-generated-postfire-debris-flow-inventory).

`ml-service/research/evaluate_debris_flow.py` implements reproducible complete-case filtering, including the documented missing-data sentinel. It accepts literal region, unique fire identifier, rainfall and terrain column names from the release README. Predeclare a geographically held-out region and select documented pre-response terrain variables and one measured rainfall predictor before running. Wildfire identifiers are disjoint across training, calibration and test. A wildfire shared with a held-out region is excluded from training and calibration. The baselines are training prevalence and rainfall-only logistic regression. A rainfall-and-terrain logistic model is evaluated before and after held-out calibration. The evaluator reports confusion counts, precision and recall at a fixed 0.5 threshold, average precision, Brier loss, reliability bins, expected calibration error, regional false-positive and false-negative counts, and a paired wildfire-block bootstrap interval where at least five held-out fires are available. The JSON includes a model version and the input SHA-256.

The public release metadata was accessible on 18 November 2026. The DOI redirected to a ScienceBase access challenge and HTTP 403. The raw CSV and matching README are still required for real evaluation and feature verification. The test fixture verifies split separation, deterministic evaluation and missing-field handling. It supplies no scientific performance estimate. This experiment is isolated from all operational services.

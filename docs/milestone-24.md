# Milestone 24 — Scientific validation and research audit

Locally reproduced November 1, 2026. **RESEARCH_ONLY**; no operational inference or real-world fire-probability claim is enabled.

## Implemented

Reproduced the existing frozen scaler/logistic model and sigmoid calibration without tuning the held-out results. Added a versioned evaluation driver, reproducible metric/error calculations, per-row error/abstention audit, dataset provenance and individual model cards. Majority and training-frequency baselines, uncalibrated logistic regression and calibrated logistic regression are compared using identical partitions. The audit explicitly records missing-feature checks, small sample sizes, geographic/seasonal shift and the difference between retrospective labels and future-event prediction.

## Architecture

`ml-service/research/evaluate_v2.py` writes `research/results.json`. The API and production model path remain isolated from the research experiment. No migrations or public endpoints were added. `research/methodology.md`, `evaluation-report.md`, `error-analysis.md` and `model-card.md` contain provenance, split rules, metrics, uncertainty and release gates. `docs/ml.md` links the current audit.

## Verification

Pinned Python 3.14 environment: **5 passed**, zero failed/skipped. Source dataset: 243 valid rows, one malformed row quarantined; no missing values in accepted evaluation features. Training: 61 Bejaia June/July rows; calibration: 31 Bejaia August rows; held-out test: 30 Sidi Bel-Abbes September rows. Other rows remain excluded according to the frozen protocol. Evaluation and artifact regeneration completed.

Uncalibrated logistic test F1 0.828, Brier 0.151, with one false positive and four false negatives. Calibration worsened held-out Brier to 0.241 and produced 12 false positives among 14 negative rows at the frozen 0.5 threshold. The experimental feature-envelope filter withholds 9/30 test rows; retained results still contain eight false positives. The full denominators and all baseline metrics are published, including the frequency model's Brier 0.254. No calibrated output is marketed as a validated probability.

No frontend/backend behavior changed in this milestone; their preceding Milestone 23 results were carried forward, not rerun as new scientific evidence. Final full-stack verification is recorded in Milestone 26.

## Security, safety and limitations

UCI provenance and CC BY 4.0 attribution are documented with primary links. The two-region 2012 retrospective dataset does not establish generalization, temporal forecasting validity, global hazard coverage or traveler-specific risk. No synthetic observations were introduced into operational evidence. More independent regional/time validation and a defensible outcome label are required before even a narrow operational gate can be considered. Small-sample results cannot establish production reliability.

## Next milestone

Milestone 25: mobile/offline privacy, notification lifecycle and durable worker recovery. Scientific release remains blocked on the documented validation gates.

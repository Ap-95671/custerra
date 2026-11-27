# Milestone 24 — Reproduced evaluation

Executed November 1, 2026 using the existing pinned dependencies. Machine-readable evidence: [results.json](results.json). These are historical classification diagnostics, not operational hazard accuracy.

| Method | Precision | Recall | F1 | ROC-AUC | Average precision | Brier | ECE (5 bins) | False positive rate | False negative rate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| majority | 0.0000 | 0.0000 | 0.0000 | 0.5000 | 0.5333 | 0.5333 | 0.5333 | 0.0000 | 1.0000 |
| frequency | 0.0000 | 0.0000 | 0.0000 | 0.5000 | 0.5333 | 0.2544 | 0.0743 | 0.0000 | 1.0000 |
| logistic | 0.9231 | 0.7500 | 0.8276 | 0.8705 | 0.8977 | 0.1506 | 0.0869 | 0.0714 | 0.2500 |
| calibratedLogistic | 0.5714 | 1.0000 | 0.7273 | 0.8705 | 0.8977 | 0.2407 | 0.2226 | 0.8571 | 0.0000 |

The same held-out 30 records were used for reporting all methods, without threshold/hyperparameter retuning. The calibrated model's confusion counts (TN, FP, FN, TP) are [2, 12, 0, 16]. The classification threshold remains 0.5. Average precision is reported explicitly, rather than calling it a trapezoidal PR integral.

Runtime feature-envelope abstention accepts 21 records and withholds 9; coverage is 0.7000. Among withheld records, 5 have positive dataset labels. Accepted-subset counts and Brier score are in the JSON. Full-test metrics do not imply that the runtime returns scores for every tested row. Rejecting uncertain inputs is not proof that accepted inputs are operationally reliable.

Five Python tests passed, including provenance/split checks, model reproduction, exported inference equivalence, historical/out-of-domain rejection and error-denominator/abstention consistency. The broader Java provider/risk tests remain deterministic engineering checks, not scientific validation. No external deployment/model release occurred. One test-client deprecation warning remains.

Environment: Python 3.14.7, NumPy 2.5.4, scikit-learn 1.9.1. The original model coefficients/protocol and dataset were retained. New script: `ml-service/research/evaluate_v2.py`. No schema or live API changes.

**Release decision: RESEARCH_ONLY.** Independent incident labels, multiple seasons/regions, prospectively available predictors, prespecified repeated blocked evaluation and acceptable calibration/false-positive behavior are required before any operational integration. No connected notification path consumes this classifier. Next: Milestone 25 mobile, queue recovery and offline reliability.

## V3 diagnostic extension — 4 November 2026

`ml-service/research/evaluate_v3.py` runs the predeclared two-direction regional holdout protocol and seeded seven-day paired block bootstrap without rewriting the deployed research artifact. Each held-out September region has 30 rows. Training on Bejaia yields Brier 0.2407 and a 95% descriptive interval for Brier-minus-frequency-baseline of [-0.1310, 0.1102]. Swapping the training region yields Brier 0.2339 and interval [-0.1859, 0.0758]. Both intervals include zero; these data do not establish a reliable improvement over the baseline. Full partitions, calibration bins, confusion matrices and error identities are in `results-v3.json`.

Eight research tests pass locally, including three added checks for partition isolation, paired bootstrap reproducibility and explicit non-operational status. These folds reuse the same small historical dataset, including previously examined observations. They are diagnostics, not blinded external validation. No flood/landslide model, advance forecast or operational probability was released.

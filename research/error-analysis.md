# Error analysis

The reproduced calibrated classifier produces 12 false positives among 14 negative test labels, zero false negatives among 16 positives, two true negatives and sixteen true positives at threshold 0.5. The high false-positive rate (12/14) prevents an operational alert-relevance claim. A zero false-negative count in sixteen positives does not establish perfect detection.

Calibration is weak: five-bin ECE is about 0.223 versus about 0.074 for the frequency baseline. Its modest Brier improvement is insufficient justification for use as a real-world probability. See exact measured results and baseline comparisons in [evaluation-report.md](evaluation-report.md).

Inspect [results.json](results.json) for every held-out record's label, score and abstention flag; the original `ml-service/artifacts/evaluation.json` also identifies misclassified records. Runtime abstention and retrospective full-test metrics use different populations. Geographic/temporal generalization can only be described for the single held-out region/month; there is no evidence for global travel decisions or today's conditions.

Potential failure causes are hypotheses, not confirmed causal explanations: contemporaneous weather-label associations, small calibration sample, region/season shift and incomplete incident labels. No threshold was adjusted to hide false positives. A future study needs independently adjudicated labels, additional regions/seasons, predictors available before the target time, group-aware error slices and a new untouched holdout. Route-monitoring detection delay and missed real-world observations require a separate operational dataset; unit-test deduplication success is not a measured field detection rate.

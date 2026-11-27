# Next-day USGS high-flow benchmark

27 November 2026. This research tool estimates the chance that tomorrow’s **daily mean discharge exceeds a gauge’s 1990–1999 95th percentile**. It supports retrospective reproduction and local study inference. It measures a discharge proxy rather than verified flood occurrence, flood extent, or flood damage.

## Dataset and partitions

Six U.S. gauges supplied 76,704 approved daily means for 1990–2024 through OGC daily values, with parameter `00060` and statistic `00003`. Input files are byte-addressed in the [dataset manifest](streamflow-dataset-v1.json). Reacquisition can produce a different digest if USGS revises values or response metadata. Retain the raw files captured for a particular result. [USGS water data documentation](https://api.waterdata.usgs.gov/docs/ogcapi)

- The 1990–1999 period supplies one reference threshold per gauge, including the two held-out gauges. Historical reference observations at those gauges are a deliberate deployment assumption. Their training-period predictors and labels do not enter model fitting.
- Four Eastern and Midwestern gauges provide 18,996 training examples from 2000–2012, 4,380 selection examples from 2013–2015, and 4,384 calibration examples from 2016–2018.
- The 2019–2024 time holdout contains 8,768 examples, including 357 exceedances. The Oregon and California time-and-site holdout contains 4,384 examples, including 145 exceedances.
- Predictors are available through the previous day's observation and include the past seven daily means, changes, normalized rolling means and maximums, and seasonal harmonics. The loader rejects partial responses, conflicting daily values, and missing holdout coverage. A missing predictor day excludes its example. A blocked fixture tests future-data exclusion.

## Results

| Holdout | Model | Brier score | Average precision |
| --- | --- | ---: | ---: |
| Time | Calibrated persistence transition | 0.01892 | 0.5440 |
| Time | Logistic | 0.01412 | 0.8091 |
| Time | Boosted trees | 0.01279 | 0.8552 |
| Time and held-out sites | Calibrated persistence transition | 0.00605 | 0.8499 |
| Time and held-out sites | Logistic | 0.00506 | 0.9816 |
| Time and held-out sites | Boosted trees | 0.00376 | 0.9823 |

Persistence estimates historical transition frequencies from the training split. The learned models were selected by validation Brier score, then calibrated on the separate calibration years. The [machine-readable evaluation](streamflow-evaluation-v1.json) records parameters, calibration bins, precision, recall, and gauge-year resampling intervals. For boosted trees, the Brier interval was 0.00868–0.01646 in the time holdout and 0.00196–0.00568 in the two-site holdout. Gauge-year bootstrapping measures variation within this sampled test population and gives limited evidence about new basins.

## Reproduction

From `ml-service`, use its pinned research dependencies and keep data and runs in new local directories.

```sh
python -m research.streamflow_benchmark acquire /path/to/new-usgs-archive
OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2 python -m research.streamflow_benchmark evaluate /path/to/new-usgs-archive /path/to/new-evaluation
python -m research.streamflow_benchmark infer ../research/streamflow-logistic-v1.json daily-mean-flow.csv 14191000 2024-12-30
```

The inference CSV uses `date,daily_mean_cfs` and needs at least seven consecutive days through the cutoff. The [versioned logistic artifact](streamflow-logistic-v1.json) carries scaling, coefficients, calibration and the archive manifest hash. It uses JSON and can be inspected independently. The boosted candidate is reproduced from the evaluation script and frozen source archive.

Rainfall, soil moisture, basin terrain, dam operations, snowmelt, and verified flood consequences are outside the input contract. The two held-out sites give limited geographic evidence. A production candidate requires prospective validation, verified flood outcomes, basin-wide evaluation, drift checks, and independent review. The experiment has no route to the alert dispatcher.

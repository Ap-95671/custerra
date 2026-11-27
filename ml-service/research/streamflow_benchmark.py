"""Reproduce an isolated next-day high-flow experiment on approved USGS daily means."""
import argparse
import csv
import hashlib
import io
import json
import math
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

COLLECTION = "https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items"
VERSION = "usgs-daily-mean-flow-1990-2024-v1"
GAUGES = {
    "01646500": "development",  # Potomac at Point of Rocks
    "01463500": "development",  # Delaware at Trenton
    "02037500": "development",  # James near Richmond
    "05454500": "development",  # Iowa River at Iowa City
    "14191000": "spatial_holdout",  # Willamette at Salem
    "11303500": "spatial_holdout",  # San Joaquin near Vernalis
}
ONE_DAY = timedelta(days=1)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(gauge, first=date(1990, 1, 1), last=date(2024, 12, 31), limit=15000):
    query = urlencode({
        "monitoring_location_id": f"USGS-{gauge}", "parameter_code": "00060", "statistic_id": "00003",
        "datetime": f"{first}/{last}", "limit": limit, "f": "json",
    })
    uri = f"{COLLECTION}?{query}"
    if urlparse(uri).hostname != "api.waterdata.usgs.gov":
        raise ValueError("Unexpected data source.")
    with build_opener(NoRedirect).open(Request(uri, headers={
        "Accept": "application/geo+json, application/json", "User-Agent": "Custerra research (bounded USGS daily data)",
    }), timeout=60) as response:
        data = response.read(15_000_001)
    if len(data) > 15_000_000:
        raise ValueError("Response exceeds the fixed archive limit.")
    return data, uri


def approved_rows(data, gauge, first=date(1990, 1, 1), last=date(2024, 12, 31), minimum=7500):
    document = json.loads(data)
    if document.get("type") != "FeatureCollection" or any(link.get("rel") == "next" for link in document.get("links", [])):
        raise ValueError(f"Incomplete archive for {gauge}.")
    rows = {}
    for feature in document["features"]:
        fields = feature["properties"]
        if (fields.get("monitoring_location_id") != f"USGS-{gauge}" or fields.get("parameter_code") != "00060"
                or fields.get("statistic_id") != "00003" or fields.get("unit_of_measure") not in {"ft3/s", "ft^3/s"}):
            raise ValueError(f"Unexpected measurement at {gauge}.")
        status = fields.get("approval_status", fields.get("approvals_status", []))
        if isinstance(status, str):
            status = [status]
        if not status or any(item.lower() != "approved" for item in status):
            continue
        if fields.get("value") is None:
            continue
        value = float(fields["value"])
        if not math.isfinite(value) or value < 0:
            continue
        when = date.fromisoformat(fields["time"][:10])
        if not first <= when <= last or when in rows and rows[when] != value:
            raise ValueError(f"Ambiguous daily means at {gauge}.")
        rows[when] = value
    if len(rows) < minimum:
        raise ValueError(f"Insufficient approved data at {gauge}: {len(rows)} days.")
    return rows


def acquire(out):
    out.mkdir(parents=True, exist_ok=False)
    manifest = {"version": VERSION, "records": {}}
    for gauge, group in GAUGES.items():
        payload, uri = fetch(gauge)
        rows = approved_rows(payload, gauge)
        raw = out / f"{gauge}.geojson"
        raw.write_bytes(payload)
        manifest["records"][gauge] = {"partition": group, "url": uri,
                                       "rawSha256": hashlib.sha256(payload).hexdigest(), "approvedDays": len(rows)}
        print(f"{gauge} {len(rows)} approved days", flush=True)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")


def features(values, day, threshold):
    history = [values.get(day - index * ONE_DAY) for index in range(7)]
    if any(value is None for value in history):
        return None
    recent = np.log1p(np.asarray(history) / threshold)
    phase = 2 * math.pi * (day.timetuple().tm_yday - 1) / 365.25
    return [recent[0], recent[0] - recent[1], recent[0] - recent[3], np.mean(recent), max(recent),
            math.sin(phase), math.cos(phase)]


def split(raw):
    partitions = {name: [] for name in ["train", "validation", "calibration", "holdout_time", "holdout_sites"]}
    thresholds = {}
    for gauge, values in raw.items():
        prior = [flow for when, flow in values.items() if when.year < 2000]
        if len(prior) < 2500:
            raise ValueError(f"Insufficient reference-period data at {gauge}.")
        threshold = float(np.quantile(prior, .95))
        if threshold <= 0:
            raise ValueError("The gauge reference must have positive high-flow levels.")
        thresholds[gauge] = threshold
        for date_of_label, flow in sorted(values.items()):
            year = date_of_label.year
            if year < 2000:
                continue
            if GAUGES[gauge] == "spatial_holdout":
                if year < 2019:
                    continue
                part = "holdout_sites"
            else:
                part = "train" if year <= 2012 else "validation" if year <= 2015 else "calibration" if year <= 2018 else "holdout_time"
            at = date_of_label - ONE_DAY
            predictors = features(values, at, threshold)
            if predictors is not None:
                partitions[part].append((gauge, year, predictors, int(flow > threshold), int(values[at] > threshold)))
    for gauge, group in GAUGES.items():
        holdout = "holdout_sites" if group == "spatial_holdout" else "holdout_time"
        if sum(row[0] == gauge for row in partitions[holdout]) < 1800:
            raise ValueError(f"Insufficient holdout coverage at {gauge}.")
    return partitions, thresholds


def matrix(items):
    return np.asarray([row[2] for row in items]), np.asarray([row[3] for row in items])


def logit(probability):
    clipped = np.clip(probability, 1e-6, 1 - 1e-6)
    return np.log(clipped / (1 - clipped)).reshape(-1, 1)


def metrics(items, probability):
    _, actual = matrix(items)
    predicted = probability >= .5
    true_positive = int(np.sum((actual == 1) & predicted))
    blocks = {}
    for index, (gauge, year, *_rest) in enumerate(items):
        blocks.setdefault((gauge, year), []).append(index)
    groups = list(blocks.values())
    rng = np.random.default_rng(23)
    bootstrapped_brier = []
    for _ in range(200):
        sample = np.concatenate([groups[index] for index in rng.integers(len(groups), size=len(groups))])
        bootstrapped_brier.append(brier_score_loss(actual[sample], probability[sample]))
    calibration = []
    edges = np.linspace(0, 1, 6)
    for lower, upper in zip(edges[:-1], edges[1:]):
        mask = (probability >= lower) & ((probability < upper) | (probability == 1) & (upper == 1))
        if mask.any():
            calibration.append({"rows": int(mask.sum()), "predicted": float(probability[mask].mean()),
                                "observed": float(actual[mask].mean())})
    return {
        "rows": len(items), "events": int(actual.sum()), "brier": float(brier_score_loss(actual, probability)),
        "averagePrecision": float(average_precision_score(actual, probability)),
        "precisionAtHalf": true_positive / max(1, int(predicted.sum())),
        "recallAtHalf": true_positive / max(1, int(actual.sum())),
        "brierGaugeYearResamplingInterval": np.quantile(bootstrapped_brier, [.025, .975]).tolist(),
        "calibrationBins": calibration,
    }


def evaluate(dataset, out):
    manifest_data = (dataset / "manifest.json").read_bytes()
    manifest = json.loads(manifest_data)
    if manifest["version"] != VERSION or set(manifest["records"]) != set(GAUGES):
        raise ValueError("Unsupported archive manifest.")
    raw = {}
    for gauge in GAUGES:
        data = (dataset / f"{gauge}.geojson").read_bytes()
        if hashlib.sha256(data).hexdigest() != manifest["records"][gauge]["rawSha256"]:
            raise ValueError(f"Digest mismatch at {gauge}.")
        raw[gauge] = approved_rows(data, gauge)
    parts, thresholds = split(raw)
    train_x, train_y = matrix(parts["train"])
    validation_x, validation_y = matrix(parts["validation"])
    calibration_x, calibration_y = matrix(parts["calibration"])
    searches = {
        "logistic": [(str(c), make_pipeline(StandardScaler(), LogisticRegression(C=c))) for c in [.1, 1., 10.]],
        "boosted_trees": [(str(leaves), HistGradientBoostingClassifier(max_leaf_nodes=leaves, max_iter=150,
                           learning_rate=.06, early_stopping=False, random_state=23)) for leaves in [7, 15, 31]],
    }
    selected = {}
    trials = {}
    for family, candidates in searches.items():
        scored = []
        for name, estimator in candidates:
            estimator.fit(train_x, train_y)
            score = float(brier_score_loss(validation_y, estimator.predict_proba(validation_x)[:, 1]))
            scored.append((score, name, estimator))
        _, name, estimator = min(scored, key=lambda trial: trial[0])
        calibration = LogisticRegression(C=1e4).fit(logit(estimator.predict_proba(calibration_x)[:, 1]), calibration_y)
        selected[family] = (name, estimator, calibration)
        trials[family] = [{"parameter": value, "validationBrier": score} for score, value, _ in scored]
    persistence = {}
    for today in [0, 1]:
        daily = [row[3] for row in parts["train"] if row[4] == today]
        persistence[today] = (1 + sum(daily)) / (2 + len(daily))
    results = {}
    for holdout in ["holdout_time", "holdout_sites"]:
        items = parts[holdout]
        holdout_x, _ = matrix(items)
        results[holdout] = {"persistence": metrics(items, np.asarray([persistence[item[4]] for item in items]))}
        for name, (_, estimator, calibration) in selected.items():
            raw_value = estimator.predict_proba(holdout_x)[:, 1]
            results[holdout][name] = metrics(items, calibration.predict_proba(logit(raw_value))[:, 1])
    parameter, model, calibration = selected["logistic"]
    scaler = model.named_steps["standardscaler"]
    logistic = model.named_steps["logisticregression"]
    published = {"modelVersion": "high-flow-logistic-v1", "dataset": VERSION,
                 "archiveManifestSha256": hashlib.sha256(manifest_data).hexdigest(), "referenceP95": thresholds,
                 "scalerMean": scaler.mean_.tolist(), "scalerScale": scaler.scale_.tolist(),
                 "coefficients": logistic.coef_[0].tolist(), "intercept": float(logistic.intercept_[0]),
                 "calibrationSlope": float(calibration.coef_[0, 0]), "calibrationIntercept": float(calibration.intercept_[0]),
                 "regularization": parameter}
    out.mkdir(parents=True, exist_ok=False)
    (out / "logistic.json").write_text(json.dumps(published, indent=2) + "\n", encoding="utf8")
    report = {"archiveManifestSha256": published["archiveManifestSha256"], "trials": trials,
              "partitions": {key: len(value) for key, value in parts.items()}, "holdouts": results,
              "limitations": "Exploratory historical next-day high discharge. Excludes meteorology, verified flood outcomes and prospective validation."}
    (out / "evaluation.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")


def infer(model_file, data_file, gauge, cutoff):
    model = json.loads(model_file.read_text(encoding="utf8"))
    if model["modelVersion"] != "high-flow-logistic-v1":
        raise ValueError("Unsupported JSON model version.")
    values = {}
    for row in csv.DictReader(io.StringIO(data_file.read_text(encoding="utf8"))):
        when = date.fromisoformat(row["date"])
        flow = float(row["daily_mean_cfs"])
        if when in values or not math.isfinite(flow) or flow < 0:
            raise ValueError("Duplicate date or invalid flow.")
        values[when] = flow
    threshold = model["referenceP95"][gauge]
    predictors = features(values, cutoff, threshold)
    if predictors is None:
        raise ValueError("Seven consecutive available daily means through the cutoff are required.")
    probability = logistic_probability(model, predictors)
    return {"model": model["modelVersion"], "gauge": gauge, "targetDate": str(cutoff + ONE_DAY),
            "referenceThresholdCfs": threshold, "historicalModelProbability": probability,
            "classification": "research high-flow indicator"}


def logistic_probability(model, predictors):
    standard = (np.asarray(predictors) - model["scalerMean"]) / model["scalerScale"]
    score = float(standard @ model["coefficients"] + model["intercept"])
    score = float(np.clip(score, logit([1e-6])[0, 0], logit([1 - 1e-6])[0, 0]))
    calibrated = model["calibrationSlope"] * score + model["calibrationIntercept"]
    # Avoid overflow without changing the calibrated probabilities in the representable range.
    return 1 / (1 + math.exp(-calibrated)) if calibrated >= 0 else math.exp(calibrated) / (1 + math.exp(calibrated))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="operation")
    commands.add_parser("acquire").add_argument("out", type=Path)
    training = commands.add_parser("evaluate")
    training.add_argument("dataset", type=Path)
    training.add_argument("out", type=Path)
    inference = commands.add_parser("infer")
    inference.add_argument("model", type=Path)
    inference.add_argument("daily_values", type=Path)
    inference.add_argument("gauge", choices=GAUGES)
    inference.add_argument("cutoff", type=date.fromisoformat)
    args = parser.parse_args()
    if args.operation == "acquire":
        acquire(args.out)
    elif args.operation == "evaluate":
        evaluate(args.dataset, args.out)
    else:
        print(json.dumps(infer(args.model, args.daily_values, args.gauge, args.cutoff)))

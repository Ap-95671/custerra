"""Offline comparison of gauge and precipitation signals with independent NOAA county reports."""

import argparse
from collections import Counter, defaultdict
import csv
from datetime import date, timedelta
import gzip
from hashlib import sha256
import io
import json
import re
from pathlib import Path
import time
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve
from sklearn.preprocessing import StandardScaler

from .streamflow_benchmark import GAUGES, ONE_DAY, NoRedirect, approved_rows, fetch, features

VERSION = "noaa-county-flood-report-pilot-v1"
FIRST, LAST = date(2023, 1, 1), date(2025, 12, 31)
SITES = {**GAUGES, "03335500": "additional_basin", "02358000": "additional_basin"}
STORMS = "https://www.ncei.noaa.gov/pub/data/swdi/stormevents/csvfiles/"
SITE_METADATA = "https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/"
DAYMET = "https://daymet.ornl.gov/single-pixel/api/data"
EVENT_TYPES = {"Flood", "Flash Flood"}


def document(url, limit):
    if urlsplit(url).hostname not in {"api.waterdata.usgs.gov", "www.ncei.noaa.gov", "daymet.ornl.gov"}:
        raise ValueError("Unexpected research archive source")
    with build_opener(NoRedirect).open(Request(url, headers={"User-Agent": "Custerra flood outcome research"}), timeout=90) as response:
        raw = response.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Source response exceeds its configured bound")
    return raw


def identity(raw):
    return sha256(raw).hexdigest()


def site_metadata(raw, gauge):
    data = json.loads(raw)
    props = data["properties"]
    if data["geometry"]["type"] != "Point" or data.get("id") != "USGS-" + gauge:
        raise ValueError("Unexpected site metadata identity")
    x, y = data["geometry"]["coordinates"]
    county = (int(props["state_code"]), int(props["county_code"]))
    if not (-180 <= x <= 180 and -90 <= y <= 90 and 0 < county[0] <= 56 and 0 < county[1] <= 999):
        raise ValueError("Invalid site reference")
    return {"latitude": y, "longitude": x, "county": county, "name": props["monitoring_location_name"],
            "countyName": props["county_name"], "huc": props.get("hydrologic_unit_code")}


def acquire(root):
    root.mkdir(parents=True, exist_ok=True)
    manifest = {"version": VERSION, "sources": {}}

    def keep(name, url, limit, download=None):
        path = root / name
        raw = path.read_bytes() if path.exists() else (document(url, limit) if download is None else download())
        if not raw or len(raw) > limit:
            raise ValueError(f"Invalid archive size for {name}")
        if not path.exists():
            path.write_bytes(raw)
        manifest["sources"][name] = {"url": url, "sha256": identity(raw), "bytes": len(raw)}
        return raw

    for year in range(FIRST.year, LAST.year + 1):
        keep(f"storm-events-{year}.csv.gz", STORMS + f"StormEvents_details-ftp_v1.0_d{year}_c20261119.csv.gz", 35_000_000)
    for gauge in SITES:
        site = site_metadata(keep(f"site-{gauge}.geojson", SITE_METADATA + f"USGS-{gauge}?f=json", 100_000), gauge)
        query = urlencode({"lat": site["latitude"], "lon": site["longitude"], "vars": "prcp", "years": "2023,2024,2025"})
        keep(f"rain-{gauge}.csv", f"{DAYMET}?{query}", 350_000)
        flow_query = urlencode({"monitoring_location_id": f"USGS-{gauge}", "parameter_code": "00060",
            "statistic_id": "00003", "datetime": f"{FIRST}/{LAST}", "limit": 1500, "f": "json"})
        url = f"https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items?{flow_query}"
        keep(f"flow-{gauge}.geojson", url, 3_000_000, lambda: fetch(gauge, FIRST, LAST, 1500)[0])
        print(f"Acquired source inputs for {gauge}", flush=True)
        time.sleep(.6)
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


def flood_days(paths, counties):
    dates = defaultdict(set)
    event_counts = defaultdict(set)
    for file in paths:
        with gzip.open(file, "rt", encoding="latin-1", newline="") as raw:
            for row in csv.DictReader(raw):
                if row["EVENT_TYPE"] not in EVENT_TYPES or row["CZ_TYPE"] != "C" or not row["CZ_FIPS"].isdigit() or not row["STATE_FIPS"].isdigit():
                    continue
                county = (int(row["STATE_FIPS"]), int(row["CZ_FIPS"]))
                if county not in counties:
                    continue
                begin = row["BEGIN_YEARMONTH"]
                end = row["END_YEARMONTH"]
                start = date(int(begin[:4]), int(begin[4:]), int(row["BEGIN_DAY"]))
                through = date(int(end[:4]), int(end[4:]), int(row["END_DAY"]))
                if not start <= through <= start + timedelta(days=366):
                    raise ValueError("Unexpected NOAA report duration")
                for step in range((min(through, LAST) - max(start, FIRST)).days + 1):
                    when = max(start, FIRST) + step * ONE_DAY
                    dates[county].add(when)
                    event_counts[(county, when.year)].add(int(row["EVENT_ID"]))
    return dates, {key: len(values) for key, values in event_counts.items()}


def rain_values(raw):
    lines = raw.decode("utf-8-sig").splitlines()
    marker = next((index for index, line in enumerate(lines) if line.startswith("year,yday,")), None)
    if marker is None:
        raise ValueError("Missing Daymet daily precipitation header")
    rows = {}
    for row in csv.DictReader(io.StringIO("\n".join(lines[marker:]))):
        year = int(row["year"])
        ordinal = int(row["yday"])
        value = float(row["prcp (mm/day)"])
        when = date(year, 1, 1) + (ordinal - 1) * ONE_DAY
        if not FIRST <= when <= LAST or not 1 <= ordinal <= 365 or when in rows:
            raise ValueError("Invalid Daymet calendar")
        if np.isfinite(value) and value >= 0:
            rows[when] = value
    return rows


def score(actual, prediction, blocks, rng):
    brier = float(brier_score_loss(actual, prediction))
    ap = float(average_precision_score(actual, prediction)) if actual.sum() else None
    ci = []
    ap_ci = []
    by_site = defaultdict(list)
    for key, rows in blocks.items():
        by_site[key[0]].append(rows)
    for _ in range(250):
        sample = np.concatenate([np.concatenate([periods[index] for index in rng.integers(len(periods), size=len(periods))])
                                 for periods in by_site.values()])
        ci.append(brier_score_loss(actual[sample], prediction[sample]))
        if actual[sample].sum():
            ap_ci.append(average_precision_score(actual[sample], prediction[sample]))
    bins = []
    for lower, upper in zip((0, .01, .025, .05, .10, .25), (.01, .025, .05, .10, .25, 1.0001)):
        mask = (prediction >= lower) & (prediction < upper)
        if mask.any():
            bins.append({"count": int(mask.sum()), "meanScore": float(prediction[mask].mean()), "reportRate": float(actual[mask].mean())})
    curve = []
    if ap is not None:
        precision, recall, thresholds = precision_recall_curve(actual, prediction)
        for index in sorted(set(np.linspace(0, len(thresholds)-1, min(12, len(thresholds)), dtype=int))):
            curve.append({"threshold": float(thresholds[index]), "precision": float(precision[index]), "recall": float(recall[index])})
    return {"brier": brier, "brier95": np.percentile(ci,[2.5,97.5]).tolist(),
            "averagePrecision": ap, "averagePrecision95": np.percentile(ap_ci,[2.5,97.5]).tolist() if len(ap_ci)>=100 else None,
            "calibrationBins": bins, "precisionRecallSample": curve}


def infer(model, values):
    scaled = (np.asarray(values) - model["mean"]) / model["scale"]
    score = scaled @ np.asarray(model["coefficients"]) + model["intercept"]
    scale, offset = model["calibration"]
    return 1 / (1 + np.exp(-np.clip(score * scale + offset, -40, 40)))


def fit(matrix, target, train, calibration, columns):
    fields = matrix[:,columns]
    if len(np.unique(target[train])) < 2 or target[train].sum() < 20:
        return None
    scaler = StandardScaler().fit(fields[train])
    model = LogisticRegression(C=.2, max_iter=500, random_state=2026).fit(scaler.transform(fields[train]), target[train])
    recalibration = [1., 0.]
    calibrated = calibration.any() and 5 <= target[calibration].sum() < calibration.sum()
    if calibrated:
        raw = model.decision_function(scaler.transform(fields[calibration])).reshape(-1, 1)
        adjustment = LogisticRegression(C=1., max_iter=500, random_state=2026).fit(raw, target[calibration])
        recalibration = [float(adjustment.coef_[0, 0]), float(adjustment.intercept_[0])]
    return {"columns": columns, "mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
            "coefficients": model.coef_[0].tolist(), "intercept": float(model.intercept_[0]),
            "calibration": recalibration, "calibratedOn2024": bool(calibrated)}


def evaluate(root):
    manifest_raw = (root / "manifest.json").read_bytes()
    manifest = json.loads(manifest_raw)
    if manifest["version"] != VERSION:
        raise ValueError("Unexpected manifest version")

    def verified(name):
        raw = (root / name).read_bytes()
        if identity(raw) != manifest["sources"][name]["sha256"]:
            raise ValueError("Research input checksum mismatch")
        return raw

    sites = {gauge: site_metadata(verified(f"site-{gauge}.geojson"), gauge) for gauge in SITES}
    paths = [root / f"storm-events-{year}.csv.gz" for year in range(2023, 2026)]
    for item in paths:
        verified(item.name)
    reports, episode_counts = flood_days(paths, {site["county"] for site in sites.values()})
    rows = []
    trend = {}
    pooled_month = Counter()
    pooled_exposure = Counter()
    for gauge, site in sites.items():
        for step in range((LAST - FIRST).days + 1):
            day = FIRST + step * ONE_DAY
            if day.year == 2025 or SITES[gauge] != "development":
                continue
            pooled_exposure[day.month] += 1
            pooled_month[day.month] += day in reports[site["county"]]
        rain_document = verified(f"rain-{gauge}.csv")
        rain = rain_values(rain_document)
        elevation = re.search(rb"(?m)^Elevation: (-?[0-9]+(?:\.[0-9]+)?) meters\s*$",rain_document)
        site["daymetPixelElevationMetres"] = float(elevation[1]) if elevation else None
        flow = approved_rows(verified(f"flow-{gauge}.geojson"), gauge, FIRST, LAST, minimum=1)
        ref = [reading for day, reading in flow.items() if day.year == 2023]
        threshold = float(np.percentile(ref,95)) if len(ref)>=250 else None
        count = Counter()
        for step in range((LAST-FIRST).days + 1):
            day = FIRST + step * ONE_DAY
            y = int(day in reports[site["county"]])
            count[f"{day.year}_sourceReportDays"] += y
            history = [rain.get(day - index * ONE_DAY) for index in range(1, 8)]
            rain_missing = any(item is None for item in history)
            flow_features = features(flow, day - ONE_DAY, threshold) if threshold and threshold > 0 else None
            count[f"{day.year}_missingRainInputDays"] += rain_missing
            count[f"{day.year}_missingFlowInputDays"] += flow_features is None
            if rain_missing or flow_features is None:
                continue
            count[f"{day.year}_scoredDays"] += 1
            count[f"{day.year}_scoredReportDays"] += y
            rows.append((gauge, day, y, list(flow_features) + [np.log1p(history[0]), np.log1p(sum(history[:3])), np.log1p(sum(history))],
                         int(flow[day - ONE_DAY] > threshold)))
        trend[gauge] = {"site": site, "split": SITES[gauge], "2023ReferenceFlowP95": threshold, "counts": dict(count),
            "distinctNOAAEventIds": {str(year): episode_counts.get((site["county"], year), 0) for year in range(2023, 2026)}}

    actual = np.array([row[2] for row in rows])
    matrix = np.asarray([row[3] for row in rows])
    train = np.array([row[1].year == 2023 and SITES[row[0]]=="development" for row in rows])
    validation = np.array([row[1].year == 2024 and SITES[row[0]]=="development" for row in rows])
    if not train.any() or not validation.any():
        raise ValueError("Insufficient isolated development records")
    models = {name: fit(matrix, actual, train, validation, columns)
              for name, columns in [("hydrology", list(range(7))), ("hydrologyAndRain", list(range(10)))]}
    trained_target = float(actual[train].mean())
    # Estimate probabilities for yesterday above or below the site's pre-2025 discharge threshold.
    persistence = {}
    for label in (0, 1):
        flags = np.array([row[4]==label for row in rows])
        support = train & flags
        persistence[label] = (float(actual[support].sum()) + .5) / (int(support.sum()) + 1)
    compared = {}
    for group in ["development", "spatial_holdout", "additional_basin"]:
        indices = [index for index, row in enumerate(rows) if row[1].year == 2025 and SITES[row[0]] == group]
        if not indices:
            compared[group] = {"count": 0}
            continue
        observations = actual[indices]
        local_blocks = defaultdict(list)
        local_rows = [rows[index] for index in indices]
        for index, (gauge, day, _, _, _) in enumerate(local_rows):
            local_blocks[(gauge, (day - date(2025,1,1)).days // 14)].append(index)
        probabilities = {
            "trainingConstant": np.full(len(indices), trained_target),
            "seasonalClimatology": np.asarray([(pooled_month[row[1].month]+.5)/(pooled_exposure[row[1].month]+1) for row in local_rows]),
            "probabilisticPersistence": np.asarray([persistence[row[4]] for row in local_rows]),
        }
        for name, model in models.items():
            if model is not None:
                probabilities[name] = infer(model, matrix[indices][:,model["columns"]])
        compared[group] = {"count": len(indices), "reportDays": int(observations.sum()),
            "scores": {name: score(observations, predicted, local_blocks, np.random.default_rng(20261128))
                       for name, predicted in probabilities.items()},
            "featureMeanShiftInTrainingStdDev": ((matrix[indices].mean(axis=0)-matrix[train].mean(axis=0))
                / np.maximum(matrix[train].std(axis=0),.00001)).tolist()}
    return {"version": VERSION, "classification": "RESEARCH_ONLY_COUNTY_REPORT_ASSOCIATION",
        "sourceManifestSha256": identity(manifest_raw), "2023TrainingRows": int(train.sum()),
        "2023TrainingReportDays": int(actual[train].sum()), "2024ValidationRows": int(validation.sum()),
        "2024ValidationReportDays": int(actual[validation].sum()), "2025Holdouts": compared, "sites": trend,
        "trainedModels": models,
        "featureNames": ["priorDayRelativeLogFlow","oneDayLogFlowChange","threeDayLogFlowChange",
            "sevenDayMeanLogFlow","sevenDayPeakLogFlow","seasonalSine","seasonalCosine",
            "oneDayLogPrecipitation","threeDayLogPrecipitation","sevenDayLogPrecipitation"],
        "limitations": [
            "The target is a NOAA county record for Flood or Flash Flood. County nonreports are catalogue outcomes, not verified absence of local inundation.",
            "The nearest Daymet precipitation cell is a local research proxy, not watershed rainfall. Retrospective gridded precipitation and approved gauge data have publication delays.",
            "Spatial holdouts share common weather patterns and contain few independent event episodes. Block intervals do not capture archive bias or all cross-site dependence.",
            "This pilot is isolated from operational warnings. It does not validate inundation, structural damage or individual safety."]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("acquire", "evaluate"))
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    if args.command == "acquire":
        acquire(args.archive)
    else:
        print(json.dumps(evaluate(args.archive), indent=2, allow_nan=False))

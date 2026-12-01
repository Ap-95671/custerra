import csv
from datetime import date
import gzip

import numpy as np

from research.county_flood_labels import flood_days, infer, rain_values


def test_county_reports_keep_local_dates_and_deduplicate_episodes(tmp_path):
    archive = tmp_path / "archive.csv.gz"
    headers = ["EVENT_TYPE", "CZ_TYPE", "CZ_FIPS", "STATE_FIPS", "BEGIN_YEARMONTH", "END_YEARMONTH", "BEGIN_DAY", "END_DAY", "EVENT_ID"]
    with gzip.open(archive, "wt", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(headers)
        writer.writerow(["Flood", "C", "157", "18", "202504", "202504", 8, 9, 123])
        writer.writerow(["Flood", "C", "157", "18", "202504", "202504", 9, 10, 123])
        writer.writerow(["Flash Flood", "Z", "157", "18", "202504", "202504", 11, 11, 345])
    days, events = flood_days([archive], {(18, 157)})
    assert days[(18, 157)] == {date(2025, 4, 8), date(2025, 4, 9), date(2025, 4, 10)}
    assert events[((18, 157), 2025)] == 1


def test_daymet_leap_end_and_missing_values_remain_unscored():
    rows = rain_values(b"Daymet fixture\nyear,yday,prcp (mm/day)\n2024,365,2.5\n2025,1,-9999\n")
    assert rows == {date(2024, 12, 30): 2.5}


def test_serialized_model_parameters_support_reproducible_inference():
    artifact = {"mean": [1.], "scale": [2.], "coefficients": [3.], "intercept": -3., "calibration": [2., 0.]}
    predictions = infer(artifact, [[3.], [5.]])
    np.testing.assert_allclose(predictions, [0.5, 1 / (1 + np.exp(-6))])

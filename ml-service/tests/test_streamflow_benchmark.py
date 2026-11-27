from datetime import date, timedelta

from research.streamflow_benchmark import features


def test_streamflow_features_use_only_seven_consecutive_past_days():
    cutoff = date(2020, 3, 2)
    series = {cutoff - timedelta(days=index): float(index + 1) for index in range(7)}
    result = features(series, cutoff, threshold=10.0)
    series[cutoff + timedelta(days=1)] = 1e7
    assert features(series, cutoff, threshold=10.0) == result
    del series[cutoff - timedelta(days=4)]
    assert features(series, cutoff, threshold=10.0) is None

from datetime import datetime, timezone
import json
from pathlib import Path
from runpy import run_path
import unittest


snapshot = run_path(str(Path(__file__).resolve().parents[1] / "snapshot-nhc-advisories.py"))["snapshot"]
RETRIEVED = datetime(2017,9,10,8,0,tzinfo=timezone.utc)


class NhcSnapshotTests(unittest.TestCase):
    def test_documented_storm_center_and_product_keep_their_own_meanings(self):
        storm = {"id":"al112017","classification":"HU","name":"Irma","latitude_numeric":22.9,"longitude_numeric":-79.9,
            "lastUpdate":"2017-09-09T16:00:00.000Z","publicAdvisory":{"advNum":"042","issuance":"2017-09-09T15:00:00.000Z",
            "url":"https://www.hurricanes.gov/archive/2017/al11/al112017.public.042.shtml"}}
        raw = json.dumps({"activeStorms":[storm]}).encode()
        one = snapshot(raw,RETRIEVED)["storms"][0]
        self.assertEqual(one["reportedCenter"]["coordinates"],[-79.9,22.9])
        self.assertEqual(one["reportedCenter"]["meaning"],"REPORTED_STORM_CENTER")
        self.assertEqual(one["products"][0]["freshness"],"STALE")
        self.assertEqual(snapshot(raw,RETRIEVED,True)["storms"][0]["products"][0]["freshness"],"ARCHIVED")
        self.assertEqual(one["products"][0]["revisionId"],"NHC:al112017:PUBLIC_ADVISORY:042:2017-09-09T15:00:00.000Z")

    def test_empty_feed_remains_distinct_from_a_failed_read(self):
        self.assertEqual(snapshot(b'{"activeStorms":[]}',RETRIEVED)["coverage"],"NO_ACTIVE_STORMS_LISTED")
        with self.assertRaises(ValueError):
            snapshot(b'{"unavailable":true}',RETRIEVED)

from importlib.util import find_spec
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
import unittest


@unittest.skipUnless(all(find_spec(p) for p in ("shapely","pyproj")), "optional geospatial dependencies")
class FloodRouteTests(unittest.TestCase):
    def setUp(self):
        self.launch = run_path(str(Path(__file__).resolve().parents[1] / "validate-flood-route-overlap.py"))

    def test_priority_of_time_coverage_and_geometry(self):
        from shapely.geometry import LineString, box
        area, flooded = box(0,0,1000,1000),box(400,400,500,500)
        check = self.launch["classify"]
        crossing = LineString([(0,450),(750,450)])
        self.assertEqual(check(crossing,area,flooded,True,100)["mappedFloodLengthMetres"],100)
        self.assertEqual(check(crossing,area,flooded,False,100)["status"],"OUTSIDE_SCENE_WINDOW")
        self.assertEqual(check(LineString([(0,600),(800,600)]),area,flooded,True,100)["status"],"NEAR_MAPPED_FLOOD")
        self.assertEqual(check(LineString([(0,601),(800,601)]),area,flooded,True,100)["status"],"NO_MAPPED_INTERSECTION")
        self.assertEqual(check(LineString([(0,1001),(800,1001)]),area,flooded,True,100)["status"],"OUTSIDE_NOMINAL_AREA")

    def test_missing_and_changed_source_are_unavailable(self):
        with TemporaryDirectory() as root:
            route = [
                {"latitude":41.9239,"longitude":12.7238,"at":"2026-01-07T05:05:00Z"},
                {"latitude":41.9239,"longitude":12.7378,"at":"2026-01-07T05:25:00Z"},
            ]
            report = self.launch["analyse"](Path(root),route,100,1)
            self.assertEqual([entry["status"] for entry in report["scenes"]],["SOURCE_FILE_MISSING"]*2)
            self.assertIsNone(report["mappedExtentDifferences"])
            with self.assertRaisesRegex(ValueError,"checksum"):
                self.launch["geometry"](b"{}", "0"*64)

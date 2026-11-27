from importlib.util import find_spec
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
import unittest


@unittest.skipUnless(all(find_spec(p) for p in ("numpy","rasterio","shapely","pyproj")), "optional geospatial dependencies")
class FractionalPopulationTests(unittest.TestCase):
    def test_half_cell_and_missing_cells_remain_separate(self):
        import numpy as np
        import rasterio
        from rasterio.transform import from_origin
        estimate = run_path(str(Path(__file__).resolve().parents[1] / "fractional-population-exposure.py"))["estimate"]
        with TemporaryDirectory() as folder:
            raster = Path(folder) / "population.tif"
            with rasterio.open(raster,"w",driver="GTiff",height=1,width=2,count=1,dtype="float32",
                    transform=from_origin(85,28,.01,.01),crs="EPSG:4326",nodata=-9999) as output:
                output.write(np.array([[80,-9999]],dtype=np.float32),1)

            def rectangle(west,east):
                return {"type":"Polygon","coordinates":[[(west,27.99),(east,27.99),(east,28),(west,28),(west,27.99)]]}

            split = estimate(raster,rectangle(85.005,85.02),True)
            self.assertAlmostEqual(split["estimatedPeople"],40,places=6)
            self.assertAlmostEqual(split["rasterioSupersamplingEstimate"],40)
            self.assertAlmostEqual(split["mappedAreaFraction"],1/3,places=6)
            self.assertEqual(split["mappedNativeCells"],1)
            self.assertEqual(split["maskedNativeCells"],1)
            unavailable = estimate(raster,rectangle(85.01,85.02))
            self.assertIsNone(unavailable["estimatedPeople"])
            self.assertIsNone(estimate(raster,rectangle(85.04,85.05))["estimatedPeople"])

#!/usr/bin/env python3
"""Compare potential GHSL built-surface exposure across two CEMS scenes."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
from zipfile import ZipFile

from affine import Affine
import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import geometry_window, rasterize
from shapely import box, from_wkt
from shapely.ops import transform


ROOT = Path(__file__).resolve().parents[1]
FLOOD = runpy.run_path(str(ROOT / "scripts/validate-flood-route-overlap.py"))
TILE = "GHS_BUILT_S_E2020_GLOBE_R2023A_54009_100_V1_0_R4_C20"
TILE_SHA256 = "be8b88ffb1547118750bad7b441ba7c50ddc5634cb60b4854d807e104bb19570"
TILE_URL = (
    "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_S_GLOBE_R2023A/"
    "GHS_BUILT_S_E2020_GLOBE_R2023A_54009_100/V1-0/tiles/" + TILE + ".zip"
)
SUBDIVISIONS = 32


def measure(raster, footprint):
    if not box(*raster.bounds).covers(footprint):
        raise ValueError("Scene extends beyond the pinned GHSL tile")
    window = geometry_window(raster, [footprint])
    if max(window.width, window.height) > 256:
        raise ValueError("Scene exceeds the limits of this validation case")
    values = raster.read(1, window=window, masked=True)
    valid = ~np.ma.getmaskarray(values)
    if np.any(values.compressed() > 10000):
        raise ValueError("Built surface exceeds the source pixel's area")
    affine = raster.window_transform(window)
    height, width = values.shape
    exact = np.zeros(values.shape, dtype=np.float64)
    for row in range(height):
        for column in range(width):
            left, top = affine * (column, row)
            right, bottom = affine * (column + 1, row + 1)
            exact[row, column] = footprint.intersection(box(left, bottom, right, top)).area

    subpixel_mask = rasterize(
        [footprint],
        out_shape=(height * SUBDIVISIONS, width * SUBDIVISIONS),
        transform=affine * Affine.scale(1 / SUBDIVISIONS),
        dtype="uint8",
    )
    sampled_fraction = subpixel_mask.reshape(height, SUBDIVISIONS, width, SUBDIVISIONS).mean(axis=(1, 3))
    exact_surface = float(np.sum(values.data[valid] * exact[valid] / 10000))
    sampled_surface = float(np.sum(values.data[valid] * sampled_fraction[valid]))
    return {
        "footprintSquareMetres": round(footprint.area, 2),
        "unmappedSquareMetres": round(float(exact[~valid].sum()), 2),
        "builtSurfaceSquareMetres": round(exact_surface, 2),
        "supersampledBuiltSurfaceSquareMetres": round(sampled_surface, 2),
        "absoluteDifferenceSquareMetres": round(abs(exact_surface - sampled_surface), 2),
        "relativeDifference": round(abs(exact_surface - sampled_surface) / exact_surface, 7)
        if exact_surface else None,
    }


def analyse(archive, scenes_directory):
    with archive.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != TILE_SHA256:
            raise ValueError("GHSL archive checksum mismatch")
    with ZipFile(archive) as package:
        with rasterio.MemoryFile(package.read(TILE + ".tif")) as geotiff, geotiff.open() as raster:
            if (str(raster.crs) != "ESRI:54009" or raster.res != (100, 100)
                    or raster.transform.b != 0 or raster.transform.d != 0):
                raise ValueError("Unexpected GHSL raster layout")
            case = json.loads(FLOOD["CASE"].read_text())
            project = Transformer.from_crs(4326, raster.crs, always_xy=True).transform
            nominal_area = from_wkt(case["nominalAreaWkt"])
            products = []
            for reference in case["scenes"]:
                with (scenes_directory / reference["file"]).open("rb") as stream:
                    mapped, _ = FLOOD["geometry"](stream.read(4_000_001), reference["sha256"])
                footprint = transform(project, mapped.intersection(nominal_area).segmentize(.00025))
                products.append({
                    "productId": reference["productId"],
                    "acquiredAt": reference["acquiredAt"],
                    "sceneSha256": reference["sha256"],
                    **measure(raster, footprint),
                })
    return {
        "classification": "HISTORICAL_POTENTIAL_BUILT_SURFACE_EXPOSURE",
        "cemsAttribution": case["attribution"],
        "cemsSource": case["sourceUrl"],
        "ghslAttribution": "European Commission, Joint Research Centre, GHS-BUILT-S R2023A",
        "ghslLicence": "CC BY 4.0",
        "ghslEpoch": 2020,
        "ghslPixelMetres": 100,
        "ghslTile": TILE,
        "ghslTileSha256": TILE_SHA256,
        "ghslSource": TILE_URL,
        "supersamplingSubdivisions": SUBDIVISIONS,
        "scenes": products,
        "limitations": [
            "The built-surface epoch is 2020 and the mapped flood products are from January 2026.",
            "Fractional overlap assumes the built surface is uniformly distributed within each source pixel.",
            "The calculation describes geographic overlap with a historical footprint. Building counts, "
            "vulnerability and damage require independent data.",
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--scene-directory", type=Path,
                        default=ROOT / "backend/src/main/resources/historical-flood")
    args = parser.parse_args()
    print(json.dumps(analyse(args.archive, args.scene_directory), indent=2, allow_nan=False))

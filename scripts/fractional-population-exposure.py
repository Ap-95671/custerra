#!/usr/bin/env python3
"""Research calculation for potential exposure using fractional native WorldPop cells."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.parse import urlsplit

import numpy as np
from affine import Affine
from pyproj import Transformer
import rasterio
from rasterio.errors import WindowError
from rasterio.features import geometry_mask, geometry_window
from shapely import area, box, get_num_coordinates, intersection, segmentize
from shapely.geometry import shape
from shapely.ops import transform


PROJECTION = Transformer.from_crs(4326, 6933, always_xy=True)
CATALOG = Path(__file__).resolve().parents[1] / "research/exposure/worldpop-releases.json"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


def validate_geometry(geometry):
    footprint = shape(geometry)
    if (footprint.geom_type not in {"Polygon", "MultiPolygon"} or not footprint.is_valid
            or footprint.is_empty or footprint.has_z or get_num_coordinates(footprint)>2048):
        raise ValueError("Expected a valid two-dimensional polygon or multipolygon")
    west, south, east, north = footprint.bounds
    if not (-180 < west < east < 180 and -85 < south < north < 85 and east-west <= 5 and north-south <= 5):
        raise ValueError("The local method requires an extent under five degrees and away from the poles or antimeridian")
    return footprint


def estimate(source, geometry, check=False):
    footprint = validate_geometry(geometry)
    with rasterio.open(source) as raster:
        native = raster.transform
        if raster.crs.to_epsg() != 4326 or native.a <= 0 or native.e >= 0 or native.b or native.d:
            raise ValueError("Expected a north-up geographic population-count grid")
        if native.a<1e-5 or -native.e<1e-5:
            raise ValueError("Native resolution falls outside this research method's limits")
        # Subdivide edges before projection to approximate their curves in the equal-area CRS.
        projected = transform(PROJECTION.transform, segmentize(footprint, max(min(native.a, -native.e)/2, .0004)))
        footprint_area = projected.area
        try:
            window = geometry_window(raster,[geometry])
        except WindowError:
            return summary(native, None, 0, 0, 0, 0, footprint_area, None)
        if window.width*window.height > 100_000:
            raise ValueError("The footprint exceeds the 100,000-native-cell research limit")
        cells = raster.read(1, window=window, masked=True)
        values = cells.filled(0).astype("float64")
        masks = np.ma.getmaskarray(cells) | ~np.isfinite(values) | (values < 0)
        affine = raster.window_transform(window)
        rows, cols = np.indices(values.shape)
        xmin, ymin = PROJECTION.transform(affine.c+cols*affine.a,affine.f+(rows+1)*affine.e)
        xmax, ymax = PROJECTION.transform(affine.c+(cols+1)*affine.a,affine.f+rows*affine.e)
        pixels = box(xmin,ymin,xmax,ymax)
        overlap = area(intersection(pixels,projected))
        fractions = np.clip(overlap/area(pixels), 0, 1)
        touched = fractions > 1e-10
        mapped = touched & ~masks
        masked = touched & masks
        result = float(np.sum((values*fractions)[mapped])) if mapped.any() else None
        mapped_area = float(np.sum(overlap[mapped]))
        masked_area = float(np.sum(overlap[masked]))
        reference = None
        if check:
            # Independent GDAL rasterisation of the source polygon into 32x32 subcells per native cell.
            reference_size = 32
            rows, cols = cells.shape
            rasterized = geometry_mask([geometry],(rows*reference_size,cols*reference_size),
                affine @ Affine.scale(1/reference_size),invert=True)
            weights = rasterized.reshape(rows,reference_size,cols,reference_size).mean(axis=(1,3))
            reference = float(np.sum((values*weights)[~masks])) if mapped.any() else None
        return summary(native,result,int(mapped.sum()),int(masked.sum()),mapped_area,masked_area,footprint_area,reference)


def summary(native, population, mapped, masked, mapped_area, masked_area, footprint_area, reference):
    outside = max(0,footprint_area-mapped_area-masked_area)
    return {"method":"fractional-native-area-v1","classification":"POTENTIAL_EXPOSURE_RESEARCH",
        "equalAreaCrs":"EPSG:6933","nativeResolutionDegrees":[native.a,-native.e],
        "estimatedPeople":population,"mappedNativeCells":mapped,"maskedNativeCells":masked,
        "mappedAreaKm2":mapped_area/1e6,"maskedAreaKm2":masked_area/1e6,"outsideRasterKm2":outside/1e6,
        "mappedAreaFraction":min(1,mapped_area/footprint_area),
        "rasterioSupersamplingEstimate":reference,
        "limitations":["Population is assumed uniform within each native raster cell.",
            "This estimates modeled population within the selected footprint. Physical impact and casualties are unassessed.",
            "Masked and out-of-coverage areas contribute no imputed counts."]}


def catalog():
    release = json.loads(CATALOG.read_text())
    return {item["region"]: item for item in release["datasets"]}


def identity(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source,"sha256").hexdigest()


def install(directory, entry):
    name = entry["file"]
    url = urlsplit(entry["downloadUrl"])
    if (not re.fullmatch(r"[a-z0-9-]+\.tif",name) or url.scheme!="https" or url.netloc!="data.worldpop.org"
            or not url.path.startswith("/GIS/Population/") or url.query or url.fragment):
        raise ValueError("Unexpected WorldPop catalog source")
    destination = directory / name
    if destination.exists():
        if identity(destination) != entry["sha256"]:
            raise ValueError("Installed raster differs from the catalog checksum")
        return destination
    directory.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=directory,prefix=".worldpop-",delete=False) as temp:
        target = Path(temp.name)
        try:
            request = Request(entry["downloadUrl"],headers={"User-Agent":"Custerra exposure validation"})
            with build_opener(NoRedirect).open(request,timeout=30) as source:
                received = 0
                while chunk := source.read(262144):
                    received += len(chunk)
                    if received > 25_000_000:
                        raise ValueError("WorldPop raster exceeds expected size")
                    temp.write(chunk)
            temp.close()
            if identity(target)!=entry["sha256"]:
                raise ValueError("Downloaded raster differs from the catalog checksum")
            try:
                os.link(target,destination)
            except FileExistsError:
                if identity(destination)!=entry["sha256"]:
                    raise ValueError("Another installer wrote a different raster") from None
        finally:
            target.unlink(missing_ok=True)
    return destination


def evaluate_catalog(directory, geometry, regions, check=False):
    datasets = catalog()
    bounds = box(*validate_geometry(geometry).bounds)
    records = []
    for region in regions:
        entry = datasets[region]
        raster = directory / entry["file"]
        if not bounds.intersects(box(*entry["bounds"])):
            records.append({"dataset":entry,"status":"OUTSIDE_DATASET"})
        elif not raster.is_file():
            records.append({"dataset":entry,"status":"MISSING_DATASET"})
        elif identity(raster)!=entry["sha256"]:
            records.append({"dataset":entry,"status":"CHECKSUM_MISMATCH"})
        else:
            result = estimate(raster,geometry,check)
            records.append({"dataset":entry,"status":"ESTIMATED" if result["estimatedPeople"] is not None else "NO_MAPPED_CELLS","result":result})
    return {"schemaVersion":1,"method":"fractional-native-area-v1","footprint":geometry,"regions":records,
        "aggregation":"PER_DATASET","limitation":"Overlapping regional estimates and different model versions are reported separately."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action",required=True)
    actions.add_parser("list",help="Show versioned source products and geographic coverage")
    downloader = actions.add_parser("install",help="Install an official, checksum-pinned WorldPop raster")
    downloader.add_argument("--directory",type=Path,required=True)
    downloader.add_argument("--region",choices=catalog(),required=True)
    query = actions.add_parser("estimate",help="Evaluate the same footprint across one or more selected datasets")
    query.add_argument("--directory",type=Path,required=True)
    query.add_argument("--geometry",type=Path,required=True)
    query.add_argument("--region",choices=catalog(),action="append")
    query.add_argument("--check-reference",action="store_true")
    args = parser.parse_args()
    if args.action=="install":
        data = {"installed":str(install(args.directory,catalog()[args.region])),"dataset":catalog()[args.region]}
    elif args.action=="estimate":
        geometry = json.loads(args.geometry.read_text())
        data = evaluate_catalog(args.directory,geometry,list(dict.fromkeys(args.region or catalog())),args.check_reference)
    else:
        data = {"schemaVersion":1,"datasets":list(catalog().values())}
    print(json.dumps(data,indent=2,allow_nan=False))


if __name__ == "__main__":
    main()

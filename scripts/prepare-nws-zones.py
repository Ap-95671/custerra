#!/usr/bin/env python3
"""Convert NOAA boundary exports in WGS 84 into Custerra's local zone catalog."""

import argparse
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

TYPES = ("forecast", "fire", "county", "coastal", "offshore")
CODE = re.compile(r"[A-Z]{2}[CZ][0-9]{3}")


def features(data):
    if data.get("type") == "Feature":
        yield data
    elif data.get("type") == "FeatureCollection":
        yield from data["features"]
    else:
        raise ValueError("Use GeoJSON Feature or FeatureCollection input")


def shapefile_features(path):
    """Read a publisher archive without extracting files to the filesystem."""
    import shapefile
    from pyproj import CRS, Transformer

    with ZipFile(path) as archive:
        def member(suffix, limit):
            matches = [item for item in archive.infolist() if Path(item.filename).suffix.lower() == suffix]
            if len(matches) != 1 or matches[0].file_size > limit:
                raise ValueError(f"Expected one bounded {suffix} archive member")
            return archive.read(matches[0])

        projection = CRS.from_wkt(member(".prj", 16_000).decode("ascii"))
        transformer = Transformer.from_crs(projection, "EPSG:4326", always_xy=True)
        with shapefile.Reader(shp=io.BytesIO(member(".shp", 160_000_000)),
                              shx=io.BytesIO(member(".shx", 1_000_000)),
                              dbf=io.BytesIO(member(".dbf", 20_000_000)), encoding="latin1") as reader:
            if len(reader) > 10_000:
                raise ValueError("Boundary archive has too many records")
            for item in reader.iterShapeRecords():
                shape = item.shape.__geo_interface__
                parts = polygons(shape)
                geometry = []
                for polygon in parts:
                    geometry.append([
                        [[round(x, 7), round(y, 7)] for x, y in
                         zip(*transformer.transform([point[0] for point in ring], [point[1] for point in ring]))]
                        for ring in polygon
                    ])
                yield {"properties": item.record.as_dict(),
                       "geometry": {"type": "MultiPolygon", "coordinates": geometry}}


def input_features(path):
    if path.suffix.lower() == ".zip":
        yield from shapefile_features(path)
    else:
        yield from features(json.loads(path.read_text(encoding="utf8")))


def zone_code(properties, family):
    code = properties.get("id")
    if isinstance(code, str) and CODE.fullmatch(code):
        return code
    # The AWIPS county and zone downloads use different DBF column names.
    state = str(properties.get("STATE", ""))
    if family == "county":
        fips = str(properties.get("FIPS", "")).zfill(5)
        return state + "C" + fips[-3:] if fips.isdigit() and fips != "00000" else ""
    state_zone = str(properties.get("STATE_ZONE", ""))
    if re.fullmatch(r"[A-Z]{2}[0-9]{3}", state_zone):
        return state_zone[:2] + "Z" + state_zone[2:]
    if properties.get("ZONE") is not None:
        return state + "Z" + str(properties["ZONE"]).zfill(3)
    return ""


def polygons(geometry):
    if not geometry:
        return []
    kind = geometry.get("type")
    if kind == "Polygon":
        return [geometry["coordinates"]]
    if kind == "MultiPolygon":
        return geometry["coordinates"]
    if kind == "GeometryCollection":
        return [polygon for item in geometry["geometries"] for polygon in polygons(item)]
    return []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", action="append", nargs=2, metavar=("TYPE", "GEOJSON_OR_AWIPS_ZIP"), required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    accepted = set()
    skipped = 0
    with args.output.open("x", encoding="utf8") as output:
        for family, path in args.input:
            if family not in TYPES:
                raise ValueError("Unknown NWS zone boundary type")
            boundaries = {}
            for feature in input_features(Path(path)):
                code = zone_code(feature["properties"], family)
                parts = polygons(feature.get("geometry"))
                if not CODE.fullmatch(code) or not parts:
                    skipped += 1
                    continue
                key = family + "/" + code
                if key in accepted:
                    raise ValueError("Duplicate zone across input releases: " + key)
                # NOAA reports split counties as multiple features with the same FIPS.
                boundaries.setdefault(key, []).extend(parts)
            for key, parts in boundaries.items():
                geometry = {"type": "Polygon", "coordinates": parts[0]} if len(parts) == 1 else {"type": "MultiPolygon", "coordinates": parts}
                output.write(json.dumps({"key": key, "geometry": geometry}, separators=(",", ":"), allow_nan=False) + "\n")
            accepted.update(boundaries)
    print(f"{len(accepted)} boundaries written, {skipped} unsupported features")


if __name__ == "__main__":
    main()

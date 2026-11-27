#!/usr/bin/env python3
"""Cross-check cell-center estimates and conservation independently against the raw raster."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct

import numpy as np
import rasterio
from affine import Affine
from rasterio.features import geometry_mask


def rectangle(west, south, east, north):
    return [[west, south], [east, south], [east, north], [west, north], [west, south]]


FOOTPRINTS = {
    "npl": {
        "Kathmandu": [rectangle(85.30208300685449, 27.697083424181134, 85.33541634005547, 27.73041675737894)],
        "Pokhara with interior excluded": [rectangle(83.94, 28.17, 84.027, 28.255), rectangle(83.974, 28.20, 83.999, 28.222)],
        "Biratnagar": [rectangle(87.247, 26.429, 87.313, 26.491)],
    },
    "btn": {
        "Thimphu": [rectangle(89.605, 27.437, 89.673, 27.523)],
        "Gelephu": [rectangle(90.469, 26.836, 90.524, 26.911)],
    },
}


def validate(source, normalized, region):
    encoded = gzip.decompress(normalized.read_bytes())
    header = struct.Struct(">iiidddd")
    magic, width, height, west, north, lon_step, lat_step = header.unpack_from(encoded)
    if magic != 0x43504731:
        raise ValueError("Unexpected normalized file format")
    grid = np.frombuffer(encoded[header.size:], dtype=">f4").reshape(height, width)
    with rasterio.open(source) as original:
        raw = original.read(1, masked=True)
        coarse_transform = Affine(lon_step, 0, west, 0, -lat_step, north)
        assert original.crs.to_epsg() == 4326
        expected_transform = original.transform * Affine.scale(10)
        assert coarse_transform.almost_equals(expected_transform, precision=1e-13)
        raw_total = float(raw.sum(dtype="float64"))
        encoded_total = float(grid[grid >= 0].sum(dtype="float64"))
        assert abs(raw_total - encoded_total) <= max(.001, raw_total * 1e-7)
        records = []
        for name, rings in FOOTPRINTS[region].items():
            shape = {"type": "Polygon", "coordinates": rings}
            selection = geometry_mask([shape], (height, width), coarse_transform, invert=True)
            reference_sum = 0.0
            valid = masked = 0
            for row, col in np.argwhere(selection):
                tile = raw[10*row:10*(row+1), 10*col:10*(col+1)]
                if tile.count() == 0:
                    masked += 1
                else:
                    valid += 1
                    reference_sum += float(tile.sum(dtype="float64"))
            mapped = selection & (grid >= 0)
            encoded_sum = float(grid[mapped].sum(dtype="float64"))
            assert valid == np.count_nonzero(mapped) and masked == np.count_nonzero(selection & (grid < 0))
            assert abs(encoded_sum - reference_sum) <= max(.001, reference_sum * 1e-7)
            records.append({"name": name, "geometry": shape, "referenceSum": reference_sum, "normalizedSum": encoded_sum,
                            "mappedCells": valid, "maskedCells": masked})
    return {"region": region, "referenceRawTotal": raw_total, "normalizedTotal": encoded_total,
            "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
            "normalizedSha256": hashlib.sha256(normalized.read_bytes()).hexdigest(), "cases": records}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("region", choices=FOOTPRINTS)
    parser.add_argument("source", type=Path)
    parser.add_argument("normalized", type=Path)
    args = parser.parse_args()
    print(json.dumps(validate(args.source, args.normalized, args.region), indent=2))

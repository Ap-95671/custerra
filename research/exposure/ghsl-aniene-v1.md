# GHSL built-surface overlap in the Aniene flood archive

28 November 2026 · Offline research

The two Copernicus Emergency Management Service EMSR855 delineations are from 7 January 2026. The underlying European Commission JRC GHS-BUILT-S R2023A tile estimates the square metres of built surface in each 100 m cell for epoch 2020. The experiments clip each published flooded polygon to its nominal analysis area. Calculations use the native World Mollweide equal-area projection. [CEMS EMSR855](https://mapping.emergency.copernicus.eu/activations/EMSR855/) · [GHSL product and citation](https://human-settlement.emergency.copernicus.eu/ghs_buS2023.php)

| Product and acquisition | Mapped footprint | Fractional built surface | Rasterized built surface | Relative difference | Unmapped area |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2182 at 05:11 UTC | 1,820,346 m² | 4,032.05 m² | 4,025.41 m² | 0.165% | 0 m² |
| 2184 at 17:06 UTC | 573,908 m² | 908.76 m² | 906.82 m² | 0.214% | 0 m² |

The primary method intersects each source pixel with the published footprint and prorates its modeled value by the intersecting area. The comparison uses GDAL rasterization through Rasterio at 32 subdivisions per axis, counts subcell centers inside the footprint and applies that fraction to the same source pixels. Agreement checks numerical integration. Both estimates assume built surface is uniform within each 100 m cell. The 2020 epoch can omit development before the 2026 event. Building counts, vulnerability and observed damage require different measurements. Differences between the published flood products can include sensor and processing effects.

Download the pinned CC BY 4.0 tile using the URL and checksum in [the result manifest](ghsl-aniene-v1.json). The repository includes the referenced CEMS vectors and checksums. Run the following with Python 3.11 or newer, NumPy 2.5.5, PyProj 3.7.2, Rasterio 1.5.0 and Shapely 2.1.2.

```sh
python3 scripts/validate-ghsl-flood-exposure.py /path/to/GHS_BUILT_S_E2020_GLOBE_R2023A_54009_100_V1_0_R4_C20.zip
```

Use the [provider register](../../docs/provider-rights-and-access.md) for source terms and attribution.

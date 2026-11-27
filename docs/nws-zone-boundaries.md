# Install NWS warning-zone boundaries

The application validates the catalog at startup and keeps byte offsets, row checksums and latitude ranges in memory. A location assessment decodes only the referenced rows that can overlap its search latitude. Install the catalog on a read-only mount and restart to pick up an atomic replacement. An in-place change fails the affected row's checksum and makes that evidence unavailable. Verify publisher digests and archive provenance during catalog preparation.

The U.S. NWS active alert feed often carries an administrative warning zone instead of an alert polygon. Custerra matches a local place against an installed boundary only when the source explicitly references that zone. The zone describes where the warning applies. Its footprint can cover more area than the hazard. Zone-only products remain absent from radius matching when their boundaries are unavailable. The regional bulletin continues to show the source area text.

## Prepare a catalog

Use the current NOAA/NWS AWIPS export for each supported boundary type. Check the effective date, CRS and any official checksum. Convert the shapefile to GeoJSON in longitude/latitude using GDAL, or use an official NWS GeoJSON feature for a single documented ID. Preserve the source's zone identifier and the distinction between public forecast, county and fire zones. [AWIPS boundaries](https://www.weather.gov/gis/AWIPSShapefiles) · [Geolocation guide](https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf)

```sh
ogr2ogr -f GeoJSON -t_srs EPSG:4326 forecast.geojson published-forecast.shp
ogr2ogr -f GeoJSON -t_srs EPSG:4326 counties.geojson published-counties.shp
ogr2ogr -f GeoJSON -t_srs EPSG:4326 fire.geojson published-fire.shp
python3 scripts/prepare-nws-zones.py \
  --input forecast forecast.geojson \
  --input county counties.geojson \
  --input fire fire.geojson \
  --output nws-zones.ndjson
```

Mount this file read-only and set `NWS_ZONE_BOUNDARIES_FILE` before starting the API. Check the startup counts for accepted and unsupported geometries. Use a recent verified export when NOAA changes boundaries. Test one point inside and one outside a referenced zone against the issuing agency before deployment.

The importer uses disjoint polygon members as a set and dissolves adjacent or overlapping members when needed. It does not replace invalid members with guessed geometry, or fill gaps from a different warning zone. Latitude and topology limits apply. The catalog stays on the server. Location coordinates remain within Custerra for zone matching. Route exposure continues to use directly reported source shapes.

For a single zone the public API can return a geometry collection. For example, `https://api.weather.gov/zones/forecast/MDZ013` has polygon members and the same typed zone identifier as the corresponding alert reference.

## April 2026 local installation

The source archives dated 16 April 2026 for public forecast, county and fire zones had the published checksums `004dc6501dc3d50e7b36652cb9d02bd3`, `734d75df3791bdc0cbb29fd6ed75a387`, and `17862cbdb414d7b0807ac1765b2af3d0`. The converter accepts the publisher ZIP directly with PyShp 3.0.3 and PyProj 3.7.2, uses the included projection, and combines split features sharing a zone code within one release. It rejects duplicate codes across separate inputs of the same type.

```sh
python3 scripts/prepare-nws-zones.py \
  --input forecast z_16ap26.zip \
  --input county c_16ap26.zip \
  --input fire fz16ap26.zip \
  --output nws-zones-2026-04-16.ndjson
```

The local conversion wrote 10,952 distinct keys. SHA-256 was `c4d001f9a28e49c79965009e195b2ad653504831cb87c464bdf150f4004dd70d`. The packaged API loaded 10,894 geometries and skipped 58 outside its topology or size bounds. A real Maryland point produced seven zone-boundary matches in the returned snapshot. Coastal and offshore catalogs and deployment capacity remain separate acceptance items.

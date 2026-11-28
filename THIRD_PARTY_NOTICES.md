# Third-party components, data and assets

Owner-controlled application code is licensed under [Apache-2.0](LICENSE); see [LICENSING.md](LICENSING.md) for scope. These notes do not replace upstream rights or grant brand/provider permissions. Preserve applicable notices and review exact packaged artifacts before distributing binaries or containers.

## Software

The project uses Java/Spring, PostgreSQL, React/Next.js, Leaflet, Python/FastAPI and scientific Python packages. Dependency manifests identify versions; their licences remain separate from the application code licence.

The npm lock inventory includes MIT, Apache-2.0, ISC, BSD, MPL-2.0, LGPL-3.0-or-later and compound declarations. Native image-processing distributions include LGPL-related terms. Review required notices, corresponding source/relinking obligations where applicable and artifact-specific distribution before publishing binaries or containers. Maven inherited licences, Python transitives and container OS components require additional review.

## Data and hosted services

| Source | Attribution / constraint |
| --- | --- |
| USGS earthquakes | Credit U.S. Geological Survey and retain event/source links; separately marked third-party material can carry other rights. [Policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) |
| NASA FIRMS / LANCE, VIIRS Suomi NPP | Preserve product/provenance/timestamps. General NASA data policy does not confer rights to marks or endorsement; product-specific review and live API acceptance remain open. [API](https://firms.modaps.eosdis.nasa.gov/api/area/) |
| GDACS | Retain GDACS and upstream provenance; downstream/commercial redistribution rights need review. [Terms](https://www.gdacs.org/About/termofuse.aspx) |
| Open-Meteo / GeoNames | Retain attribution. Weather data is CC BY 4.0; free hosted service access is non-commercial and has request limits. [Terms](https://open-meteo.com/en/terms), [geocoding](https://open-meteo.com/en/docs/geocoding-api) |
| OSRM / OpenStreetMap contributors / FOSSGIS routing | Retain route attribution and map-fix link; identify requests and respect service limits. [Routing service](https://routing.openstreetmap.de/about.html) |
| OpenStreetMap tiles | © OpenStreetMap contributors; retain visible attribution, normal caching and referrer behavior. No bulk/offline tile downloading. [Copyright](https://www.openstreetmap.org/copyright), [tile policy](https://operations.osmfoundation.org/policies/tiles/) |

Service access, data licensing and code licensing are distinct. A free API does not authorize unlimited commercial use or resale.

## Research dataset

Faroudja Abid (2019), *Algerian Forest Fires*, UCI Machine Learning Repository, DOI [10.24432/C5KW4N](https://doi.org/10.24432/C5KW4N), [dataset and CC BY 4.0 licence](https://archive.ics.uci.edu/dataset/547/algerian+forest+fires+dataset). The repository preserves the supplied CSV and records its hash. Preprocessing quarantines one malformed row without silently changing the source. Preserve attribution and describe any derived/transformed artifacts. See the [model card](docs/ml.md).

## Logo, screenshots and fonts

The Custerra logo was supplied by the owner. The owner explicitly confirmed creating and owning the logo. That statement is recorded provenance; no third-party endorsement is implied, and the code licence does not separately license the brand asset. Authentic application screenshots use public test locations and synthetic accounts, preserve source credit and do not constitute endorsement. Map/provider data retain their respective rights.

The interface uses system font stacks rather than bundled downloadable fonts. No rights to third-party logos or institutional endorsement are claimed.

Technology SVG icons: Devicon, pinned revision `32fe1d3b3f36ad11f90ab94f7db59738139c2bf6`; upstream MIT notice retained at [docs/assets/licenses/devicon-MIT.txt](docs/assets/licenses/devicon-MIT.txt). Icons were placed on neutral contrast tiles; trademarks remain their owners’ property. Banner and status artwork are custom local SVG.

## V3 additions

- LocationTech JTS `jts-core` 1.20.0: upstream dual licensing under EPL-2.0 or Eclipse Distribution License 1.0 (BSD-3-Clause). Retain the [local EDL/BSD notice](docs/assets/licenses/JTS-EDL-1.0.txt) and [upstream license files](https://github.com/locationtech/jts/blob/master/LICENSES.md). No JTS source was modified.
- National Weather Service: California active products only; original product type, issuer, source URL and instructions are retained. API data is open for use, with rate limits and no timely-delivery guarantee. [API documentation](https://www.weather.gov/documentation/services-web-api), [NOAA disclaimer](https://www.weather.gov/disclaimer). No agency endorsement or global warning coverage is claimed.
- National Interagency Fire Center WFIGS publishes current interagency wildfire mapping data. Map and route views credit NIFC and disclose geometry omissions, source dates and partial coverage. The item terms describe the data’s dynamic nature and limitations. [NIFC source and terms](https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824)
- NASA EONET: curated metadata for visualization/general information; spatial/temporal extents can be approximate. Original upstream source links remain visible and retain their rights. [EONET disclaimer](https://eonet.gsfc.nasa.gov/what-is-eonet), [v3 documentation](https://eonet.gsfc.nasa.gov/docs/v3).
- Open-Meteo elevation uses Copernicus DEM 2021 GLO-90. Attribute both Open-Meteo and Copernicus; cite DOI 10.5270/ESA-c5d3d65 where appropriate. The hosted free service's non-commercial limits remain applicable. [Elevation documentation](https://open-meteo.com/en/docs/elevation-api).

V3 product stills use public locations and normal online OSM tiles, with visible attribution. Synthetic acceptance screenshots are labeled development fixtures. Neither type is a live feed or production acceptance evidence.

## Population and terrain datasets

- The Nepal and Bhutan 2020 population grids are derived from WorldPop data by Bondarenko, Kerr, Sorichetta and Tatem, University of Southampton (2020), DOI 10.5258/SOTON/WP00685. Custerra aggregates each 3-arc-second source into 10×10 cell sums. [Nepal metadata](https://hub.worldpop.org/geodata/summary?id=50027) · [Bhutan metadata](https://hub.worldpop.org/geodata/summary?id=49940) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- The globe uses MapLibre GL JS under BSD-3-Clause. Elevation for the globe and flood lab is supplied by Mapzen Terrain Tiles with source attribution as described by Tilezen. [MapLibre license](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt) · [Mapzen terrain attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)

- India 2020 modeled population uses WorldPop R2025A v1 alpha by Bondarenko et al. (2025), WorldPop, School of Geography and Environmental Science, University of Southampton, DOI 10.5258/SOTON/WP00840. Custerra repackages the grid at its native 30-arc-second resolution and calculates fractional overlap. [India metadata and citation](https://hub.worldpop.org/geodata/summary?id=77674) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Copernicus Emergency Management Service (© 2026 European Union), [EMSR855] Aniene River (AOI01): Delineation Map. The historical module uses the two unmodified published classified vector products. Custerra renders these and derives route and exposure intersections. [Activation](https://mapping.emergency.copernicus.eu/activations/EMSR855/) · [Terms](https://mapping.emergency.copernicus.eu/terms-and-conditions/)
- NOAA National Hurricane Center publishes the Beryl 2024 advisory track and cone KMZ files in the cyclone archive. Custerra extracts and renders the published center and forecast positions. [NHC advisory archive](https://www.nhc.noaa.gov/archive/2024/BERYL.shtml) · [NOAA/NWS product terms](https://www.weather.gov/disclaimer)
- The airport point inventory is derived from the OurAirports public dataset. Custerra retains selected airport classes, identifiers, names, country codes and coordinates. [Pinned source](https://github.com/davidmegginson/ourairports-data/tree/1e084138da34cf3497ced75ab0077dab8bed531b) · [Public-domain dedication](https://github.com/davidmegginson/ourairports-data/blob/1e084138da34cf3497ced75ab0077dab8bed531b/LICENSE)

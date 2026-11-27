import { terrainSource } from '../../lib/maps/terrarium';

export default function TerrainCredits() {
  return <details>
    <summary>Elevation data credits</summary>
    <p>Terrain tiles are assembled by Mapzen. Sources include USGS 3DEP, GMTED2010 and SRTM, NOAA ETOPO1, and ArcticDEM from DigitalGlobe imagery with NSF support under awards 1043681, 1559691 and 1542736.</p>
    <p>Regional sources include Geoscience Australia © Commonwealth of Australia 2017, Digitales Geländemodell Österreich, Canadian data under the Open Government Licence, Copernicus EU-DEM, INEGI Continental Relief 2016, LINZ © New Zealand Crown 2011, Kartverket, and Environment Agency copyright and database rights 2015.</p>
    <p><a href={terrainSource}>Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Source licences and attribution</a></p>
  </details>;
}

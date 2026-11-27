export const terrainUrl = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const terrainSource = 'https://registry.opendata.aws/terrain-tiles/';
export const terrainAttribution = `<a href="${terrainSource}">Mapzen Terrain Tiles</a>`;
export const tileSize = 256;

export function terrainTile(z: number, x: number, y: number) {
  return terrainUrl.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
}

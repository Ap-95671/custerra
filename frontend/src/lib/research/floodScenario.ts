import { terrainTile, tileSize } from '../maps/terrarium';

export const floodModel = 'connected-planar-inundation-v1';
export const floodMethod = 'https://pubs.usgs.gov/of/2018/1143/ofr20181143.pdf';
const earthRadiusM = 6_371_008.8;
const rad = Math.PI / 180;

export type Grid = { width: number; height: number; elevations: Float32Array };
export type Terrain = Grid & { z: number; x: number; y: number; url: string; retrievedAt: string; sha256: string };
export type CellLocation = { x: number; y: number; col: number; row: number };
export type SamplePoint = { label: string; latitude: number; longitude: number };

export function locateCell(latitude: number, longitude: number, z: number): CellLocation {
  const size = 2 ** z;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 85 || Math.abs(longitude) > 180) {
    throw new Error('Choose a point between 85°S and 85°N with a valid longitude.');
  }
  const px = Math.min(size * tileSize - 1, Math.floor((longitude + 180) / 360 * size * tileSize));
  const py = Math.floor((1 - Math.asinh(Math.tan(latitude * rad)) / Math.PI) / 2 * size * tileSize);
  return { x: Math.floor(px / tileSize), y: Math.floor(py / tileSize), col: px % tileSize, row: py % tileSize };
}

export function terrainBounds(tile: Pick<Terrain, 'x' | 'y' | 'z'>) {
  const size = 2 ** tile.z;
  const latitude = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) / rad;
  const longitude = (x: number) => x / size * 360 - 180;
  return { west: longitude(tile.x), east: longitude(tile.x + 1), north: latitude(tile.y), south: latitude(tile.y + 1) };
}

export async function loadTerrain(location: CellLocation, z: number, signal: AbortSignal): Promise<Terrain> {
  const { x, y } = location;
  const url = terrainTile(z,x,y);
  const response = await fetch(url, { signal, credentials: 'omit', redirect: 'error' });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) throw new Error('The elevation tile is unavailable.');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 33 || bytes.byteLength > 1_048_576) throw new Error('The elevation tile is invalid.');
  const header = new DataView(bytes);
  if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a || header.getUint32(12) !== 0x49484452
    || header.getUint32(16) !== tileSize || header.getUint32(20) !== tileSize) throw new Error('The elevation tile dimensions are invalid.');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = tileSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser cannot read the elevation tile.');
    context.drawImage(bitmap,0,0);
    const pixels = context.getImageData(0,0,tileSize,tileSize).data;
    const elevations = new Float32Array(tileSize * tileSize);
    for (let index = 0; index < elevations.length; index++) {
      const pixel = index * 4;
      elevations[index] = pixels[pixel+3] === 255
        ? pixels[pixel] * 256 + pixels[pixel+1] + pixels[pixel+2] / 256 - 32768
        : NaN;
    }
    return { width: tileSize, height: tileSize, elevations, z, x, y, url, retrievedAt: new Date().toISOString(), sha256 };
  } finally {
    bitmap.close();
  }
}

/** Cell centers at or below a planar water surface, connected to a chosen seed by shared cell edges. */
export function inundate(grid: Grid, seed: { col: number; row: number }, waterLevelM: number) {
  const { width, height, elevations } = grid;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 65_536
    || elevations.length !== width * height || !Number.isFinite(waterLevelM)
    || !Number.isInteger(seed.col) || !Number.isInteger(seed.row)
    || seed.col < 0 || seed.row < 0 || seed.col >= width || seed.row >= height) throw new Error('The scenario grid or water level is invalid.');
  const start = seed.row * width + seed.col;
  if (!Number.isFinite(elevations[start])) throw new Error('The seed cell has no elevation data.');
  const mask = new Uint8Array(elevations.length);
  const counts = new Uint32Array(height);
  const queue = new Int32Array(elevations.length);
  let head = 0;
  let tail = 0;
  let touchesEdge = false;
  let touchesMissing = false;
  function enqueue(index: number) {
    if (mask[index]) return;
    const elevation = elevations[index];
    if (!Number.isFinite(elevation)) { touchesMissing = true; return; }
    if (elevation > waterLevelM) return;
    mask[index] = 1;
    queue[tail++] = index;
  }
  enqueue(start);
  while (head < tail) {
    const cell = queue[head++];
    const row = Math.floor(cell / width);
    const col = cell % width;
    counts[row]++;
    if (col === 0 || col === width - 1 || row === 0 || row === height - 1) touchesEdge = true;
    if (col > 0) enqueue(cell - 1);
    if (col < width - 1) enqueue(cell + 1);
    if (row > 0) enqueue(cell - width);
    if (row < height - 1) enqueue(cell + width);
  }
  return { mask, counts, cells: tail, touchesEdge, touchesMissing };
}

export function maskAreaKm2(terrain: Pick<Terrain, 'y' | 'z'>, counts: Uint32Array) {
  const scale = 2 ** terrain.z * tileSize;
  const latitude = (pixel: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * pixel / scale)));
  const factor = earthRadiusM ** 2 * 2 * Math.PI / scale / 1_000_000;
  return counts.reduce((total, cells, row) => {
    const pixel = terrain.y * tileSize + row;
    return total + cells * factor * (Math.sin(latitude(pixel)) - Math.sin(latitude(pixel+1)));
  },0);
}

export function summarizeScenario(terrain: Terrain, seed: CellLocation, riseM: number, sensitivityM: number, points: SamplePoint[]) {
  if (!Number.isFinite(riseM) || riseM <= 0 || riseM > 30 || !Number.isFinite(sensitivityM) || sensitivityM < 0 || sensitivityM > 10) {
    throw new Error('Enter positive rises of up to 30 m and a sensitivity of 0–10 m.');
  }
  if (seed.x !== terrain.x || seed.y !== terrain.y) throw new Error('The seed falls outside this elevation tile.');
  const seedElevation = terrain.elevations[seed.row * terrain.width + seed.col];
  const waterLevelM = seedElevation + riseM;
  const predicted = inundate(terrain,seed,waterLevelM);
  const lower = inundate(terrain,seed,waterLevelM-sensitivityM);
  const upper = inundate(terrain,seed,waterLevelM+sensitivityM);
  const overlaps = points.flatMap(point => {
    const location = locateCell(point.latitude,point.longitude,terrain.z);
    if (location.x !== terrain.x || location.y !== terrain.y) return [];
    const index = location.row * terrain.width + location.col;
    return [{ label: point.label, available: Number.isFinite(terrain.elevations[index]), overlaps: predicted.mask[index] === 1 }];
  });
  return {
    riseM, sensitivityM, seedElevation, waterLevelM, predicted, overlaps,
    areaKm2: maskAreaKm2(terrain,predicted.counts),
    lowerKm2: maskAreaKm2(terrain,lower.counts), upperKm2: maskAreaKm2(terrain,upper.counts),
    pointsOutsideTile: points.length - overlaps.length,
  };
}

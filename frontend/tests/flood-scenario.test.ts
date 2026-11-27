import { describe, expect, it } from 'vitest';
import { inundate, locateCell, maskAreaKm2, terrainBounds } from '../src/lib/research/floodScenario';

describe('planar connected terrain screening', () => {
  it('retains connected cells, honors terrain barriers and exposes missing neighbors', () => {
    const grid = { width: 4, height: 4, elevations: Float32Array.from([
      2, 1, 6, 1,
      2, 5, 6, 1,
      1, 1, 6, 1,
      5, NaN, 1, 1,
    ]) };
    const result = inundate(grid, { row: 0, col: 0 }, 2);
    expect([...result.mask]).toEqual([1,1,0,0,1,0,0,0,1,1,0,0,0,0,0,0]);
    expect(result.cells).toBe(5);
    expect(result.touchesEdge).toBe(true);
    expect(result.touchesMissing).toBe(true);
    expect(inundate(grid, { row: 0, col: 0 }, 6).cells).toBe(15);
    expect(inundate(grid, { row: 0, col: 0 }, 1).cells).toBe(0);
  });

  it('keeps exact tile membership and spherical area consistent with the tile bounds', () => {
    const seed = locateCell(27.7,85.3,12);
    const bounds = terrainBounds({ ...seed, z: 12 });
    expect(bounds.west).toBeLessThan(85.3);
    expect(bounds.east).toBeGreaterThan(85.3);
    expect(bounds.south).toBeLessThan(27.7);
    expect(bounds.north).toBeGreaterThan(27.7);
    const radians = Math.PI / 180;
    const sphereRectangle = 6371.0088 ** 2 * (bounds.east - bounds.west) * radians *
      (Math.sin(bounds.north * radians) - Math.sin(bounds.south * radians));
    expect(maskAreaKm2({ y: seed.y, z: 12 }, new Uint32Array(256).fill(256))).toBeCloseTo(sphereRectangle, 7);
  });
});

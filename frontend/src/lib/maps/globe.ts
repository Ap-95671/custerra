import type { Feature, FeatureCollection, Geometry, LineString, Point } from 'geojson';
import type { HazardItem } from '../../types/hazard';
import type { IntelligenceItem } from '../../types/intelligence';
import type { Journey } from '../../types/journey';
import { reportedPositions, sourceGeometry } from './sourceGeometry';

export const globeFamilies = ['Earthquake', 'Wildfire', 'Flood', 'Cyclone', 'Volcano', 'Other'] as const;
export type GlobeFamily = typeof globeFamilies[number];
export const globeColors: Record<GlobeFamily, string> = {
  Earthquake: '#efa76d', Wildfire: '#e97665', Flood: '#71bdf8', Cyclone: '#cfb0ed', Volcano: '#ef8c99', Other: '#aad6bc',
};

export function globeFamily(hazard: string): GlobeFamily {
  if (hazard === 'EARTHQUAKE') return 'Earthquake';
  if (hazard === 'WILDFIRE') return 'Wildfire';
  if (hazard === 'FLOOD') return 'Flood';
  if (['CYCLONE', 'HURRICANE', 'TYPHOON'].includes(hazard)) return 'Cyclone';
  if (hazard === 'VOLCANIC_ERUPTION') return 'Volcano';
  return 'Other';
}

type Mark = { id: string; color: string };
const feature = <G extends Geometry>(geometry: G, properties: Mark): Feature<G, Mark> => ({ type: 'Feature', geometry, properties });
const collection = <G extends Geometry>(features: Feature<G, Mark>[]): FeatureCollection<G, Mark> => ({ type: 'FeatureCollection', features });

export function globeFeatures(items: HazardItem[], sourceItems: IntelligenceItem[], families: ReadonlySet<GlobeFamily>, areas: boolean) {
  const points: Feature<Point, Mark>[] = [];
  const geometry: Feature<Geometry, Mark>[] = [];
  const seen = new Set<string>();
  for (const { event } of items.slice(0, 700)) {
    const family = globeFamily(event.hazardType);
    if (!families.has(family)) continue;
    const id = `${event.source}:${event.externalId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    points.push(feature({ type: 'Point', coordinates: [event.longitude, event.latitude] }, { id, color: globeColors[family] }));
  }
  for (const { event } of sourceItems.slice(0, 700)) {
    const family = globeFamily(event.hazardType);
    if (!families.has(family)) continue;
    const id = `INTELLIGENCE:${event.source}:${event.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const properties = { id, color: globeColors[family] };
    try {
      const outline = event.geometry && sourceGeometry(event.geometry, 0) as Geometry;
      if (outline?.type === 'Point') points.push(feature(outline, properties));
      else if (outline && areas && geometry.length < 100) geometry.push(feature(outline, properties));
      const position = event.track.at(-1);
      if (position && outline?.type !== 'Point') {
        points.push(feature({ type: 'Point', coordinates: [position.longitude, position.latitude] }, properties));
      }
      if (areas && geometry.length < 100) {
        const track = reportedPositions(event.track.slice(-500), 0) as LineString | null;
        if (track) geometry.push(feature(track, properties));
      }
    } catch {
      // The source text remains in the accessible list.
    }
  }
  return { points: collection(points), geometry: collection(geometry) };
}

export function journeyLayer(journey: Journey | null) {
  const features = journey ? [feature<LineString>({
    type: 'LineString', coordinates: journey.route.points.map(point => [point.longitude, point.latitude]),
  }, { id: journey.id, color: '#d9f4ae' })] : [];
  return collection(features);
}

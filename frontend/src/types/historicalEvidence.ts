import { z } from 'zod';

const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const ring = z.array(position).min(4);
export const polygonSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: z.array(ring).min(1) }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(ring).min(1)).min(1) }),
]);
export const floodSceneSchema = z.object({
  id: z.number().int(), version: z.number().int(), activation: z.string(), area: z.string(),
  acquiredAt: z.iso.datetime({ offset: true }), deliveredAt: z.iso.datetime({ offset: true }),
  sensor: z.string(), processingMethods: z.array(z.string()), sourceUrl: z.string(), productUrl: z.string(),
  attribution: z.string(), useTerms: z.string(), sha256: z.string(),
  footprintAvailable: z.boolean(), qualityMaskAvailable: z.boolean(), sourceImageryAvailable: z.boolean(),
});
export const floodDetailSchema = z.object({
  classification: z.literal('HISTORICAL_MAPPED_EVIDENCE'), scene: floodSceneSchema,
  boundary: polygonSchema, footprints: z.array(polygonSchema),
});
const match = z.object({
  index: z.number().int(), status: z.enum(['MAPPED_INTERSECTION', 'TOUCHES_MAPPED_BOUNDARY', 'NEAR_MAPPED_FLOOD',
    'NO_MAPPED_INTERSECTION', 'OUTSIDE_SCENE_WINDOW', 'OUTSIDE_NOMINAL_AREA', 'FOOTPRINT_UNAVAILABLE']),
  closestMappedMetres: z.number().nullable(),
});
export const floodRouteSchema = z.object({
  classification: z.literal('HISTORICAL_MAPPED_EVIDENCE'), scene: floodSceneSchema,
  comparisonWindowMinutes: z.number(), nearDistanceMetres: z.number(),
  segments: z.array(match.extend({ lengthWithinMetres: z.number().nullable() })),
  waypoints: z.array(match),
});
export const timedWaypointsSchema = z.array(z.object({
  longitude: z.number().min(-180).max(180), latitude: z.number().min(-85).max(85),
  at: z.iso.datetime({ offset: true }),
})).min(2).max(100);

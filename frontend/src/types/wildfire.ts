import { z } from 'zod';

const position = z.tuple([z.number(), z.number()]);
const polygon = z.array(z.array(position).min(4)).min(1);
const perimeterGeometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: polygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(polygon).min(1) }),
]);
const incident = z.object({
  id: z.number().int().positive(), name: z.string(), mappedAt: z.string().nullable(),
  sourceUpdatedAt: z.string().nullable(), sourceAcres: z.number().nonnegative().nullable(),
  geometryProcessing: z.string().optional(), originalGeometrySha256: z.string().optional(), finerSource: z.boolean().optional(),
});
const perimeter = z.object({ incident, latitude: z.number(), longitude: z.number(), geometry: perimeterGeometry });
const report = z.object({
  coverage: z.enum(['PARTIAL', 'STALE', 'UNAVAILABLE']), retrievedAt: z.string().nullable(),
  sourceUrl: z.string(), rejected: z.number().int().nonnegative(), truncated: z.boolean(),
  diagnostics: z.object({ rowsExamined: z.number().int().nonnegative(), repaired: z.number().int().nonnegative(), finerSourceRows: z.number().int().nonnegative().optional(),
    rejectionReasons: z.record(z.string(), z.number().int().nonnegative()), responseSha256: z.string(),
    finerResponseSha256: z.string().nullish(),
  }).nullish(),
  sourceIssue: z.string().nullish(),
});

export const wildfireSource = 'https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824';
export const wildfireMapSchema = report.extend({ items: z.array(perimeter).max(100) });
export const wildfireRouteSchema = report.extend({ items: z.array(z.object({
  incident,
  spatial: z.object({
    intersects: z.literal(true), lengthWithinKm: z.number().nonnegative(),
    segmentIndices: z.array(z.number().int().nonnegative()).min(1), method: z.string(),
  }),
})).max(30) });

export type WildfirePerimeter = z.infer<typeof perimeter>;
export type WildfireMapReport = z.infer<typeof wildfireMapSchema>;
export type WildfireRouteReport = z.infer<typeof wildfireRouteSchema>;

export const wildfireCoverageMessage = {
  PARTIAL: 'This feed carries available U.S. wildfire perimeters. Some incidents have no published perimeter.',
  STALE: 'Showing a previously retrieved snapshot. Open the source for the latest available information.',
  UNAVAILABLE: 'The wildfire perimeter feed is unavailable. Open the source or try again.',
};

import { z } from 'zod';
import { evidenceSchema } from './journey';
import { intelligenceEventSchema } from './intelligence';
const time = z.string().datetime({ offset: true });
const summary = z.object({ id: z.string().uuid(), query: z.object({ latitude: z.number(), longitude: z.number(), radiusKm: z.number(), from: time, to: time, minMagnitude: z.number() }), fetchedAt: time, eventCount: z.number().int().nonnegative(), truncated: z.boolean() });
export const historyListSchema = z.object({ snapshots: z.array(summary).max(20), hasNext: z.boolean() });
export const historySchema = summary.extend({ modelVersion: z.string(), exposureYears: z.number().positive(), annualFrequency: z.number().nonnegative().nullable(), events: z.array(evidenceSchema), source: z.object({ attribution: z.string(), documentationUrl: z.string() }), explanation: z.string() });
export type History = z.infer<typeof historySchema>;

const timestamp = z.iso.datetime({ offset: true });
export const archiveSchema = z.object({
  from: z.iso.date(), through: z.iso.date(), retrievedAt: timestamp,
  sources: z.array(z.object({ name: z.enum(['NWS', 'EONET']), coverage: z.enum(['PARTIAL', 'OUTSIDE_WINDOW', 'UNAVAILABLE']), retrievedAt: timestamp.nullable(), detail: z.string() })),
  records: z.array(intelligenceEventSchema).max(400),
});
export type ArchivedReports = z.infer<typeof archiveSchema>;

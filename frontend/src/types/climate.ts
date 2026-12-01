import { z } from 'zod';

const fitSchema = z.object({ changePerDecade: z.number(), lower95: z.number(), upper95: z.number(), lagYears: z.number() });

export const climateSchema = z.object({
  referenceStart: z.literal('1991-01-01'),
  referenceEnd: z.literal('2020-12-31'),
  years: z.array(z.object({ year: z.number().int().min(1991).max(2020), meanTemperatureC: z.number().nullable(), precipitationMm: z.number().nonnegative().nullable() })).length(30),
  monthlyNormals: z.array(z.object({ month: z.number().int().min(1).max(12), normalTemperatureC: z.number().nullable(), normalPrecipitationMm: z.number().nonnegative().nullable(), precipitationStdDevMm: z.number().nonnegative().nullable().optional() })).length(12),
  temperatureChangePerDecadeC: z.number().nullable(),
  precipitationChangePerDecadeMm: z.number().nullable(),
  historicalIndicators: z.array(z.object({ year: z.number().int(), daysAtLeast35C: z.number().int().nonnegative().nullable(),
    monthsBelowLocalRainfallP20: z.number().int().min(0).max(12).nullable(),
    meanTemperatureAnomalyC: z.number().nullable(), precipitationAnomalyMm: z.number().nullable() })).length(30).optional(),
  temperatureFit: fitSchema.nullish(),
  precipitationFit: fitSchema.nullish(),
  missingTemperatureDays: z.number().int().nonnegative(),
  missingPrecipitationDays: z.number().int().nonnegative(),
  gridLatitude: z.number().min(-90).max(90),
  gridLongitude: z.number().min(-180).max(180),
  resolutionDegrees: z.literal(0.25),
  retrievedAt: z.string().datetime({ offset: true }),
  source: z.string(),
  sourceUrl: z.literal('https://open-meteo.com/en/docs/historical-weather-api'),
}).superRefine((value, context) => {
  if (value.years.some((row, index) => row.year !== 1991 + index) || value.monthlyNormals.some((row, index) => row.month !== index + 1)) {
    context.addIssue({ code: 'custom', message: 'Climate data contains duplicate or unordered periods' });
  }
});

export type ClimateProfile = z.infer<typeof climateSchema>;

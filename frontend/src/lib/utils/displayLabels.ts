const noticeLabels: Record<string, string> = {
  NEW_MATCHING_OBSERVATION: 'New matching report',
  UPDATED_MATCHING_EVIDENCE: 'Matching report updated',
  NO_LONGER_MATCHING: 'Report no longer matches',
  NEW_EVIDENCE: 'New official alert',
  UPDATED_EVIDENCE: 'Official alert updated',
};

// Normalize enum values for display while keeping mixed-case source text intact.
export function displayLabel(value: string | null | undefined, fallback = 'Unknown'): string {
  if (!value) return fallback;
  if (value === 'NOT_CONFIGURED' || value.startsWith('NOT_CONFIGURED:')) return 'Source unavailable in this installation';
  if (!/^[A-Z]+(?:_[A-Z0-9]+)*$/.test(value)) return value;
  const label = value.toLowerCase().replaceAll('_', ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function noticeLabel(value: string): string {
  return Object.hasOwn(noticeLabels, value) ? noticeLabels[value] : displayLabel(value);
}

const measurementLabels: Record<string, string> = {
  depthKm: 'Depth (km)',
  bright_ti4: 'Brightness temperature, I4 band (K)',
  bright_ti5: 'Brightness temperature, I5 band (K)',
  frp: 'Fire radiative power (MW)',
  scan: 'Pixel width across track (km)',
  track: 'Pixel width along track (km)',
  daynight: 'Day or night',
};

export function fieldLabel(value: string): string {
  if (Object.hasOwn(measurementLabels, value)) return measurementLabels[value];
  const words = value.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function reportedLabel(value: string | null | undefined): string | undefined {
  const text = value?.trim();
  if (!text || /^(unknown|not[ _]supplied|not[ _]specified|unspecified)$/i.test(text)) return;
  return displayLabel(text);
}

export function coverageLabel(value: string | null | undefined): string {
  if (value === 'TRUNCATED') return 'Result limit reached';
  return reportedLabel(value) ?? 'Not reported';
}

export function providerNote(note: string): string {
  if (note === 'Geometry intersection is not physical impact or a safety determination. Overall risk remains UNKNOWN.') {
    return 'Map overlap alone cannot establish physical impact or travel safety.';
  }
  if (note.startsWith('PROVIDER_BUSY')) return 'The source is busy. Try again shortly.';
  if (note.startsWith('PROVIDER_BACKOFF')) return 'The source recently failed. Try again shortly.';
  if (note === 'PROVIDER_TIMEOUT') return 'The source did not respond in time.';
  if (note === 'PROVIDER_UNAVAILABLE') return 'The source could not be reached.';
  return displayLabel(note);
}

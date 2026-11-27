export const formatTimestamp = (value: string) =>
  new Date(value).toLocaleString(undefined, { timeZoneName: 'short' });

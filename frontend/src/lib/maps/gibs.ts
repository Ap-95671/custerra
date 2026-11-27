const host = 'https://gibs.earthdata.nasa.gov';
const tiles = `${host}/wmts/epsg3857/best`;

type Product = {
  id: string;
  title: string;
  maxNativeZoom: number;
  format: 'jpeg' | 'png';
  source: string;
  note?: string;
  legend?: string;
};

export const baseProducts = {
  natural: {
    id: 'MODIS_Terra_CorrectedReflectance_TrueColor', title: 'Natural color', maxNativeZoom: 9, format: 'jpeg',
    source: 'https://gis.earthdata.nasa.gov/portal/home/item.html?id=780c03ffe3dc42e8bb03ca3b07bb283e',
  },
  infrared: {
    id: 'MODIS_Terra_CorrectedReflectance_Bands721', title: 'False color · bands 7, 2, 1', maxNativeZoom: 9, format: 'jpeg',
    source: 'https://worldview.earthdata.nasa.gov/?l=MODIS_Terra_CorrectedReflectance_Bands721',
    note: 'Near- and shortwave-infrared bands help reveal water, vegetation and possible burn scars. Confirm apparent changes against source products.',
  },
} as const satisfies Record<string, Product>;

export const overlayProducts = {
  flood: {
    id: 'MODIS_Combined_Flood_3-Day', title: 'Detected flooding · 3-day window', maxNativeZoom: 9, format: 'png',
    source: 'https://worldview.earthdata.nasa.gov/?tr=flood-product', legend: `${host}/legends/MODIS_Flood_H.svg`,
    note: 'Terra and Aqua MODIS combine observations from the selected date and the preceding two days. Persistent clouds can obscure water.',
  },
  radar: {
    id: 'OPERA_L3_Dynamic_Surface_Water_Extent-Sentinel-1', title: 'Surface water · Sentinel-1 radar', maxNativeZoom: 12, format: 'png',
    source: 'https://podaac.jpl.nasa.gov/dataset/OPERA_L3_DSWX-S1_V1', legend: `${host}/legends/OPERA_Dynamic_Surface_Water_Extent_S1_H.svg`,
    note: 'NASA OPERA classifies surface water from modified Copernicus Sentinel data. Coverage depends on the radar revisit. Detected water can include permanent water.',
  },
  optical: {
    id: 'OPERA_L3_Dynamic_Surface_Water_Extent-HLS', title: 'Surface water · Landsat and Sentinel-2', maxNativeZoom: 12, format: 'png',
    source: 'https://podaac.jpl.nasa.gov/dataset/OPERA_L3_DSWX-HLS_V1', legend: `${host}/legends/OPERA_Dynamic_Surface_Water_Extent_H.svg`,
    note: 'NASA OPERA classifies surface water from Harmonized Landsat and modified Copernicus Sentinel-2 data. Local observations depend on clear views and sensor coverage.',
  },
  cloud: {
    id: 'MODIS_Terra_Cloud_Fraction_Day', title: 'Daytime cloud fraction', maxNativeZoom: 6, format: 'png',
    source: 'https://worldview.earthdata.nasa.gov/?l=MODIS_Terra_Cloud_Fraction_Day', legend: `${host}/legends/MODIS_Cloud_Fraction_H.svg`,
    note: 'Terra MODIS estimates the cloud fraction during daylight overpasses. The fraction describes the product grid, so cloud cover can vary within it.',
  },
} as const satisfies Record<string, Product>;

export type Imagery = keyof typeof baseProducts;
export type ImageryOverlay = keyof typeof overlayProducts | '';
export type ImagerySelection = { before: string; after: string; imagery: Imagery; overlay: ImageryOverlay };
export type { Product };

export const archiveStart = '2000-02-24';

export function isoDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export function coordinate(value: string | undefined, maximum: number) {
  if (!value?.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= maximum ? number : null;
}

function matrix(product: Product) {
  return `GoogleMapsCompatible_Level${product.maxNativeZoom}`;
}

export function gibsTileUrl(product: Product, day: string) {
  return `${tiles}/${product.id}/default/${day}/${matrix(product)}/{z}/{y}/{x}.${product.format}`;
}

export function gibsDomainUrl(product: Product, day: string) {
  const query = new URLSearchParams({ SERVICE: 'WMTS', REQUEST: 'DescribeDomains', VERSION: '1.0.0',
    LAYER: product.id, TILEMATRIXSET: matrix(product) });
  const date = encodeURIComponent(day);
  // GIBS expects a literal interval delimiter in TIME and rejects an escaped slash.
  return `${tiles}/wmts.cgi?${query}&TIME=${date}/${date}`;
}

export function domainHasDate(domain: string, day: string) {
  return domain.split(',').some(value => {
    const [start, end, period] = value.trim().split('/');
    if (end === undefined) return start === day;
    return period === 'P1D' && isoDay(start) && isoDay(end) && start <= day && day <= end;
  });
}

export async function dateIsPublished(product: Product, day: string, signal: AbortSignal) {
  const response = await fetch(gibsDomainUrl(product, day), { credentials: 'omit', signal });
  if (!response.ok) throw new Error('NASA imagery catalog unavailable');
  const xml = new DOMParser().parseFromString(await response.text(), 'text/xml');
  const time = Array.from(xml.getElementsByTagNameNS('*', 'DimensionDomain')).find(dimension =>
    dimension.getElementsByTagNameNS('*', 'Identifier')[0]?.textContent === 'time');
  const domain = time?.getElementsByTagNameNS('*', 'Domain')[0]?.textContent;
  if (domain == null) throw new Error('NASA imagery catalog response did not contain dates');
  return domainHasDate(domain, day);
}

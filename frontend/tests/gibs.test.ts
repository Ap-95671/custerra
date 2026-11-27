import { describe, expect, it } from 'vitest';
import { baseProducts, coordinate, domainHasDate, gibsDomainUrl, gibsTileUrl, isoDay, overlayProducts } from '../src/lib/maps/gibs';

describe('NASA GIBS imagery selection', () => {
  it('requests the exact archive date and respects each product’s tile grid', () => {
    const url = new URL(gibsDomainUrl(overlayProducts.radar, '2025-07-04'));
    expect(url.host).toBe('gibs.earthdata.nasa.gov');
    expect(url.search).toContain('&TIME=2025-07-04/2025-07-04');
    expect(url.searchParams.get('TIME')).toBe('2025-07-04/2025-07-04');
    expect(url.searchParams.get('TILEMATRIXSET')).toBe('GoogleMapsCompatible_Level12');
    expect(gibsTileUrl(baseProducts.natural, '2025-07-04')).toContain('/2025-07-04/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg');
  });

  it('recognizes real calendar dates and never fills a catalog gap', () => {
    expect(isoDay('2024-02-29')).toBe(true);
    expect(isoDay('2025-02-29')).toBe(false);
    expect(isoDay('2025-2-03')).toBe(false);
    const domain = '2020-01-01/2020-01-08/P1D,2020-01-10,2020-01-12/2020-01-12/P1D';
    expect(domainHasDate(domain, '2020-01-08')).toBe(true);
    expect(domainHasDate(domain, '2020-01-09')).toBe(false);
    expect(domainHasDate(domain, '2020-01-10')).toBe(true);
    expect(domainHasDate(domain, '2020-01-12')).toBe(true);
    expect(domainHasDate('', '2020-01-01')).toBe(false);
  });

  it('rejects missing or non-finite map focus coordinates', () => {
    expect(coordinate('0', 85)).toBe(0);
    expect(coordinate('90', 85)).toBeNull();
    expect(coordinate(' ', 85)).toBeNull();
    expect(coordinate('Infinity', 180)).toBeNull();
  });
});

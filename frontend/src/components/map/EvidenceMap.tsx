'use client';

import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import type { GeoJsonObject } from 'geojson';
import { mapConfig } from '../../lib/maps/mapConfig';
import { useLocale } from '../../lib/i18n/locale';

export type EvidenceLayer = {
  geometry: GeoJsonObject;
  color: string;
  dashed?: boolean;
};

export default function EvidenceMap({ layers, label }: { layers: EvidenceLayer[]; label: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [tileError, setTileError] = useState(false);
  const { t } = useLocale();

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { minZoom: 2, maxZoom: 17, scrollWheelZoom: false });
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container.current);
    L.tileLayer(mapConfig.tileUrl, { attribution: mapConfig.attribution, maxZoom: 17 })
      .on('tileerror', () => setTileError(true)).addTo(map);
    const all = L.featureGroup().addTo(map);
    for (const { geometry, color, dashed } of layers) {
      L.geoJSON(geometry, {
        style: { color, weight: 2, fillOpacity: dashed ? 0 : 0.25, dashArray: dashed ? '6 6' : undefined },
        pointToLayer: (_feature, coordinate) => L.circleMarker(coordinate, { color, radius: 5, fillOpacity: 0.9 }),
      }).addTo(all);
    }
    const target = all.getBounds();
    if (target.isValid()) map.fitBounds(target, { padding: [20, 20], maxZoom: 14 });
    else map.setView([15, 0], 2);
    return () => {
      resize.disconnect();
      map.remove();
    };
  }, [layers]);

  return <>
    <div ref={container} className="route-map historical-map" role="region" aria-label={label} />
    {tileError && <p role="status">{t('Some map tiles could not load. The mapped outlines remain available.')}</p>}
  </>;
}

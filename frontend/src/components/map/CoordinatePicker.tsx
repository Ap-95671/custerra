'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { mapConfig } from '../../lib/maps/mapConfig';

export type MapPoint = { latitude: number; longitude: number };

export default function CoordinatePicker({ point, onPick }: { point: MapPoint | null; onPick?: (point: MapPoint) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const callback = useRef(onPick);
  useEffect(() => { callback.current = onPick; }, [onPick]);
  useEffect(() => {
    if (!node.current) return;
    const instance = L.map(node.current, { minZoom: 2 }).setView([22, 20],2);
    map.current = instance;
    L.tileLayer(mapConfig.tileUrl, { maxZoom: 19, attribution: mapConfig.attribution }).addTo(instance);
    instance.on('click', (event: L.LeafletMouseEvent) => {
      const location = event.latlng.wrap();
      callback.current?.({ latitude: Number(location.lat.toFixed(5)), longitude: Number(location.lng.toFixed(5)) });
    });
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(node.current);
    return () => { resize.disconnect(); instance.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !point || Math.abs(point.latitude) > 85) return;
    const marker = L.circleMarker([point.latitude,point.longitude], { radius: 7, color: '#eb9b74', weight: 3 }).addTo(instance);
    instance.panInside(marker.getLatLng(), { animate: false, padding: [20,20] });
    return () => { marker.remove(); };
  }, [point]);
  return <div ref={node} className="coordinate-picker" aria-label="Location selection map. You can also enter coordinates directly." />;
}

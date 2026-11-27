'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { mapConfig } from '../../lib/maps/mapConfig';
import { terrainBounds, type Terrain } from '../../lib/research/floodScenario';

export default function ScenarioMap({ terrain, mask, seed }: { terrain: Terrain; mask: Uint8Array; seed: [number, number] }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!element.current) return;
    const bounds = terrainBounds(terrain);
    const corners: L.LatLngBoundsExpression = [[bounds.south,bounds.west],[bounds.north,bounds.east]];
    const map = L.map(element.current).fitBounds(corners, { animate: false, padding: [16,16] });
    L.tileLayer(mapConfig.tileUrl, { maxZoom: 19, attribution: mapConfig.attribution }).addTo(map);
    const canvas = document.createElement('canvas');
    canvas.width = terrain.width;
    canvas.height = terrain.height;
    const context = canvas.getContext('2d');
    if (context) {
      const pixels = context.createImageData(terrain.width, terrain.height);
      for (let index = 0; index < mask.length; index++) {
        if (mask[index]) pixels.data.set([30,95,206,155],index*4);
      }
      context.putImageData(pixels,0,0);
      L.imageOverlay(canvas.toDataURL('image/png'), corners, { alt: 'Modeled connected cells for this hypothetical flood scenario' }).addTo(map);
    }
    L.rectangle(corners, { stroke: true, weight: 1, color: '#9159b6', fill: false }).addTo(map);
    L.circleMarker(seed, { weight: 3, radius: 8, color: '#dd815b', fillOpacity: 0.65 }).bindTooltip('Chosen starting cell').addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(element.current);
    return () => { resize.disconnect(); map.remove(); };
  }, [mask, terrain, seed]);
  return <div ref={element} className="route-map" aria-label="Hypothetical flood scenario map with a terrain tile boundary" />;
}

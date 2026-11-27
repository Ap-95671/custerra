'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import L from 'leaflet';
import { baseProducts, dateIsPublished, gibsTileUrl, overlayProducts, type ImagerySelection, type Product } from '../../lib/maps/gibs';
import { mapConfig } from '../../lib/maps/mapConfig';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { wildfireSource, type WildfirePerimeter } from '../../types/wildfire';
import styles from './satellite.module.css';

const sides = ['before', 'after'] as const;
const referenceLabels = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Reference_Labels_15m/default/GoogleMapsCompatible_Level13/{z}/{y}/{x}.png';
type Side = typeof sides[number];
type Display = 'checking' | 'loading' | 'ready' | 'partial' | 'missing' | 'catalogError' | 'tileError';
type DateDisplay = { imagery: Display; overlay: Display };
const checking: DateDisplay = { imagery: 'checking', overlay: 'checking' };

const messages: Record<Display, string> = {
  checking: 'Checking date availability…',
  loading: 'Loading map tiles…',
  ready: 'Tiles loaded',
  partial: 'Some tiles could not load',
  missing: 'Date unavailable in the NASA archive',
  catalogError: 'Could not check the NASA archive',
  tileError: 'Tiles could not load',
};

function clipPanes(map: L.Map, split: number) {
  const size = map.getSize();
  const topLeft = map.containerPointToLayerPoint([0, 0]);
  const bottomRight = map.containerPointToLayerPoint(size);
  const middle = topLeft.x + size.x * split / 100;
  const clip = (left: number, right: number) => `rect(${topLeft.y}px, ${right}px, ${bottomRight.y}px, ${left}px)`;
  map.getPane('satellite-before')!.style.clip = clip(topLeft.x, middle);
  map.getPane('satellite-after')!.style.clip = clip(middle, bottomRight.x);
}

export default function SatelliteMap({ selection, latitude, longitude, zoom, split, overlayOpacity, wildfires }: {
  selection: ImagerySelection;
  latitude: number;
  longitude: number;
  zoom: number;
  split: number;
  overlayOpacity: number;
  wildfires: WildfirePerimeter[];
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const divider = useRef(split);
  const opacity = useRef(overlayOpacity);
  const overlays = useRef<L.TileLayer[]>([]);
  const [result, setResult] = useState<{ selection: ImagerySelection; before: DateDisplay; after: DateDisplay }>();

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { minZoom: 2, maxZoom: 12, scrollWheelZoom: false, zoomAnimation: false });
    instance.setView([latitude, longitude], zoom);
    map.current = instance;
    L.tileLayer(mapConfig.tileUrl, { attribution: mapConfig.attribution, maxZoom: 12 }).addTo(instance);
    for (const side of sides) {
      const pane = instance.createPane(`satellite-${side}`);
      pane.style.zIndex = '250';
      pane.style.pointerEvents = 'none';
    }
    const labelsPane = instance.createPane('satellite-labels');
    labelsPane.style.zIndex = '260';
    labelsPane.style.pointerEvents = 'none';
    L.tileLayer(referenceLabels, {
      pane: 'satellite-labels', maxZoom: 12, referrerPolicy: 'no-referrer',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance);
    function clip() { clipPanes(instance, divider.current); }
    instance.on('move zoom resize', clip);
    clip();
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
    };
  }, [latitude, longitude, zoom]);

  useEffect(() => {
    divider.current = split;
    if (map.current) clipPanes(map.current, split);
  }, [split]);

  useEffect(() => {
    opacity.current = overlayOpacity;
    overlays.current.forEach(layer => layer.setOpacity(overlayOpacity / 100));
  }, [overlayOpacity]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || wildfires.length === 0) return;
    const group = L.geoJSON(wildfires.map(({ geometry, incident }) => ({ type: 'Feature', geometry, properties: { incident } })), {
      style: { color: '#f97b4f', weight: 2, fillOpacity: 0.18, className: 'satellite-wildfire' },
      onEachFeature: (feature, layer) => {
        const incident = feature.properties.incident as WildfirePerimeter['incident'];
        const text = document.createElement('span');
        text.textContent = `${incident.name} · ${incident.mappedAt ? `Mapped ${formatTimestamp(incident.mappedAt)}` : 'Mapping date unavailable'}`;
        layer.bindTooltip(text);
      },
    }).addTo(instance);
    const credit = `<a href="${wildfireSource}">NIFC WFIGS wildfire perimeters</a>`;
    instance.attributionControl.addAttribution(credit);
    return () => { group.remove(); instance.attributionControl.removeAttribution(credit); };
  }, [wildfires, latitude, longitude, zoom]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    let disposed = false;
    const layers: L.TileLayer[] = [];
    const activeOverlays = overlays.current;

    function report(side: Side, kind: keyof DateDisplay, value: Display) {
      if (disposed) return;
      setResult(previous => {
        const current = previous?.selection === selection ? previous : { selection, before: checking, after: checking };
        if (current[side][kind] === value) return current;
        return { ...current, [side]: { ...current[side], [kind]: value } };
      });
    }

    async function load(side: Side, kind: keyof DateDisplay, product: Product) {
      const date = selection[side];
      try {
        const published = await dateIsPublished(product, date, controller.signal);
        if (disposed) return;
        if (!published) {
          report(side, kind, 'missing');
          return;
        }
      } catch {
        report(side, kind, 'catalogError');
        return;
      }

      const layer = L.tileLayer(gibsTileUrl(product, date), {
        pane: `satellite-${side}`, maxNativeZoom: product.maxNativeZoom, maxZoom: 12, keepBuffer: 1,
        opacity: kind === 'overlay' ? opacity.current / 100 : 1, zIndex: kind === 'overlay' ? 2 : 1,
        referrerPolicy: 'no-referrer',
      });
      let loaded = 0;
      let failed = 0;
      layer.on('loading', () => {
        loaded = 0;
        failed = 0;
        report(side, kind, 'loading');
      });
      layer.on('tileload', () => { loaded++; });
      layer.on('tileerror', () => { failed++; });
      layer.on('load', () => report(side, kind, failed === 0 ? 'ready' : loaded ? 'partial' : 'tileError'));
      layers.push(layer);
      if (kind === 'overlay') activeOverlays.push(layer);
      layer.addTo(instance!);
    }

    for (const side of sides) {
      void load(side, 'imagery', baseProducts[selection.imagery]);
      if (selection.overlay) void load(side, 'overlay', overlayProducts[selection.overlay]);
    }
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      controller.abort();
      layers.forEach(layer => layer.off().remove());
      activeOverlays.length = 0;
    };
  }, [selection, latitude, longitude, zoom]);

  return <figure className={styles.figure}>
    <div className={styles.stage} style={{ '--split': `${split}%` } as CSSProperties}>
      <div className={styles.map} ref={container} role="region" aria-label="Satellite imagery comparison map" />
      <div className={styles.divider} aria-hidden="true" />
    </div>
    <figcaption className={styles.metadata}>
      {sides.map(side => {
        const status = result?.selection === selection ? result[side] : checking;
        return <div key={side} role="status" className={styles.dateStatus}>
          <strong>{side === 'before' ? 'Before · left' : 'After · right'}</strong>
          <time dateTime={selection[side]}>{selection[side]} UTC</time>
          <span>Imagery · {messages[status.imagery]}</span>
          {selection.overlay && <span>Overlay · {messages[status.overlay]}</span>}
        </div>;
      })}
    </figcaption>
  </figure>;
}

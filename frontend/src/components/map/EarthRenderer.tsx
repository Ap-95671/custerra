'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Map as GlobeMap, NavigationControl, AttributionControl, setWorkerCount, setMaxParallelImageRequests, setWorkerUrl,
  type GeoJSONSource, type RasterTileSource, type MapMouseEvent, type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { terrainUrl, terrainAttribution } from '../../lib/maps/terrarium';
import { mapConfig } from '../../lib/maps/mapConfig';
import { baseProducts, gibsTileUrl, overlayProducts, type Product } from '../../lib/maps/gibs';
import type { globeFeatures, journeyLayer } from '../../lib/maps/globe';
import { wildfireSource, type WildfirePerimeter } from '../../types/wildfire';

type Viewport = { latitude: number; longitude: number; zoom: number };
export type GlobeImagery = '' | 'natural' | 'infrared' | 'flood' | 'radar' | 'optical';
type Props = {
  initial: Viewport | null;
  focus: { latitude: number; longitude: number } | null;
  selectedWildfire: WildfirePerimeter | null;
  features: ReturnType<typeof globeFeatures>;
  route: ReturnType<typeof journeyLayer>;
  wildfires: WildfirePerimeter[];
  terrain: boolean;
  light: boolean;
  imagery: GlobeImagery;
  day: string;
  opacity: number;
  onFailure: () => void;
  onPick: (latitude: number, longitude: number) => void;
  onInspect: (id: string) => void;
  onMove: (view: Viewport) => void;
};

const empty = { type: 'FeatureCollection', features: [] } as const;
const webglSelection = ['earth-points', 'earth-clusters', 'earth-boundaries', 'earth-tracks'];
const style: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sources: {
    base: { type: 'raster', tiles: [mapConfig.tileUrl], tileSize: 256, maxzoom: 19, attribution: mapConfig.attribution },
    observations: { type: 'geojson', data: { ...empty, features: [] }, cluster: true, clusterMaxZoom: 8, clusterRadius: 44 },
    bounds: { type: 'geojson', data: { ...empty, features: [] } },
    journey: { type: 'geojson', data: { ...empty, features: [] } },
    wildfires: { type: 'geojson', data: { ...empty, features: [] }, attribution: `<a href="${wildfireSource}">NIFC WFIGS wildfire perimeters</a>` },
  },
  layers: [
    { id: 'earth-background', type: 'background', paint: { 'background-color': '#1e2929' } },
    { id: 'earth-base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.65, 'raster-fade-duration': 0 } },
    { id: 'earth-boundaries', type: 'fill', source: 'bounds', filter: ['==', ['geometry-type'], 'Polygon'], paint: {
      'fill-color': ['get', 'color'], 'fill-opacity': 0.27, 'fill-outline-color': ['get', 'color'],
    } },
    { id: 'earth-tracks', type: 'line', source: 'bounds', filter: ['==', ['geometry-type'], 'LineString'], paint: {
      'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2, 2],
    } },
    { id: 'earth-wildfires', type: 'fill', source: 'wildfires', paint: { 'fill-color': '#f36a38', 'fill-opacity': 0.4 } },
    { id: 'earth-wildfire-outlines', type: 'line', source: 'wildfires', paint: { 'line-color': '#fc825b', 'line-width': 2 } },
    { id: 'earth-journey', type: 'line', source: 'journey', paint: { 'line-color': '#a0ce63', 'line-width': 4, 'line-opacity': 0.95 } },
    { id: 'earth-clusters', type: 'circle', source: 'observations', filter: ['has', 'point_count'], paint: {
      'circle-color': '#2a6266', 'circle-opacity': 0.94, 'circle-radius': ['step', ['get', 'point_count'], 11, 10, 15, 30, 20],
      'circle-stroke-color': '#effaf6', 'circle-stroke-width': 2,
    } },
    { id: 'earth-points', type: 'circle', source: 'observations', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ['get', 'color'], 'circle-radius': 5.5, 'circle-stroke-color': '#172523', 'circle-stroke-width': 1.5,
    } },
  ],
};

export function globeSupported() {
  const platform = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !platform.connection?.saveData && (platform.deviceMemory === undefined || platform.deviceMemory > 2);
}

function wildfireBounds(perimeter: WildfirePerimeter): [[number, number], [number, number]] {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  const { geometry, longitude: center } = perimeter;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) for (const [longitude, latitude] of polygon[0]) {
    const aligned = longitude + 360 * Math.round((center - longitude) / 360);
    west = Math.min(west, aligned);
    east = Math.max(east, aligned);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  const visibleLatitude = (latitude: number) => Math.max(-85, Math.min(85, latitude));
  return [[west, visibleLatitude(south)], [east, visibleLatitude(north)]];
}

export default function EarthRenderer(props: Props) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<GlobeMap | null>(null);
  const latest = useRef(props);
  const [ready, setReady] = useState(false);
  const [tileError, setTileError] = useState(false);
  const initial = useRef(props.initial);
  useEffect(() => { latest.current = props; }, [props]);

  useEffect(() => {
    if (!element.current) return;
    if (!globeSupported()) { latest.current.onFailure(); return; }
    let renderer: GlobeMap;
    try {
      setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
      setWorkerCount(2);
      setMaxParallelImageRequests(8);
      const start = initial.current;
      renderer = new GlobeMap({
        container: element.current, style, center: start ? [start.longitude,start.latitude] : [20,24],
        zoom: start ? Math.max(0.6, start.zoom - 1) : 1.3, minZoom: 0.6, maxZoom: 18,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5), maxTileCacheSize: 32,
        cancelPendingTileRequestsWhileZooming: true, attributionControl: false,
        canvasContextAttributes: { antialias: false, powerPreference: 'low-power', contextType: 'webgl2' },
      });
    } catch {
      latest.current.onFailure();
      return;
    }
    map.current = renderer;
    renderer.getCanvas().setAttribute('aria-label', 'Interactive 3D Earth map');
    renderer.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    renderer.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    const load = () => setReady(true);
    const fallback = () => latest.current.onFailure();
    const timeout = window.setTimeout(() => {
      if (!renderer.isStyleLoaded() && !renderer.getSource('observations')) fallback();
    }, 12_000);
    renderer.once('load', load);
    renderer.on('webglcontextlost', fallback);
    renderer.on('error', () => setTileError(true));
    renderer.on('moveend', () => {
      const center = renderer.getCenter().wrap();
      latest.current.onMove({ latitude: center.lat, longitude: center.lng, zoom: renderer.getZoom() + 1 });
    });
    renderer.on('click', (event: MapMouseEvent) => {
      if (!renderer.isStyleLoaded() && !renderer.getLayer('earth-points')) return;
      const hit = renderer.queryRenderedFeatures(event.point, { layers: webglSelection })[0];
      if (hit?.properties.cluster_id !== undefined) {
        const source = renderer.getSource<GeoJSONSource>('observations');
        void source?.getClusterExpansionZoom(hit.properties.cluster_id).then(zoom => {
          if (map.current !== renderer) return;
          renderer.easeTo({ center: event.lngLat, zoom, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280 });
        }).catch(() => {});
      } else if (hit?.properties.id) {
        latest.current.onInspect(hit.properties.id);
      } else {
        const point = event.lngLat.wrap();
        latest.current.onPick(Math.max(-90,Math.min(90,point.lat)),point.lng);
      }
    });
    return () => { window.clearTimeout(timeout); map.current = null; renderer.remove(); };
  }, []);

  const firstFocus = useRef(props.focus);
  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer || !props.focus || props.focus === firstFocus.current || props.selectedWildfire) return;
    firstFocus.current = props.focus;
    renderer.easeTo({ center: [props.focus.longitude, Math.max(-85,Math.min(85,props.focus.latitude))],
      zoom: Math.max(4,renderer.getZoom()), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450 });
  }, [ready, props.focus, props.selectedWildfire]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer || !props.selectedWildfire) return;
    const width = renderer.getContainer().clientWidth;
    renderer.fitBounds(wildfireBounds(props.selectedWildfire), {
      padding: { top: 52, bottom: 96, left: width >= 640 ? 330 : 48, right: 52 },
      maxZoom: 15, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
    });
  }, [ready, props.selectedWildfire]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    void renderer.getSource<GeoJSONSource>('observations')?.setData(props.features.points);
    void renderer.getSource<GeoJSONSource>('bounds')?.setData(props.features.geometry);
  }, [ready, props.features]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    const source = renderer.getSource<GeoJSONSource>('wildfires');
    if (!source) return;
    void source.setData({ type: 'FeatureCollection', features: props.wildfires.map(item => ({
      type: 'Feature', id: item.incident.id, geometry: item.geometry, properties: {},
    })) });
  }, [ready, props.wildfires]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    void renderer.getSource<GeoJSONSource>('journey')?.setData(props.route);
    const points = props.route.features[0]?.geometry.coordinates;
    if (points?.length) {
      const start = points[0];
      renderer.easeTo({ center: [start[0],start[1]], zoom: Math.max(5,renderer.getZoom()),
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400 });
    }
  }, [ready, props.route]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    renderer.setPaintProperty('earth-base', 'raster-brightness-max', props.light ? 1 : 0.74);
    renderer.setPaintProperty('earth-background', 'background-color', props.light ? '#c0d6d5' : '#1e2929');
  }, [ready, props.light]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    if (props.terrain) {
      if (!renderer.getSource('terrain')) renderer.addSource('terrain', {
        type: 'raster-dem', tiles: [terrainUrl], encoding: 'terrarium', tileSize: 256, maxzoom: 12, attribution: terrainAttribution,
      });
      renderer.setTerrain({ source: 'terrain', exaggeration: 1 });
    } else if (renderer.getSource('terrain')) {
      renderer.setTerrain(null);
      renderer.removeSource('terrain');
    }
  }, [ready, props.terrain]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer) return;
    if (renderer.getLayer('earth-imagery')) renderer.removeLayer('earth-imagery');
    if (renderer.getSource('imagery')) renderer.removeSource('imagery');
    if (!props.imagery) return;
    const product: Product = props.imagery === 'natural' || props.imagery === 'infrared'
      ? baseProducts[props.imagery] : overlayProducts[props.imagery];
    renderer.addSource('imagery', {
      type: 'raster', tiles: [gibsTileUrl(product, props.day)], tileSize: 256, maxzoom: product.maxNativeZoom,
      attribution: '<a href="https://www.earthdata.nasa.gov/data/tools/gibs">NASA EOSDIS GIBS</a>',
    });
    renderer.addLayer({ id: 'earth-imagery', type: 'raster', source: 'imagery', paint: { 'raster-fade-duration': 0 } }, 'earth-boundaries');
  }, [ready, props.imagery, props.day]);

  useEffect(() => {
    const renderer = map.current;
    if (!ready || !renderer?.getSource<RasterTileSource>('imagery')) return;
    renderer.setPaintProperty('earth-imagery', 'raster-opacity', props.opacity);
  }, [ready, props.imagery, props.day, props.opacity]);

  return <><div className="map-canvas earth-canvas" ref={element} />{tileError && <p className="tile-error" role="status">A globe layer failed to load. Try another layer or switch to the 2D map.</p>}</>;
}

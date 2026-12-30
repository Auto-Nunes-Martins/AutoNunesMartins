import { Map, Marker, type GeoJSONSourceSpecification, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import view from './visitMapView.json';
import { visitMapLayers, streetNames } from './visitMapPalette';

export type Place = 'hermano' | 'montalvao';

// Montalvão is the centre of the previous neighbourhood view, not a confirmed entrance.
const centres: Record<Place, [number, number]> = {
  hermano: [-7.4861331, 39.8223144],
  montalvao: [-7.50744, 39.81141],
};

type MapData = GeoJSONSourceSpecification['data'];

function styleFor(data: MapData): StyleSpecification {
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    sources: { district: { type: 'geojson', data, maxzoom: 17, tolerance: .2 } },
    layers: visitMapLayers(),
  };
}

export function mountMap(container: HTMLElement, place: Place, data: MapData, label: string,
  loaded: () => void, fail: () => void) {
  const center = centres[place];
  const [lng, lat] = center;
  const { zoom } = view;
  const map = new Map({
    container, center, zoom, style: styleFor(data),
    minZoom: 14.2, maxZoom: 18.5,
    maxBounds: [[lng - .0097, lat - .0073], [lng + .0097, lat + .0073]],
    attributionControl: false, // The shared data credit is in CompactFooter.
    scrollZoom: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
    fadeDuration: 0, renderWorldCopies: false,
    locale: { 'Map.Title': label },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  let active = true;
  map.on('error', () => { if (active) fail(); });
  map.once('load', () => { if (active) loaded(); });
  // Shift the camera centre, leaving both the real pin and the zoom pivot on the stand.
  const frame = () => {
    const width = container.clientWidth;
    const x = Math.min(width * view.pinX, width - 54);
    map.setPadding({ left: Math.max(0, 2 * x - width), right: 0, top: 0, bottom: 0 });
  };
  frame();
  map.on('resize', frame);
  streetNames(map, center);
  const pin = document.createElement('span');
  pin.className = 'stand-pin';
  pin.setAttribute('aria-hidden', 'true');
  new Marker({ element: pin, anchor: 'bottom' }).setLngLat(center).addTo(map);
  return {
    reset: () => map.easeTo({ center, zoom, duration: 360 }),
    zoom: (direction: 1 | -1) => map.zoomTo(map.getZoom() + direction, { duration: 240 }),
    destroy() { active = false; map.remove(); },
  };
}

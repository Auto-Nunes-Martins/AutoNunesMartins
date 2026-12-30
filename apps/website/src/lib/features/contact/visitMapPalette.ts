import type { Map, LayerSpecification, LineLayerSpecification } from 'maplibre-gl';
import view from './visitMapView.json';

const ink = view.light;
type Way = keyof typeof view.widths;

function street(kind: Way): LineLayerSpecification {
  const size = view.widths[kind];
  return {
    id: kind, type: 'line', source: 'district',
    filter: ['==', ['get', 'kind'], kind],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ink[kind],
      'line-opacity': kind === 'lane' || kind === 'rail'
        ? ['interpolate', ['linear'], ['zoom'], 15, .12, 17, .95] : 1,
      'line-width': ['interpolate', ['linear'], ['zoom'],
        14, size * .5, view.baseZoom, size, 17, size * 1.48, 18.5, size * 2.4],
      ...(kind === 'rail' ? { 'line-dasharray': [5, 3] } : {}),
    },
  };
}

export function visitMapLayers(): LayerSpecification[] {
  const layers: LayerSpecification[] = [
    { id: 'paper', type: 'background', paint: { 'background-color': ink.paper } },
  ];
  // Match the light SVG in both themes. Only footprints gain contrast on zoom.
  layers.push({
    id: 'building', type: 'fill', source: 'district',
    filter: ['==', ['get', 'kind'], 'building'],
    paint: {
      'fill-color': ink.building,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, .15, 17, .65],
    },
  });
  for (const kind of ['rail', 'lane', 'road', 'main'] as const) layers.push(street(kind));
  return layers;
}

// MapLibre normally lets road names run beyond the viewport. In a 99px strip
// place just the names that fit between the fade, marker and zoom controls.
export function streetNames(map: Map, center: [number, number]) {
  const panel = document.createElement('div');
  panel.setAttribute('aria-hidden', 'true');
  panel.className = 'street-names';
  map.getCanvasContainer().append(panel);
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return;
  measure.font = '12px Arial';
  map.on('movestart', () => panel.replaceChildren());
  map.on('idle', () => {
    if (map.getZoom() < view.baseZoom + .5 || panel.childElementCount) return;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const pin = map.project(center);
    const candidates: {
      name: string; x: number; y: number; w: number; h: number; angle: number; score: number;
    }[] = [];
    for (const { geometry, properties } of map.queryRenderedFeatures({ layers: ['main', 'road'] })) {
      const label = properties.label;
      if (typeof label !== 'string' || geometry.type !== 'LineString') continue;
      const name = width < 260 ? label.replace(/^R\. (?:(?:Dr|Eng|Prof)\. )?/, '') : label;
      const half = measure.measureText(name).width / 2 + 2;
      const points = geometry.coordinates.map((point: [number, number]) => map.project(point));
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const steps = Math.ceil(Math.hypot(dx, dy) / 6);
        if (!steps) continue;
        // Prefer a name along the road. A horizontal name can fit a steep street.
        for (const angle of [Math.atan(dy / dx), 0]) {
          const sin = Math.abs(Math.sin(angle)), cos = Math.cos(angle);
          const w = half * cos + 8 * sin, h = half * sin + 8 * cos;
          const left = width * .18 + w, right = width - 40 - w;
          if (left > right) continue;
          for (let j = 0; j <= steps; j++) {
            const px = a.x + dx * j / steps, y = a.y + dy * j / steps;
            const x = Math.max(left, Math.min(px, right));
            if (Math.abs(x - px) > (angle ? 1 : 8) || y - h < 4 || y + h > height - 4) continue;
            if (Math.abs(x - pin.x) < w + 16 && y - h < pin.y + 5 && y + h > pin.y - 34) continue;
            const score = Math.hypot(x - width / 2, y - height / 2) +
              (angle === 0 ? 65 : 0) + (properties.kind === 'main' ? 0 : 20);
            candidates.push({ name, x, y, w, h, angle, score });
          }
        }
      }
    }
    const shown: typeof candidates = [];
    for (const label of candidates.sort((a, b) => a.score - b.score)) {
      const { name, x, y, w, h, angle } = label;
      if (shown.some(other => other.name === name ||
        (Math.abs(x - other.x) < w + other.w + 20 && Math.abs(y - other.y) < h + other.h + 12))) continue;
      const text = document.createElement('span');
      text.textContent = name;
      text.style.cssText = `left:${x}px;top:${y}px;transform:translate(-50%, -50%) rotate(${angle}rad)`;
      panel.append(text);
      shown.push(label);
      if (shown.length === (width < 340 ? 1 : 2)) break;
    }
  });
}

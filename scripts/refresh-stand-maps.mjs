// Run from the repository root with node scripts/refresh-stand-maps.mjs.
// Only the maintenance command calls Overpass. Browsers read local files.
// OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const directory = new URL('../apps/website/static/maps/', import.meta.url);
const view = JSON.parse(await readFile(new URL('../apps/website/src/lib/features/contact/visitMapView.json', import.meta.url), 'utf8'));
const queries = [
  '[out:json][timeout:40];(way["highway"](39.8138,-7.4975,39.8308,-7.4748);way["highway"](39.8029,-7.5188,39.8199,-7.4961);way["leisure"](39.8138,-7.4975,39.8308,-7.4748);way["leisure"](39.8029,-7.5188,39.8199,-7.4961););out geom;',
  '[out:json][timeout:35];(way["building"](around:550,39.8223144,-7.4861331);way["building"](around:550,39.81141,-7.50744);way["natural"~"water|wood|scrub"](39.801,-7.518,39.832,-7.476);way["landuse"~"forest|grass|meadow"](39.801,-7.518,39.832,-7.476);way["railway"="rail"](39.801,-7.518,39.832,-7.476););out geom;',
];
const locations = [
  ['hermano', -7.4861331, 39.8223144],
  ['montalvao', -7.50744, 39.81141],
];

async function download(query) {
  const request = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query),
    { headers: { 'User-Agent': 'AutoNunesMartins/1.0 (stand maps)' }, signal: AbortSignal.timeout(60000) });
  if (!request.ok) throw new Error('Overpass returned ' + request.status);
  return request.json();
}

function feature({ tags, geometry }, lng, lat) {
  if (!geometry?.length || !tags || !geometry.every(p => p && Number.isFinite(p.lon) && Number.isFinite(p.lat))) return;
  const points = geometry.map(p => [Number(p.lon.toFixed(5)), Number(p.lat.toFixed(5))]);
  if (!points.some(([x, y]) => Math.abs(x - lng) < .0113 && Math.abs(y - lat) < .0084)) return;
  const closed = points.length > 3 && points.at(-1).join() === points[0].join();
  let kind;
  let area = false;
  if (tags.highway && tags.area !== 'yes') {
    if (/^(motorway|trunk|primary|secondary|tertiary)/.test(tags.highway)) kind = 'main';
    else if (/^(residential|unclassified|living_street|pedestrian|road)$/.test(tags.highway)) kind = 'road';
    else if (/^(service|track|cycleway|footway|path|steps)$/.test(tags.highway)) kind = 'lane';
  } else if (tags.railway === 'rail') kind = 'rail';
  else if (closed) {
    area = true;
    if (tags.building) kind = 'building';
    else if (tags.natural === 'water') kind = 'water';
    else if (tags.natural || tags.landuse || /^(park|garden|pitch|playground|nature_reserve)$/.test(tags.leisure)) kind = 'green';
  }
  if (!kind || points.length < 2) return;
  const properties = { kind };
  if (kind === 'road' || kind === 'main') {
    const name = tags.name || tags.ref;
    if (name) properties.label = name.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ')
      .replace(/Doutor /g, 'Dr. ').replace(/Engenheiro /g, 'Eng. ').replace(/Professor /g, 'Prof. ');
  }
  return { type: 'Feature', properties, geometry: area
    ? { type: 'Polygon', coordinates: [points] }
    : { type: 'LineString', coordinates: points } };
}


// Lightweight first paint at the same Mercator centre and zoom as MapLibre.
function preview(features, lng, lat, light) {
  const scale = 512 * 2 ** view.zoom / 360;
  const mercator = y => Math.asinh(Math.tan(y * Math.PI / 180)) * 180 / Math.PI;
  const origin = mercator(lat);
  const round = value => Math.round(value * 10) / 10;
  const paths = { green: [], water: [], building: [], rail: [], lane: [], road: [], main: [] };
  for (const { properties: { kind }, geometry } of features) {
    if (!paths[kind]) continue;
    const polygon = geometry.type === 'Polygon';
    const points = polygon ? geometry.coordinates[0] : geometry.coordinates;
    const coords = points.map(([x, y]) =>
      [round((x - lng) * scale), round((origin - mercator(y)) * scale)]);
    // Keep segments crossing the preview even when both ends are outside it.
    const limit = 376;
    if (coords.every(([x]) => x < -limit) || coords.every(([x]) => x > limit) ||
        coords.every(([, y]) => y < -136) || coords.every(([, y]) => y > 136)) continue;
    paths[kind].push('M' + coords.join(' ') + (polygon ? 'Z' : ''));
  }
  // Evaluate the same zoom stops as visitMapPalette.ts for the initial frame.
  const ink = light ? view.light : view.dark;
  const mix = (start, end) => Math.min(1, Math.max(0, (view.zoom - start) / (end - start)));
  const width = 1 + .48 * mix(view.baseZoom, 17);
  const area = kind => {
    if (light && kind !== 'building') return '';
    const opacity = light ? .15 + .5 * mix(14.5, 17) : 1;
    const color = light ? ink.building : '#' + [1, 3, 5].map(i => {
      const first = parseInt(ink[kind].slice(i, i + 2), 16);
      const last = parseInt(view.close[kind].slice(i, i + 2), 16);
      return Math.round(first + (last - first) * mix(view.baseZoom, 18)).toString(16).padStart(2, '0');
    }).join('');
    return `<path fill="${color}" fill-opacity="${opacity}" d="${paths[kind].join('')}"/>`;
  };
  const stroke = kind => {
    const opacity = light && (kind === 'rail' || kind === 'lane') ? .12 + .83 * mix(15, 17) : 1;
    const size = width * view.widths[kind];
    const dash = kind === 'rail' ? ` stroke-dasharray="${5 * size} ${3 * size}"` : '';
    return `<path stroke="${ink[kind]}" stroke-width="${size.toFixed(2)}" stroke-opacity="${opacity}"${dash} d="${paths[kind].join('')}"/>`;
  };
  const layers = [
    area('green'), area('water'), area('building'),
    stroke('rail'), stroke('lane'), stroke('road'), stroke('main'),
  ];
  return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240" viewBox="-360 -120 720 240" fill="none" stroke-linecap="round" stroke-linejoin="round">\n' +
    '<desc>© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright</desc>\n' +
    layers.join('\n') + '\n</svg>\n';
}

async function refresh() {
  const ways = new Map();
  for (const [index, query] of queries.entries()) {
    const input = process.argv[2 + index];
    const result = input ? JSON.parse(await readFile(input, 'utf8')) : await download(query);
    if (result.remark || !result.elements.length) throw new Error('Incomplete Overpass response');
    for (const way of result.elements) ways.set(way.id, way);
  }
  const files = locations.map(([name, lng, lat]) => {
    const features = [...ways.values()].map(way => feature(way, lng, lat)).filter(Boolean);
    if (features.filter(f => f.properties.kind === 'road').length < 25) throw new Error('Missing streets');
    const data = { type: 'FeatureCollection', attribution: '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright', features };
    return [name, JSON.stringify(data) + '\n'];
  });
  await mkdir(directory, { recursive: true });
  for (const [name, text] of files) {
    await writeFile(new URL(name + '.geojson', directory), text);
    console.log(name, Buffer.byteLength(text), 'bytes');
  }
}

// --previews redraws both themes offline using only the local data.
if (!['--previews', '--home-previews'].includes(process.argv[2])) await refresh();
for (const [name, lng, lat] of locations) {
  const { features } = JSON.parse(await readFile(new URL(name + '.geojson', directory), 'utf8'));
  for (const light of [false, true]) {
    const svg = preview(features, lng, lat, light);
    const file = name + (light ? '.svg' : '-home.svg');
    await writeFile(new URL(file, directory), svg);
    console.log(file, Buffer.byteLength(svg), 'bytes');
  }
}
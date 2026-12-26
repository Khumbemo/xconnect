import { type Colors, sos } from '@/lib/theme';

export type Pin = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  look: 'friend' | 'me' | 'pickup' | 'sos' | 'plan';
};

// West, south, east and north edges of Nagaland, with a little room around them.
const nagaland = [93.2, 25.1, 95.4, 27.15];

// Maps are MapLibre with OpenFreeMap tiles: no API key and no billing account.
export const mapHtml = (color: Colors) => `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css"
  integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" crossorigin="anonymous">
<script src="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js"
  integrity="sha384-X6kbdejl82fAIaiA17OIV7LfhWyT6rQvwuUjE6h1+vcrMM+DMjVkzy6lgHDrNksF" crossorigin="anonymous"></script>
<style>
  html, body, #map { margin: 0; height: 100%; background: ${color.dark ? color.surface : color.ground}; }
  /* The dark map is so dark that its roads hardly show. It also takes on the colour of the theme. */
  .maplibregl-canvas { ${color.dark ? 'filter: brightness(2.2); mix-blend-mode: screen;' : ''} }
  .pin { display: flex; flex-direction: column; align-items: center; font: 800 13px system-ui, sans-serif; }
  .dot { box-sizing: border-box; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center;
    background: ${color.brand}; color: ${color.onBrand}; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); font-size: 15px; }
  .tag { margin-top: 2px; padding: 1px 6px; border-radius: 4px; background: ${color.surface}; color: ${color.ink}; white-space: nowrap; }
  .pickup .dot { background: #FFB81C; color: #16191B; }
  .sos .dot { background: ${sos}; color: #fff; }
  .plan .dot { border-radius: 11px; background: #FFB81C; color: #16191B; }
  .plan .tag { max-width: 110px; overflow: hidden; text-overflow: ellipsis; }
  .me .dot { width: 20px; height: 20px; background: #1677FF; font-size: 0; }
  .maplibregl-ctrl.maplibregl-ctrl-attrib { background: ${color.surface}; color: ${color.muted}; font-size: 10px; }
  .maplibregl-ctrl-attrib a { color: inherit !important; }
  ${color.dark ? '.maplibregl-ctrl-attrib-button { filter: invert(1); }' : ''}
  .puck { width: 46px; height: 46px; filter: drop-shadow(0 2px 4px rgba(0,0,0,.4)); }
</style></head>
<body><div id="map"></div><script>
  const home = new maplibregl.LngLatBounds(${JSON.stringify(nagaland)});
  const map = new maplibregl.Map({
    container: 'map', style: 'https://tiles.openfreemap.org/styles/${color.dark ? 'dark' : 'liberty'}', bounds: home, maxBounds: home,
    attributionControl: false
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  // Tells the app where the middle of the map is, for picking a place.
  map.on('moveend', () => {
    if (puck) return;
    const { lat, lng } = map.getCenter();
    const at = JSON.stringify({ lat, lng });
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(at);
    else if (window.onCentre) window.onCentre(at);
  });
  const markers = {};
  let route = null, puck = null, styled = false, free = false, frame = 0;
  let framed = '';
  function setPins(pins) {
    const ids = new Set(pins.map(p => p.id));
    for (const id in markers) if (!ids.has(id)) { markers[id].remove(); delete markers[id]; }
    for (const p of pins) {
      let m = markers[p.id];
      if (!m) {
        const el = document.createElement('div');
        el.append(document.createElement('div'), document.createElement('div'));
        m = markers[p.id] = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
      }
      const el = m.getElement();
      el.classList.remove('friend', 'me', 'pickup', 'sos', 'plan');
      el.classList.add('pin', p.look);
      el.children[0].className = 'dot'; el.children[0].textContent = p.look === 'plan' ? '★' : p.name.charAt(0).toUpperCase();
      el.children[1].className = 'tag'; el.children[1].textContent = p.name;
      m.setLngLat([p.lng, p.lat]);
    }
    // The map stays inside Nagaland, unless somebody on it is outside: they must still be findable.
    const away = pins.some(p => !home.contains([p.lng, p.lat]));
    map.setMaxBounds(away ? null : home);
    // Frame everyone when the set of people changes, not on every movement,
    // so the map never jumps while somebody is looking around.
    // A plan can be far off, so it only counts when there is nobody on the map.
    const people = pins.filter(p => p.look !== 'plan');
    const shown = people.length ? people : pins;
    const key = shown.map(p => p.id).sort().join();
    if (key && key !== framed && !route) {
      framed = key;
      const box = new maplibregl.LngLatBounds();
      shown.forEach(p => box.extend([p.lng, p.lat]));
      map.fitBounds(box, { padding: { top: 70, left: 70, right: 70, bottom: 90 }, maxZoom: 15, duration: 0 });
    }
  }
  // The canvas is brightened on the dark map, so the colours of the route start out darker there.
  const blue = '${color.dark ? '#0A3674' : '#1677FF'}', edge = '${color.dark ? '#041A3C' : '#0B4FB3'}';
  const shape = line => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } });
  function drawRoute(line) {
    if (!styled || !line) return;
    if (map.getSource('route')) return map.getSource('route').setData(shape(line));
    map.addSource('route', { type: 'geojson', data: shape(line) });
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    // Above every road, beneath the names that come after them.
    const layers = map.getStyle().layers;
    const names = layers.slice(layers.map(l => l.type).lastIndexOf('line')).find(l => l.layout?.['text-field'])?.id;
    map.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout, paint: { 'line-color': edge, 'line-width': 11 } }, names);
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': blue, 'line-width': 7 } }, names);
  }
  map.on('load', () => { styled = true; drawRoute(route); });
  function setRoute(line) {
    route = line;
    if (line.some(p => !home.contains(p))) map.setMaxBounds(null);
    drawRoute(line);
    if (!puck) wholeRoute();
  }
  function wholeRoute() {
    const box = new maplibregl.LngLatBounds();
    route.forEach(p => box.extend(p));
    map.fitBounds(box, { padding: { top: 90, left: 50, right: 50, bottom: 70 }, maxZoom: 16, duration: 0 });
  }
  // Moves the arrow, and the map with it, smoothly from one position to the next.
  function drive(to) {
    if (!puck) {
      const el = document.createElement('div');
      el.className = 'puck';
      el.innerHTML = '<svg viewBox="-23 -23 46 46"><circle r="20" fill="#fff"/><path d="M0-14L11 12L0 6L-11 12Z" fill="#1677FF"/></svg>';
      puck = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat([to.lng, to.lat]).setRotation(to.bearing).addTo(map);
    }
    if (to.follow) free = false;
    drawRoute([[to.lng, to.lat], ...route.slice(to.index + 1)]);
    const from = puck.getLngLat(), turned = puck.getRotation(), swing = ((to.bearing - turned + 540) % 360) - 180;
    const view = { zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), at: map.getCenter() };
    const lean = ((to.bearing - view.bearing + 540) % 360) - 180, zoom = to.follow ? 17 : view.zoom;
    // The arrow sits below the middle, so there is more road to see ahead.
    const padding = { top: map.getContainer().clientHeight * 0.4, bottom: 0, left: 0, right: 0 };
    const began = performance.now();
    cancelAnimationFrame(frame);
    (function step(now) {
      const k = Math.min(1, Math.max(0, now - began) / 1000), mix = (a, b) => a + (b - a) * k;
      const at = [mix(from.lng, to.lng), mix(from.lat, to.lat)];
      puck.setLngLat(at).setRotation(turned + swing * k);
      if (!free) map.jumpTo({ center: [mix(view.at.lng, at[0]), mix(view.at.lat, at[1])], bearing: view.bearing + lean * k, pitch: mix(view.pitch, 50), zoom: mix(view.zoom, zoom), padding });
      if (k < 1) frame = requestAnimationFrame(step);
    })(began);
  }
  // A finger on the map stops it from following.
  map.on('dragstart', () => {
    if (!puck || free) return;
    free = true;
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('{"free":true}');
    else if (window.onFree) window.onFree();
  });
  function focusPin(id) { if (markers[id]) map.flyTo({ center: markers[id].getLngLat(), zoom: 15.5 }); }
</script></body></html>`;

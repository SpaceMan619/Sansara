/* Dream a world: the world plan.

   Claude never writes geometry. It writes a small, closed plan in Sansara's
   vocabulary (terrain shape, palette, light, fog, props, particles) and the
   procedural builder in app/rooms/dream.js turns that plan into a place.
   The playbook's rule applies: a world is a specification before it is a mesh.

   This module is shared by the browser and the server, so it has no
   dependencies. Everything that reaches the renderer passes through
   sanitizeSpec(), whether it came from the model, a shared link or a sample. */

export const TERRAIN_SHAPES = Object.freeze([
  'dunes', 'rolling_hills', 'jagged_peaks', 'flat_plain', 'crater_lake', 'terraces',
]);
export const PROP_KINDS = Object.freeze([
  'pine_trees', 'round_trees', 'autumn_trees', 'palm_trees', 'dead_stumps',
  'rocks', 'tall_stones', 'cacti', 'bushes', 'grass', 'flowers', 'mushrooms',
  'ruins', 'tents', 'campfires', 'logs',
]);
export const PARTICLES = Object.freeze(['none', 'snow', 'dust', 'fireflies', 'petals']);

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi, fallback) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const color = (v, fallback) => (typeof v === 'string' && HEX.test(v.trim())) ? v.trim().toLowerCase() : fallback;
const text = (v, max, fallback) => {
  if (typeof v !== 'string') return fallback;
  // Plain text only: the plan is shown in the page, never parsed as markup.
  const t = v.replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : fallback;
};
const pick = (v, list, fallback) => list.includes(v) ? v : fallback;

/* Relative luminance, used to stop a plan from producing a world too dark to
   walk in. "A moonless night" still gets a readable deep blue. */
function luminance(hex){
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => {
    c /= 255; return c <= 0.03928 ? c/12.92 : ((c + 0.055)/1.055) ** 2.4;
  });
  return 0.2126*ch[0] + 0.7152*ch[1] + 0.0722*ch[2];
}
function liftDark(hex, min){
  if (luminance(hex) >= min) return hex;
  const n = parseInt(hex.slice(1), 16);
  let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let i = 0; i < 40 && luminance('#' + [r,g,b].map(c=>c.toString(16).padStart(2,'0')).join('')) < min; i++){
    r = Math.min(255, r + 6); g = Math.min(255, g + 6); b = Math.min(255, b + 8);
  }
  return '#' + [r,g,b].map(c=>c.toString(16).padStart(2,'0')).join('');
}

export const DEFAULT_SPEC = Object.freeze({
  title: 'a quiet field',
  blurb: 'Grass, a low sun, and nowhere you need to be.',
  terrain: { shape: 'rolling_hills', height: 0.4, roughness: 0.35 },
  palette: {
    sky_top: '#5b8cc4', sky_horizon: '#cfe0ee', horizon_glow: '#f4dcb0',
    ground_low: '#7d8f55', ground_high: '#b7b37a', ground_steep: '#6f6450',
    fog: '#d6e1e8', water: '#4f7f96',
  },
  light: { sun_elevation: 28, sun_azimuth: 220, sun_color: '#ffe2b0', sun_intensity: 2.2, ambient: 0.45, exposure: 0.6 },
  fog_density: 0.35,
  props: [{ kind: 'grass', density: 0.6 }, { kind: 'round_trees', density: 0.25 }, { kind: 'rocks', density: 0.2 }],
  particles: 'none',
});

export function sanitizeSpec(raw){
  const d = DEFAULT_SPEC;
  const s = raw && typeof raw === 'object' ? raw : {};
  const t = s.terrain || {}, p = s.palette || {}, l = s.light || {};
  const props = [];
  const seen = new Set();
  for (const item of Array.isArray(s.props) ? s.props : []){
    if (!item || !PROP_KINDS.includes(item.kind) || seen.has(item.kind)) continue;
    seen.add(item.kind);
    props.push({ kind: item.kind, density: clamp(item.density, 0, 1, 0.4) });
    if (props.length === 6) break;
  }
  const palette = {
    sky_top: color(p.sky_top, d.palette.sky_top),
    sky_horizon: color(p.sky_horizon, d.palette.sky_horizon),
    horizon_glow: color(p.horizon_glow, d.palette.horizon_glow),
    ground_low: color(p.ground_low, d.palette.ground_low),
    ground_high: color(p.ground_high, d.palette.ground_high),
    ground_steep: color(p.ground_steep, d.palette.ground_steep),
    fog: color(p.fog, d.palette.fog),
    water: color(p.water, d.palette.water),
  };
  // Keep every world walkable: the ground and fog must stay readable.
  for (const k of ['ground_low', 'ground_high', 'fog', 'sky_horizon']) palette[k] = liftDark(palette[k], 0.035);
  return {
    title: text(s.title, 40, d.title).toLowerCase(),
    blurb: text(s.blurb, 140, d.blurb),
    terrain: {
      shape: pick(t.shape, TERRAIN_SHAPES, d.terrain.shape),
      height: clamp(t.height, 0, 1, d.terrain.height),
      roughness: clamp(t.roughness, 0, 1, d.terrain.roughness),
    },
    palette,
    light: {
      sun_elevation: clamp(l.sun_elevation, 3, 80, d.light.sun_elevation),
      sun_azimuth: ((clamp(l.sun_azimuth, -720, 720, d.light.sun_azimuth) % 360) + 360) % 360,
      sun_color: color(l.sun_color, d.light.sun_color),
      sun_intensity: clamp(l.sun_intensity, 0.3, 3, d.light.sun_intensity),
      ambient: clamp(l.ambient, 0.15, 1.5, d.light.ambient),
      exposure: clamp(l.exposure, 0.3, 1.4, d.light.exposure),
    },
    fog_density: clamp(s.fog_density, 0, 1, d.fog_density),
    props: props.length ? props : d.props.map(x => ({ ...x })),
    particles: pick(s.particles, PARTICLES, 'none'),
  };
}

/* The JSON schema Claude's structured output must satisfy. Ranges live in
   the descriptions because sanitizeSpec() enforces them either way. */
export const SPEC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'blurb', 'terrain', 'palette', 'light', 'fog_density', 'props', 'particles'],
  properties: {
    title: { type: 'string', description: 'Two to four lowercase words naming the place, like "the hill" or "dark snow".' },
    blurb: { type: 'string', description: 'One quiet sentence, under 110 characters, in the voice of the existing worlds.' },
    terrain: {
      type: 'object', additionalProperties: false, required: ['shape', 'height', 'roughness'],
      properties: {
        shape: { type: 'string', enum: [...TERRAIN_SHAPES] },
        height: { type: 'number', description: '0 is nearly flat, 1 is dramatic relief.' },
        roughness: { type: 'number', description: '0 is smooth and soft, 1 is broken and rocky.' },
      },
    },
    palette: {
      type: 'object', additionalProperties: false,
      required: ['sky_top', 'sky_horizon', 'horizon_glow', 'ground_low', 'ground_high', 'ground_steep', 'fog', 'water'],
      properties: Object.fromEntries(['sky_top', 'sky_horizon', 'horizon_glow', 'ground_low', 'ground_high', 'ground_steep', 'fog', 'water']
        .map(k => [k, { type: 'string', description: 'Hex colour like #a1b2c3.' }])),
    },
    light: {
      type: 'object', additionalProperties: false,
      required: ['sun_elevation', 'sun_azimuth', 'sun_color', 'sun_intensity', 'ambient', 'exposure'],
      properties: {
        sun_elevation: { type: 'number', description: 'Degrees above the horizon, 3 to 80. Low suns read as dawn or dusk.' },
        sun_azimuth: { type: 'number', description: 'Compass degrees, 0 to 360.' },
        sun_color: { type: 'string', description: 'Hex colour of the sunlight.' },
        sun_intensity: { type: 'number', description: '0.3 (dim, overcast or night) to 3 (hard desert noon).' },
        ambient: { type: 'number', description: 'Fill light, 0.15 to 1.5.' },
        exposure: { type: 'number', description: 'Camera exposure, 0.3 to 1.4. Around 0.6 is neutral.' },
      },
    },
    fog_density: { type: 'number', description: '0 is crystal clear, 1 is thick fog.' },
    props: {
      type: 'array', description: 'Up to six kinds of scenery, each with a density from 0 to 1.',
      items: {
        type: 'object', additionalProperties: false, required: ['kind', 'density'],
        properties: { kind: { type: 'string', enum: [...PROP_KINDS] }, density: { type: 'number' } },
      },
    },
    particles: { type: 'string', enum: [...PARTICLES] },
  },
};

/* Shareable links carry the plan itself, so a dreamed world can be revisited
   or sent to someone without calling the model again. */
export function encodeSpec(spec){
  const bytes = new TextEncoder().encode(JSON.stringify(sanitizeSpec(spec)));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeSpec(token){
  try {
    const b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return sanitizeSpec(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return null; }
}

/* Hand-written plans, offered when the dream service isn't connected on the
   current host. They are labelled as samples in the interface. */
export const SAMPLE_PLANS = Object.freeze([
  { prompt: 'a pink dusk over frozen hills', spec: {
    title: 'pink frost', blurb: 'The snow keeps the last of the light a little longer than the sky does.',
    terrain: { shape: 'rolling_hills', height: 0.55, roughness: 0.2 },
    palette: { sky_top: '#5d6aa8', sky_horizon: '#e8b9c8', horizon_glow: '#ffd2b8', ground_low: '#dfe6f0',
      ground_high: '#f6eef2', ground_steep: '#a9b3c6', fog: '#e9cfd9', water: '#6f86a8' },
    light: { sun_elevation: 6, sun_azimuth: 250, sun_color: '#ffb7a0', sun_intensity: 1.6, ambient: 0.55, exposure: 0.55 },
    fog_density: 0.45, particles: 'snow',
    props: [{ kind: 'pine_trees', density: 0.35 }, { kind: 'tall_stones', density: 0.15 }, { kind: 'dead_stumps', density: 0.1 }] } },
  { prompt: 'a warm desert at midnight, full of fireflies', spec: {
    title: 'night sand', blurb: 'The dunes give back the day slowly, and the fireflies keep count.',
    terrain: { shape: 'dunes', height: 0.6, roughness: 0.25 },
    palette: { sky_top: '#0f1a3a', sky_horizon: '#3a4a7a', horizon_glow: '#6c5a8c', ground_low: '#6a5a66',
      ground_high: '#9d8a8f', ground_steep: '#4b3f4f', fog: '#2f3a5c', water: '#2a3d5c' },
    light: { sun_elevation: 35, sun_azimuth: 140, sun_color: '#b9c8ff', sun_intensity: 0.8, ambient: 0.5, exposure: 0.75 },
    fog_density: 0.3, particles: 'fireflies',
    props: [{ kind: 'cacti', density: 0.3 }, { kind: 'rocks', density: 0.3 }, { kind: 'campfires', density: 0.1 }, { kind: 'tents', density: 0.08 }] } },
  { prompt: 'an autumn crater lake with old ruins', spec: {
    title: 'the still crater', blurb: 'Somebody built columns by this water once, and the leaves never stopped falling.',
    terrain: { shape: 'crater_lake', height: 0.7, roughness: 0.4 },
    palette: { sky_top: '#6f8fb5', sky_horizon: '#e6d6bd', horizon_glow: '#f2c48d', ground_low: '#8a7a45',
      ground_high: '#c08a4a', ground_steep: '#6e5e4e', fog: '#e2d2bc', water: '#3d6d78' },
    light: { sun_elevation: 22, sun_azimuth: 200, sun_color: '#ffd29a', sun_intensity: 2.1, ambient: 0.45, exposure: 0.6 },
    fog_density: 0.35, particles: 'petals',
    props: [{ kind: 'autumn_trees', density: 0.45 }, { kind: 'ruins', density: 0.2 }, { kind: 'rocks', density: 0.25 }, { kind: 'grass', density: 0.4 }] } },
]);

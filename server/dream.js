/* Dream a world: the server half.

   The browser sends one sentence. This module asks Claude for a world plan
   that matches SPEC_SCHEMA through structured output, checks it with
   sanitizeSpec(), and returns it. The API key is read from the environment
   and never reaches the browser. */

import { SPEC_SCHEMA, sanitizeSpec, TERRAIN_SHAPES, PROP_KINDS, PARTICLES } from '../app/dream/spec.js';

export const MODEL = process.env.SANSARA_DREAM_MODEL || 'claude-opus-5-5';
export const MAX_PROMPT = 280;

export const SYSTEM_PROMPT = `You are the world planner for Sansara, a browser collection of small, walkable 3D places.
Sansara's style is quiet and dreamlike: soft light, restrained contrast, atmosphere over spectacle.
The existing worlds are named "dune", "dark snow", "level 0", "the pool" and "the hill", with blurbs such as
"A desert built from noise, with a village in the hollow." and "Grass to the horizon, and a path going nowhere."

A visitor describes a place in a sentence. Turn it into a world plan that a procedural builder can render.
You cannot add models, buildings, creatures or text to the world; only the parameters in the schema exist.
Terrain shapes: ${TERRAIN_SHAPES.join(', ')}. Scenery kinds: ${PROP_KINDS.join(', ')}. Particles: ${PARTICLES.join(', ')}.

Guidance:
- Choose the terrain shape and scenery that best evoke the description; leave scenery out when the place should feel empty.
- Colours carry the mood. Pick a coherent palette; the sky, fog and horizon glow should agree with the sun's colour and height.
- Keep the world walkable and readable: even a night scene needs a visible ground and horizon.
- Use crater_lake only when water matters; it is the only shape with water.
- The title is two to four lowercase words. The blurb is one sentence in Sansara's voice, never a list.
- If the request is unclear, impossible or inappropriate, plan the nearest calm, harmless interpretation instead.`;

/* A small in-memory limiter. On a serverless host each instance keeps its
   own window, so this slows abuse rather than guaranteeing a cap; the spend
   limit on the Anthropic account is the real ceiling. */
const hits = new Map();
export function rateLimited(key, now = Date.now(), limit = Number(process.env.SANSARA_DREAM_RATE || 8), windowMs = 10*60*1000){
  const list = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= limit){ hits.set(key, list); return true; }
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

export async function planWorld(client, prompt){
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 6000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SPEC_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: `Plan this place: ${prompt}` }],
  });
  if (response.stop_reason === 'refusal') {
    const err = new Error('That description could not be turned into a world. Try describing a landscape.');
    err.status = 422; err.expose = true; throw err;
  }
  if (response.stop_reason === 'max_tokens') {
    const err = new Error('The plan was cut short. Please try again.');
    err.status = 502; err.expose = true; throw err;
  }
  const textBlock = response.content.find(b => b.type === 'text');
  if (!textBlock) { const err = new Error('No plan came back. Please try again.'); err.status = 502; err.expose = true; throw err; }
  let raw;
  try { raw = JSON.parse(textBlock.text); }
  catch { const err = new Error('The plan was not readable. Please try again.'); err.status = 502; err.expose = true; throw err; }
  return sanitizeSpec(raw);
}

let cachedClient = null;
async function defaultClient(){
  if (cachedClient) return cachedClient;
  if (!process.env.ANTHROPIC_API_KEY) {
    const err = new Error('The dream service is not configured: ANTHROPIC_API_KEY is not set on the server.');
    err.status = 503; err.expose = true; throw err;
  }
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  cachedClient = new Anthropic();
  return cachedClient;
}

function allowedOrigin(origin){
  if (!origin) return null;
  const list = (process.env.SANSARA_ALLOWED_ORIGINS || 'https://spaceman619.github.io')
    .split(',').map(s => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

/* Framework-neutral handler: Vercel's function and the local dev server both
   call it with plain values and send back what it returns. */
export async function handleDream({ method, body, ip = 'local', origin = '', client = null }){
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  const allowed = allowedOrigin(origin);
  if (allowed) Object.assign(headers, {
    'access-control-allow-origin': allowed, 'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type', vary: 'origin',
  });
  if (method === 'OPTIONS') return { status: 204, headers, json: null };
  if (method !== 'POST') return { status: 405, headers, json: { error: 'Use POST.' } };

  let data = body;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
  const prompt = typeof data?.prompt === 'string' ? data.prompt.replace(/\s+/g, ' ').trim() : '';
  if (!prompt) return { status: 400, headers, json: { error: 'Describe a place first.' } };
  if (prompt.length > MAX_PROMPT) return { status: 400, headers, json: { error: `Keep it under ${MAX_PROMPT} characters.` } };
  if (rateLimited(ip)) return { status: 429, headers, json: { error: 'Too many dreams in a row. Try again in a few minutes.' } };

  try {
    const spec = await planWorld(client || await defaultClient(), prompt);
    return { status: 200, headers, json: { spec, model: MODEL } };
  } catch (err) {
    // Only messages written here are shown to visitors; upstream errors stay in the log.
    if (err.expose) return { status: err.status, headers, json: { error: err.message } };
    console.error('[dream]', err);
    return { status: 502, headers, json: { error: 'The dream service is unavailable right now.' } };
  }
}

/* The plan the dream room will build next. Kept in sessionStorage so a
   reload stays in the same dreamed world, and readable from a share link. */
import { sanitizeSpec, decodeSpec, encodeSpec, SAMPLE_PLANS } from './spec.js';

const KEY = 'sansara.dream.v1';
let current = null;

export function setDreamSpec(spec, prompt = ''){
  current = { spec: sanitizeSpec(spec), prompt: String(prompt).slice(0, 280) };
  try { sessionStorage.setItem(KEY, JSON.stringify(current)); } catch {}
  return current.spec;
}
export function dreamEntry(){
  if (current) return current;
  const fromLink = typeof location !== 'undefined' && new URLSearchParams(location.hash.slice(1)).get('w');
  if (fromLink){ const spec = decodeSpec(fromLink); if (spec) return (current = { spec, prompt: '', shared: true }); }
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (saved?.spec) return (current = { spec: sanitizeSpec(saved.spec), prompt: saved.prompt || '' });
  } catch {}
  return (current = { spec: sanitizeSpec(SAMPLE_PLANS[0].spec), prompt: SAMPLE_PLANS[0].prompt, sample: true });
}
export const currentDreamSpec = () => dreamEntry().spec;
export function shareUrl(){
  const url = new URL(location.href);
  url.search = '?room=dream';
  url.hash = 'w=' + encodeSpec(currentDreamSpec());
  return url.href;
}

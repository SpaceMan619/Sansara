/* "Dream a world": the prompt dialog and the caption shown inside a dreamed
   world. The page talks to the dream service at the address in the
   `sansara-dream-api` meta tag, or at api/dream beside the page. When no
   service answers (for example on a static mirror), the dialog says so and
   offers the hand-written sample plans instead. */
import { SAMPLE_PLANS } from './spec.js';
import { setDreamSpec, dreamEntry, shareUrl } from './state.js';

const SUGGESTIONS = [
  'a frozen lake at dusk with pine trees',
  'a red desert at noon, all cacti and heat haze',
  'stone terraces at golden hour, ruins and wildflowers',
  'a quiet campsite in the hills under a violet sky',
];

const css = `
#dream{ position:fixed; inset:0; z-index:60; display:none; place-items:center;
  background:rgba(16,18,28,.42); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px);
  font:15px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; color:#24283a; }
#dream.on{ display:grid; }
#dream .panel{ width:min(560px, calc(100vw - 32px)); padding:26px 26px 22px; border-radius:22px;
  background:rgba(250,249,252,.94); box-shadow:0 30px 80px rgba(10,12,30,.35); }
#dream h2{ margin:0 0 4px; font-size:22px; font-weight:600; letter-spacing:-.01em; }
#dream p.sub{ margin:0 0 16px; color:rgba(36,40,58,.66); }
#dream textarea{ width:100%; box-sizing:border-box; min-height:84px; resize:vertical; padding:12px 14px;
  border:1px solid rgba(60,70,110,.22); border-radius:14px; font:inherit; color:inherit; background:#fff; }
#dream textarea:focus{ outline:2px solid #8a84d6; outline-offset:1px; }
#dream .chips{ display:flex; flex-wrap:wrap; gap:6px; margin:10px 0 16px; }
#dream button{ font:inherit; cursor:pointer; border-radius:999px; border:1px solid rgba(60,70,110,.2);
  background:#fff; color:inherit; padding:6px 12px; }
#dream .chips button{ font-size:13px; color:rgba(36,40,58,.8); }
#dream .row{ display:flex; gap:8px; justify-content:flex-end; align-items:center; }
#dream .row .count{ margin-right:auto; font-size:12px; color:rgba(36,40,58,.5); }
#dream button.go{ background:#6f68c9; border-color:#6f68c9; color:#fff; font-weight:600; padding:8px 18px; }
#dream button:disabled{ opacity:.55; cursor:wait; }
#dream .status{ min-height:20px; margin-top:12px; font-size:13px; color:rgba(36,40,58,.75); }
#dream .status.err{ color:#9b3b3b; }
#dream .samples{ display:none; margin-top:10px; gap:6px; flex-wrap:wrap; }
#dream .samples.on{ display:flex; }
#dreamCap{ position:fixed; left:18px; bottom:18px; z-index:30; display:none; max-width:min(420px, calc(100vw - 36px));
  padding:12px 14px; border-radius:16px; background:rgba(250,249,252,.82); color:#24283a;
  backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); box-shadow:0 10px 30px rgba(10,12,30,.18);
  font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; }
#dreamCap.on{ display:block; }
#dreamCap b{ display:block; font-size:16px; font-weight:600; }
#dreamCap .by{ font-size:11px; letter-spacing:.04em; text-transform:uppercase; color:rgba(36,40,58,.55); }
#dreamCap .acts{ display:flex; gap:6px; margin-top:8px; }
#dreamCap button{ font:inherit; font-size:12px; cursor:pointer; border-radius:999px; padding:4px 10px;
  border:1px solid rgba(60,70,110,.2); background:#fff; color:inherit; }
`;

let dialog, caption, input, goBtn, statusEl, samplesEl, onWorld = null, onCancel = null;

function endpoint(){
  const meta = document.querySelector('meta[name="sansara-dream-api"]')?.content?.trim();
  return new URL(meta || 'api/dream', location.href).href;
}
function el(tag, attrs = {}, text = ''){
  const n = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text) n.textContent = text;
  return n;
}
function install(){
  if (dialog) return;
  document.head.appendChild(el('style', {}, css));
  dialog = el('div', { id:'dream', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'dreamTitle' });
  const panel = el('div', { class:'panel' });
  panel.append(el('h2', { id:'dreamTitle' }, 'Dream a world'),
               el('p', { class:'sub' }, 'Describe a place in a sentence. Claude plans it, and Sansara builds it for you to walk through.'));
  input = el('textarea', { maxlength:'280', placeholder:'a frozen lake at dusk with pine trees', 'aria-label':'Describe a place' });
  const chips = el('div', { class:'chips' });
  for (const s of SUGGESTIONS){
    const b = el('button', { type:'button' }, s);
    b.onclick = () => { input.value = s; input.focus(); count(); };
    chips.appendChild(b);
  }
  const row = el('div', { class:'row' });
  const counter = el('span', { class:'count' }, '0 / 280');
  const cancel = el('button', { type:'button' }, 'Cancel');
  goBtn = el('button', { type:'button', class:'go' }, 'Dream it');
  row.append(counter, cancel, goBtn);
  statusEl = el('div', { class:'status', role:'status', 'aria-live':'polite' });
  samplesEl = el('div', { class:'samples' });
  for (const plan of SAMPLE_PLANS){
    const b = el('button', { type:'button' }, `Walk “${plan.spec.title}”`);
    b.onclick = () => finish(plan.spec, plan.prompt, { sample:true });
    samplesEl.appendChild(b);
  }
  panel.append(input, chips, row, statusEl, samplesEl);
  dialog.appendChild(panel);
  document.body.appendChild(dialog);

  function count(){ counter.textContent = `${input.value.length} / 280`; }
  input.addEventListener('input', count);
  cancel.onclick = () => close(true);
  goBtn.onclick = dream;
  // Keys typed here belong to the dialog, not to walking or the world selector.
  for (const type of ['keydown','keyup','keypress']){
    dialog.addEventListener(type, e => {
      e.stopPropagation();
      if (type !== 'keydown') return;
      if (e.key === 'Escape'){ e.preventDefault(); close(true); }
      if (e.key === 'Enter' && !e.shiftKey && document.activeElement === input){ e.preventDefault(); dream(); }
    });
  }
  dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(true); });

  caption = el('div', { id:'dreamCap', 'aria-live':'polite' });
  document.body.appendChild(caption);
}

function setBusy(busy){
  goBtn.disabled = busy; input.disabled = busy;
  goBtn.textContent = busy ? 'Dreaming…' : 'Dream it';
}
function say(text, isError = false){
  statusEl.textContent = text;
  statusEl.classList.toggle('err', isError);
}

async function dream(){
  const prompt = input.value.trim();
  if (!prompt){ say('Describe a place first.', true); input.focus(); return; }
  setBusy(true); samplesEl.classList.remove('on');
  say('Claude is planning the place. This can take a little while.');
  let res, body = null;
  try {
    res = await fetch(endpoint(), { method:'POST', headers:{ 'content-type':'application/json' },
                                    body: JSON.stringify({ prompt }) });
    body = await res.json().catch(() => null);
  } catch {
    res = null;
  }
  setBusy(false);
  if (res?.ok && body?.spec) return finish(body.spec, prompt, { model: body.model });
  const offline = !res || res.status === 404 || res.status === 405 || res.status === 503 || !body;
  say(offline
    ? "The dream service isn't connected on this copy of Sansara. You can still walk one of these hand-written sample plans."
    : (body?.error || 'Something went wrong. Please try again.'), true);
  if (offline) samplesEl.classList.add('on');
}

function finish(spec, prompt, info = {}){
  setDreamSpec(spec, prompt);
  const entry = dreamEntry();
  entry.sample = !!info.sample;
  entry.shared = false;
  close(false);
  onWorld?.(entry);
}

export function openDreamDialog({ onDream, onDismiss } = {}){
  install();
  onWorld = onDream; onCancel = onDismiss;
  say(''); samplesEl.classList.remove('on'); setBusy(false);
  dialog.classList.add('on');
  setTimeout(() => input.focus(), 30);
}
function close(cancelled){
  dialog.classList.remove('on');
  if (cancelled) onCancel?.();
}
export const dreamDialogOpen = () => !!dialog?.classList.contains('on');

export function showDreamCaption(onAgain){
  install();
  const { spec, prompt, sample, shared } = dreamEntry();
  caption.replaceChildren();
  caption.append(el('span', { class:'by' }, sample ? 'sample plan' : shared ? 'shared dream · planned by Claude' : 'planned by Claude'),
                 el('b', {}, spec.title), el('span', {}, spec.blurb));
  if (prompt) caption.append(el('div', { class:'by', style:'margin-top:6px;text-transform:none;letter-spacing:0' }, `“${prompt}”`));
  const acts = el('div', { class:'acts' });
  const again = el('button', { type:'button' }, 'Dream another');
  again.onclick = () => onAgain?.();
  const share = el('button', { type:'button' }, 'Copy link');
  share.onclick = async () => {
    try { await navigator.clipboard.writeText(shareUrl()); share.textContent = 'Link copied'; }
    catch { share.textContent = 'Copy failed'; }
    setTimeout(() => { share.textContent = 'Copy link'; }, 1800);
  };
  acts.append(again, share);
  caption.appendChild(acts);
  caption.classList.add('on');
}
export function hideDreamCaption(){ caption?.classList.remove('on'); }

import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSpec, encodeSpec, decodeSpec, SAMPLE_PLANS, SPEC_SCHEMA, TERRAIN_SHAPES, PROP_KINDS } from '../app/dream/spec.js';
import { handleDream, planWorld } from '../server/dream.js';

const fakeClient = (reply) => {
  const calls = [];
  return { calls, beta: { messages: { create: async req => { calls.push(req); return reply(req); } } } };
};
const textReply = spec => () => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(spec) }] });

test('sanitizeSpec clamps, fills and drops unknown values', () => {
  const s = sanitizeSpec({
    terrain: { shape: 'volcano', height: 9, roughness: -3 },
    palette: { sky_top: 'red', ground_low: '#000000' },
    light: { sun_elevation: 120, sun_azimuth: -30, exposure: 9 },
    props: [{ kind: 'dragons', density: 1 }, { kind: 'rocks', density: 4 }, { kind: 'rocks', density: 0.2 }],
    particles: 'lava', title: '<b>BIG</b> Place', blurb: 'x'.repeat(400),
  });
  assert.ok(TERRAIN_SHAPES.includes(s.terrain.shape));
  assert.equal(s.terrain.height, 1); assert.equal(s.terrain.roughness, 0);
  assert.match(s.palette.sky_top, /^#[0-9a-f]{6}$/);
  assert.notEqual(s.palette.ground_low, '#000000', 'very dark ground is lifted');
  assert.equal(s.light.sun_elevation, 80); assert.equal(s.light.sun_azimuth, 330); assert.equal(s.light.exposure, 1.4);
  assert.deepEqual(s.props.map(p => p.kind), ['rocks']); assert.equal(s.props[0].density, 1);
  assert.equal(s.particles, 'none');
  assert.ok(!/[<>]/.test(s.title)); assert.ok(s.blurb.length <= 140);
});

test('share links round-trip and reject junk', () => {
  for (const { spec } of SAMPLE_PLANS) assert.deepEqual(decodeSpec(encodeSpec(spec)), sanitizeSpec(spec));
  assert.equal(decodeSpec('not a plan'), null);
});

test('sample plans and the schema agree on the vocabulary', () => {
  for (const { spec } of SAMPLE_PLANS){
    assert.deepEqual(sanitizeSpec(spec), sanitizeSpec(sanitizeSpec(spec)));
    for (const p of spec.props) assert.ok(PROP_KINDS.includes(p.kind));
  }
  assert.equal(SPEC_SCHEMA.additionalProperties, false);
});

test('planWorld asks for structured output and sanitizes the answer', async () => {
  const client = fakeClient(textReply({ ...SAMPLE_PLANS[1].spec, title: 'NIGHT' }));
  const spec = await planWorld(client, 'a desert at night');
  const req = client.calls[0];
  assert.equal(req.output_config.format.type, 'json_schema');
  assert.equal(req.thinking, undefined, 'thinking is left to the model default');
  assert.match(req.messages[0].content, /a desert at night/);
  assert.equal(spec.title, 'night');
});

test('handleDream validates input and maps failures to plain messages', async () => {
  const ok = fakeClient(textReply(SAMPLE_PLANS[0].spec));
  assert.equal((await handleDream({ method: 'GET', client: ok })).status, 405);
  assert.equal((await handleDream({ method: 'POST', body: '{}', client: ok })).status, 400);
  assert.equal((await handleDream({ method: 'POST', body: { prompt: 'x'.repeat(300) }, client: ok })).status, 400);
  const good = await handleDream({ method: 'POST', body: JSON.stringify({ prompt: 'pink snow hills' }), ip: 'a', client: ok });
  assert.equal(good.status, 200); assert.ok(good.json.spec.terrain);

  const refused = fakeClient(() => ({ stop_reason: 'refusal', content: [] }));
  assert.equal((await handleDream({ method: 'POST', body: { prompt: 'something' }, ip: 'b', client: refused })).status, 422);

  const broken = fakeClient(() => { throw new Error('secret upstream detail'); });
  const res = await handleDream({ method: 'POST', body: { prompt: 'something' }, ip: 'c', client: broken });
  assert.equal(res.status, 502); assert.doesNotMatch(res.json.error, /secret/);
});

test('rate limit kicks in per visitor', async () => {
  const ok = fakeClient(textReply(SAMPLE_PLANS[0].spec));
  let last;
  for (let i = 0; i < 9; i++) last = await handleDream({ method: 'POST', body: { prompt: 'hills' }, ip: 'flood', client: ok });
  assert.equal(last.status, 429);
});

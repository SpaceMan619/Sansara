/* Dream — a world built from a plan Claude wrote.

   The plan (see app/dream/spec.js) names a terrain shape, a palette, the sun,
   fog, scenery and particles. Everything here is deterministic for a given
   plan: the seed comes from the plan itself, so a shared link rebuilds the
   same place. Rendering and collision sample one height grid, as the
   playbook requires, and water only exists inside the crater that holds it. */

import { currentDreamSpec } from '../dream/state.js';

export const meta = {
  label: 'dream',
  blurb: 'Describe a place. Claude plans it, and Sansara builds it.',
  credit: 'World plan by Claude · scenery by Kenney (CC0)',
  tint: '#c9c3e6',
};

const NATURE = 'assets/nature/Models/GLTF format/';
const PROP_MODELS = {
  pine_trees:   ['tree_pineTallA.glb', 'tree_pineRoundB.glb', 'tree_pineDefaultA.glb'],
  round_trees:  ['tree_default.glb', 'tree_oak.glb', 'tree_fat.glb'],
  autumn_trees: ['tree_default_fall.glb', 'tree_oak_fall.glb', 'tree_tall_fall.glb'],
  palm_trees:   ['tree_palmTall.glb', 'tree_palmBend.glb'],
  dead_stumps:  ['stump_old.glb', 'stump_oldTall.glb', 'tree_thin_dark.glb'],
  rocks:        ['rock_largeA.glb', 'rock_largeC.glb', 'rock_smallA.glb'],
  tall_stones:  ['stone_tallA.glb', 'stone_tallE.glb', 'rock_tallB.glb'],
  cacti:        ['cactus_tall.glb', 'cactus_short.glb'],
  bushes:       ['plant_bushLarge.glb', 'plant_bushSmall.glb', 'plant_bushDetailed.glb'],
  grass:        ['grass_large.glb', 'grass.glb'],
  flowers:      ['flower_purpleA.glb', 'flower_yellowB.glb', 'flower_redC.glb'],
  mushrooms:    ['mushroom_redGroup.glb', 'mushroom_tanTall.glb'],
  ruins:        ['statue_column.glb', 'statue_columnDamaged.glb', 'statue_obelisk.glb', 'statue_ring.glb'],
  tents:        ['tent_detailedOpen.glb', 'tent_smallClosed.glb'],
  campfires:    ['campfire_stones.glb', 'campfire_logs.glb'],
  logs:         ['log_large.glb', 'log_stack.glb'],
};
// Population per unit of density, scale range and placement rules per kind.
const PROP_RULES = {
  pine_trees:   { n: 260, s: [2.4, 4.0], rMin: 16, maxSlope: 1.1, solid: 0.5 },
  round_trees:  { n: 200, s: [2.2, 3.6], rMin: 16, maxSlope: 1.0, solid: 0.5 },
  autumn_trees: { n: 200, s: [2.2, 3.6], rMin: 16, maxSlope: 1.0, solid: 0.5 },
  palm_trees:   { n: 120, s: [2.2, 3.2], rMin: 14, maxSlope: 0.9, solid: 0.4 },
  dead_stumps:  { n: 120, s: [1.8, 3.0], rMin: 10, maxSlope: 1.2, solid: 0.4 },
  rocks:        { n: 200, s: [1.6, 3.6], rMin: 10, maxSlope: 1.6, solid: 0.6 },
  tall_stones:  { n: 80,  s: [2.0, 4.0], rMin: 18, maxSlope: 1.4, solid: 0.6 },
  cacti:        { n: 180, s: [1.6, 2.6], rMin: 12, maxSlope: 1.1, solid: 0.35 },
  bushes:       { n: 220, s: [1.4, 2.2], rMin: 8,  maxSlope: 1.1 },
  grass:        { n: 520, s: [1.2, 2.0], rMin: 4,  maxSlope: 1.2 },
  flowers:      { n: 360, s: [1.4, 2.2], rMin: 4,  maxSlope: 1.0 },
  mushrooms:    { n: 160, s: [1.4, 2.4], rMin: 6,  maxSlope: 1.0 },
  ruins:        { n: 40,  s: [2.0, 3.2], rMin: 12, maxSlope: 0.6, solid: 0.6 },
  tents:        { n: 14,  s: [2.0, 2.4], rMin: 10, maxSlope: 0.45, solid: 1.0 },
  campfires:    { n: 16,  s: [1.8, 2.2], rMin: 7,  maxSlope: 0.5, solid: 0.5 },
  logs:         { n: 80,  s: [1.8, 2.6], rMin: 8,  maxSlope: 0.9, solid: 0.5 },
};

function hashString(str){
  let h = 2166136261;
  for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export async function build({ THREE, loadGLB }){
  const spec = currentDreamSpec();
  const root = new THREE.Group();
  const disposables = [];

  /* ---------------------------- noise ---------------------------- */
  const mulberry32 = a => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const rand = mulberry32(hashString(JSON.stringify(spec)));
  const perm = new Uint8Array(512);
  {
    const p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--){ const j = Math.floor(rand()*(i+1)); [p[i],p[j]] = [p[j],p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const G = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
  const fade = t => t*t*t*(t*(t*6-15)+10);
  const lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
  function noise2(x,y){
    const X = Math.floor(x)&255, Y = Math.floor(y)&255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const g = (h,a,b) => { const q = G[h&7]; return q[0]*a + q[1]*b; };
    const A = perm[X]+Y, B = perm[X+1]+Y;
    return lerp(lerp(g(perm[A],x,y), g(perm[B],x-1,y), u),
                lerp(g(perm[A+1],x,y-1), g(perm[B+1],x-1,y-1), u), v);
  }
  function fbm(x,y,oct=4){
    let a=1,f=1,s=0,n=0;
    for (let i=0;i<oct;i++){ s += a*noise2(x*f,y*f); n += a; a *= 0.5; f *= 2; }
    return s/n;
  }
  function ridged(x,y,oct=4){
    let a=1,f=1,s=0,n=0;
    for (let i=0;i<oct;i++){ const r = 1 - Math.abs(noise2(x*f,y*f)); s += a*r*r; n += a; a *= 0.5; f *= 2.1; }
    return s/n;
  }

  /* --------------------------- terrain ---------------------------
     Each shape is a height function of (x,z). The spawn pad is blended
     flat so every plan starts on walkable ground. */
  const { shape, height: H, roughness: R } = spec.terrain;
  const SIZE = 380, SEG = 240, CELL = SIZE/SEG, HALF = SIZE/2;
  const LAKE_R = 46, RIM_R = 74;
  const SPAWN = shape === 'crater_lake' ? [0, LAKE_R + 14] : [0, 6];
  const WATER_Y = -2.2;
  const detail = (x,z) => fbm(x*0.06, z*0.06, 3) * (0.25 + R*1.6) + fbm(x*0.22, z*0.22, 2) * R * 0.35;

  function shapeHeight(x,z){
    const d = Math.hypot(x,z);
    switch (shape){
      case 'dunes': {
        const warp = fbm(x*0.004, z*0.004, 3) * 40;
        const amp = (2 + H*9) * (0.6 + 0.6*fbm(x*0.006+40, z*0.006, 3) + 0.4);
        const t = (x + warp) * 0.018, f = t - Math.floor(t);
        const prof = f < 0.72 ? Math.pow(f/0.72, 1.5) : 1 - Math.pow((f-0.72)/0.28, 0.75);
        return prof*amp + detail(x,z)*0.6;
      }
      case 'jagged_peaks': {
        const lift = smooth(d, 30, 150);
        return ridged(x*0.012, z*0.012, 5) * (8 + H*48) * lift + fbm(x*0.02, z*0.02, 3)*3 + detail(x,z);
      }
      case 'flat_plain':
        return fbm(x*0.008, z*0.008, 3) * (0.6 + H*3) + detail(x,z)*0.5;
      case 'crater_lake': {
        const rim = 4 + H*14;
        const inner = d < LAKE_R ? lerp(WATER_Y - 3.5, WATER_Y + 0.6, Math.pow(d/LAKE_R, 3)) : null;
        if (inner !== null) return inner + fbm(x*0.05, z*0.05, 2)*0.3;
        const climb = smooth(d, LAKE_R, RIM_R);
        const fall = 1 - smooth(d, RIM_R, RIM_R + 70) * 0.55;
        return lerp(WATER_Y + 0.6, rim, climb) * fall + fbm(x*0.01, z*0.01, 3) * 4 * smooth(d, RIM_R, 150) + detail(x,z)*smooth(d, LAKE_R+4, LAKE_R+16);
      }
      case 'terraces': {
        const raw = (fbm(x*0.007, z*0.007, 4) * 0.5 + 0.5) * (6 + H*30);
        const step = 2.2 + (1-R)*1.8, k = Math.floor(raw/step), f = raw/step - k;
        return (k + smooth(f, 0.72, 0.98)) * step + detail(x,z)*0.4;
      }
      case 'rolling_hills':
      default:
        return fbm(x*0.009, z*0.009, 4) * (3 + H*22) + detail(x,z);
    }
  }
  const PAD_R = 9, PAD_FALLOFF = 16;
  const padY = shapeHeight(SPAWN[0], SPAWN[1]);
  function terrainHeight(x,z){
    const h = shapeHeight(x,z);
    const d = Math.hypot(x-SPAWN[0], z-SPAWN[1]);
    return d >= PAD_R + PAD_FALLOFF ? h : lerp(padY, h, smooth(d, PAD_R, PAD_R + PAD_FALLOFF));
  }

  const HGRID = new Float32Array((SEG+1)*(SEG+1));
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI/2);
  const pos = geo.attributes.position;
  let minH = Infinity, maxH = -Infinity;
  for (let i=0;i<pos.count;i++){
    const h = terrainHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i,h); HGRID[i] = h;
    minH = Math.min(minH, h); maxH = Math.max(maxH, h);
  }
  function groundAt(x,z){
    const fx = THREE.MathUtils.clamp((x+HALF)/CELL, 0, SEG-1e-4);
    const fz = THREE.MathUtils.clamp((z+HALF)/CELL, 0, SEG-1e-4);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx-i, tz = fz-j, row = SEG+1;
    const hA = HGRID[j*row+i], hD = HGRID[j*row+i+1];
    const hB = HGRID[(j+1)*row+i], hC = HGRID[(j+1)*row+i+1];
    return (tx + tz <= 1) ? hA + tx*(hD-hA) + tz*(hB-hA) : hC + (1-tx)*(hB-hC) + (1-tz)*(hD-hC);
  }
  const slopeAt = (x,z) => {
    const e = 1.2;
    return (Math.abs(groundAt(x+e,z)-groundAt(x-e,z)) + Math.abs(groundAt(x,z+e)-groundAt(x,z-e))) / 1.2;
  };
  {
    const P = spec.palette, colors = new Float32Array(pos.count*3);
    const cLow = new THREE.Color(P.ground_low), cHigh = new THREE.Color(P.ground_high),
          cSteep = new THREE.Color(P.ground_steep), c = new THREE.Color();
    const span = Math.max(1, maxH - minH);
    for (let i=0;i<pos.count;i++){
      const x = pos.getX(i), z = pos.getZ(i), h = HGRID[i];
      const lift = THREE.MathUtils.clamp((h - minH)/span, 0, 1);
      const steep = THREE.MathUtils.clamp(slopeAt(x,z)*0.55, 0, 1);
      c.copy(cLow).lerp(cHigh, smooth(lift, 0.15, 0.85)).lerp(cSteep, steep*0.85);
      const grain = 1 + noise2(x*0.7, z*0.7)*0.05;
      colors[i*3] = c.r*grain; colors[i*3+1] = c.g*grain; colors[i*3+2] = c.b*grain;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.95, metalness:0 }));
  ground.receiveShadow = true;
  root.add(ground);
  disposables.push(geo, ground.material);

  /* Water exists only inside the crater, sized to the basin the terrain
     guarantees is below the waterline — never a world-sized plane. */
  const inWater = (x,z) => shape === 'crater_lake' && Math.hypot(x,z) < LAKE_R - 1.5;
  if (shape === 'crater_lake'){
    const wGeo = new THREE.CircleGeometry(LAKE_R + 2, 96);
    wGeo.rotateX(-Math.PI/2);
    const wMat = new THREE.MeshStandardMaterial({ color: spec.palette.water, roughness: 0.08, metalness: 0.15,
      transparent: true, opacity: 0.88, envMapIntensity: 1.4 });
    const water = new THREE.Mesh(wGeo, wMat);
    water.position.y = WATER_Y;
    root.add(water);
    disposables.push(wGeo, wMat);
  }

  /* ---------------------------- sky ------------------------------ */
  const L = spec.light;
  const el = THREE.MathUtils.degToRad(L.sun_elevation), az = THREE.MathUtils.degToRad(L.sun_azimuth);
  const sunDir = new THREE.Vector3(Math.sin(az)*Math.cos(el), Math.sin(el), Math.cos(az)*Math.cos(el)).normalize();
  const skyGeo = new THREE.SphereGeometry(420, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{ top:{value:new THREE.Color(spec.palette.sky_top)}, mid:{value:new THREE.Color(spec.palette.sky_horizon)},
               low:{value:new THREE.Color(spec.palette.horizon_glow)}, sunDir:{value:sunDir},
               sunColor:{value:new THREE.Color(L.sun_color)} },
    vertexShader:`varying vec3 vP; void main(){ vP=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`varying vec3 vP; uniform vec3 top, mid, low, sunDir, sunColor;
      void main(){ vec3 d = normalize(vP); float h = d.y;
        vec3 c = mix(low, mid, smoothstep(-0.05, 0.2, h));
        c = mix(c, top, smoothstep(0.16, 0.78, h));
        float s = max(dot(d, sunDir), 0.0);
        c += sunColor * (pow(s, 900.0)*2.2 + pow(s, 24.0)*0.22);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  root.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  /* -------------------------- scenery ---------------------------- */
  const occupied = [], solids = [];
  const clearOfSpawn = (x,z,r) => Math.hypot(x-SPAWN[0], z-SPAWN[1]) > r;
  function sample(rule, count){
    const out = [];
    for (let i=0;i<count;i++){
      for (let t=0;t<30;t++){
        const a = rand()*Math.PI*2, r = rule.rMin + Math.sqrt(rand())*(HALF - 14 - rule.rMin);
        const x = SPAWN[0] + Math.cos(a)*r, z = SPAWN[1] + Math.sin(a)*r;
        if (Math.abs(x) > HALF-10 || Math.abs(z) > HALF-10) continue;
        if (!clearOfSpawn(x,z,7) || inWater(x,z)) continue;
        if (shape === 'crater_lake' && Math.hypot(x,z) < LAKE_R + 1) continue;
        if (slopeAt(x,z) > rule.maxSlope) continue;
        if (rule.solid && occupied.some(o => Math.hypot(o.x-x, o.z-z) < 3.2)) continue;
        const p = { x, z, y: groundAt(x,z) - 0.06, ry: rand()*Math.PI*2, s: rule.s[0] + rand()*(rule.s[1]-rule.s[0]) };
        out.push(p);
        if (rule.solid){ occupied.push(p); solids.push({ x, z, r: rule.solid * p.s * 0.45 }); }
        break;
      }
    }
    return out;
  }
  function scatter(gltf, placements){
    if (!placements.length) return;
    gltf.scene.updateWorldMatrix(true, true);
    const parts = [];
    gltf.scene.traverse(o=>{ if (o.isMesh) parts.push({ geo:o.geometry, mat:o.material, mw:o.matrixWorld.clone() }); });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const part of parts){
      const mat = part.mat.clone();
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      const inst = new THREE.InstancedMesh(part.geo, mat, placements.length);
      inst.castShadow = true; inst.receiveShadow = true;
      placements.forEach((p,i)=>{
        e.set(0,p.ry,0); q.setFromEuler(e);
        m.compose(v.set(p.x,p.y,p.z), q, sc.set(p.s,p.s,p.s));
        m.multiply(part.mw);
        inst.setMatrixAt(i,m);
      });
      inst.instanceMatrix.needsUpdate = true;
      root.add(inst);
      disposables.push(mat);
    }
  }
  const wanted = spec.props.filter(p => p.density > 0.02);
  const files = [...new Set(wanted.flatMap(p => PROP_MODELS[p.kind]))];
  const loaded = new Map(await Promise.all(files.map(async f => {
    try { return [f, await loadGLB(NATURE + f)]; } catch { return [f, null]; }
  })));
  for (const p of wanted){
    const rule = PROP_RULES[p.kind], variants = PROP_MODELS[p.kind].map(f => loaded.get(f)).filter(Boolean);
    if (!variants.length) continue;
    const total = Math.round(rule.n * p.density);
    const per = Math.ceil(total / variants.length);
    variants.forEach(g => scatter(g, sample(rule, per)));
  }
  const hitsSolid = (x,z,pad=0) => solids.some(b => Math.hypot(x-b.x, z-b.z) < b.r + pad);

  /* ------------------------- particles --------------------------- */
  let update = null;
  if (spec.particles !== 'none'){
    const kind = spec.particles;
    const N = { snow: 1400, dust: 900, fireflies: 260, petals: 700 }[kind];
    const BOX = 60, TOPY = 26;
    const pGeo = new THREE.BufferGeometry();
    const arr = new Float32Array(N*3), seed = new Float32Array(N);
    for (let i=0;i<N;i++){ arr[i*3]=(rand()-0.5)*BOX*2; arr[i*3+1]=rand()*TOPY; arr[i*3+2]=(rand()-0.5)*BOX*2; seed[i]=rand()*100; }
    pGeo.setAttribute('position', new THREE.BufferAttribute(arr,3));
    const pMat = new THREE.PointsMaterial({
      color: { snow:0xffffff, dust: new THREE.Color(spec.palette.ground_high).getHex(), fireflies:0xfff2a0, petals:0xf4b6c8 }[kind],
      size: { snow:0.16, dust:0.08, fireflies:0.22, petals:0.18 }[kind],
      transparent:true, opacity: kind === 'dust' ? 0.5 : 0.9, depthWrite:false,
      blending: kind === 'fireflies' ? THREE.AdditiveBlending : THREE.NormalBlending, fog: kind !== 'fireflies',
    });
    const points = new THREE.Points(pGeo, pMat);
    points.frustumCulled = false;
    root.add(points);
    disposables.push(pGeo, pMat);
    let t = 0;
    const fall = { snow: 1.1, dust: 0.15, fireflies: 0, petals: 0.7 }[kind];
    const drift = { snow: 0.4, dust: 1.6, fireflies: 0.5, petals: 1.1 }[kind];
    update = (dt, at) => {
      t += dt;
      points.position.set(at.x, 0, at.z);
      for (let i=0;i<N;i++){
        const k = i*3, s = seed[i];
        arr[k]   += (Math.sin(t*0.6 + s) * drift + (kind === 'dust' ? 1.2 : 0)) * dt;
        arr[k+2] += Math.cos(t*0.5 + s*1.3) * drift * dt;
        arr[k+1] += (kind === 'fireflies' ? Math.sin(t*1.3 + s)*0.4 : -fall) * dt;
        const floor = groundAt(at.x + arr[k], at.z + arr[k+2]);
        if (arr[k+1] < floor) arr[k+1] = floor + TOPY * (kind === 'fireflies' ? 0.15 : 1);
        if (kind === 'fireflies' && arr[k+1] > floor + 6) arr[k+1] = floor + 0.6;
        if (arr[k] > BOX) arr[k] -= BOX*2; if (arr[k] < -BOX) arr[k] += BOX*2;
        if (arr[k+2] > BOX) arr[k+2] -= BOX*2; if (arr[k+2] < -BOX) arr[k+2] += BOX*2;
      }
      pGeo.attributes.position.needsUpdate = true;
    };
  }

  const fogDensity = 0.0012 + spec.fog_density * 0.011;
  const sunOffset = sunDir.clone().multiplyScalar(80);
  return {
    root,
    spawn: SPAWN,
    baked: false,
    fog: [new THREE.Color(spec.palette.fog).getHex(), fogDensity],
    exposure: L.exposure,
    charScale: 1.0,
    camDist: 7.5,
    env: { wall: new THREE.Color(spec.palette.sky_horizon).getHex(), panel: new THREE.Color(L.sun_color).getHex(),
           floor: new THREE.Color(spec.palette.ground_low).getHex(), intensity: 0.35 + L.ambient*0.4 },
    lights: { ambient: L.ambient*0.5, hemi: L.ambient*0.8, dir: 0, fill: 0,
              sky: new THREE.Color(spec.palette.sky_horizon).getHex(), ground: new THREE.Color(spec.palette.ground_low).getHex() },
    sun: { position: [sunOffset.x, sunOffset.y, sunOffset.z], follow: true, shadow: true,
           color: new THREE.Color(L.sun_color).getHex(), intensity: L.sun_intensity },
    update,
    dispose(){ for (const d of disposables) d.dispose?.(); },
    collision: {
      ceiling: null,
      groundAt: (x,z,fb)=> (Math.abs(x)>HALF-2 || Math.abs(z)>HALF-2) ? (fb ?? padY) : groundAt(x,z),
      walkable: (x,z)=> Math.abs(x) < HALF-8 && Math.abs(z) < HALF-8 && !inWater(x,z) && !hitsSolid(x,z,0.1),
      occludes: (x,z)=> Math.abs(x) >= HALF-8 || Math.abs(z) >= HALF-8 || hitsSolid(x,z,0),
    },
  };
}

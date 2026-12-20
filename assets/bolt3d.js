// Thunder Sales — 3D-bliksem met agents op rustige, geordende banen.
// Wordt pas geladen als de sectie in beeld komt (zie index.html).
import * as THREE from './three.module.min.js';

export function initBolt3D(host, flowButtons) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) { return; } // geen WebGL: de SVG-fallback blijft staan
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  host.classList.add('ready');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 1.2, 13);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(3, 5, 8); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-6, -2, 3); scene.add(fill);

  // Bliksem uit het logo, geëxtrudeerd
  const pts = [[725, 268], [486, 525], [601, 525], [522, 705], [755, 451], [645, 451]];
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    const px = (x - 620) / 105, py = -(y - 486) / 105;
    i ? shape.lineTo(px, py) : shape.moveTo(px, py);
  });
  shape.closePath();
  const boltGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.55, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3
  });
  boltGeo.center();
  const bolt = new THREE.Mesh(boltGeo, new THREE.MeshStandardMaterial({
    color: 0xfff000, emissive: 0x3a3600, emissiveIntensity: 0.4, metalness: 0.1, roughness: 0.45
  }));
  scene.add(bolt);

  // Concentrische banen in één vlak, licht gekanteld
  const rings = new THREE.Group();
  rings.rotation.x = -1.22;
  scene.add(rings);
  const RADII = [2.5, 3.25, 4.0];
  const PER_RING = [5, 15, 40];         // samen 60 agents
  const ringMat = new THREE.LineBasicMaterial({ color: 0x3c3c3c, transparent: true, opacity: 0.9 });
  RADII.forEach(r => {
    const c = new THREE.EllipseCurve(0, 0, r, r, 0, Math.PI * 2);
    const g = new THREE.BufferGeometry().setFromPoints(c.getPoints(160).map(p => new THREE.Vector3(p.x, p.y, 0)));
    rings.add(new THREE.LineLoop(g, ringMat));
  });

  // Agents: kleine bolletjes, gelijkmatig verdeeld over de banen
  const MAX = 60;
  const nodes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.075, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff000, emissive: 0x2a2700, roughness: 0.35 }),
    MAX
  );
  nodes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rings.add(nodes);
  const slots = [];
  RADII.forEach((r, ri) => {
    for (let k = 0; k < PER_RING[ri]; k++) {
      slots.push({ r, a: (k / PER_RING[ri]) * Math.PI * 2 + ri * 0.4, dir: ri % 2 ? -1 : 1, s: 0 });
    }
  });

  // Teamgrootte kiezen (1 → 5 → 20 → ∞)
  const sizes = flowButtons.map(b => Number(b.dataset.n));
  let target = sizes[0], step = 0, auto = !reduce;
  function choose(i, byUser) {
    step = i; target = sizes[i];
    flowButtons.forEach((b, j) => b.setAttribute('aria-pressed', j === i ? 'true' : 'false'));
    if (byUser) auto = false;
    if (reduce) renderOnce();
  }
  flowButtons.forEach((b, i) => b.addEventListener('click', () => choose(i, true)));
  choose(0);
  let lastSwitch = 0;

  // Subtiele kanteling met de muis
  let mx = 0, my = 0, tx = 0, ty = 0;
  host.addEventListener('pointermove', e => {
    const r = host.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  host.addEventListener('pointerleave', () => { tx = ty = 0; });

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w < 600 || w / h < 0.9 ? 15.5 : 13;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function update(t, dt) {
    if (auto && t - lastSwitch > 3.4) { lastSwitch = t; choose((step + 1) % sizes.length); }
    mx += (tx - mx) * Math.min(1, dt * 3); my += (ty - my) * Math.min(1, dt * 3);
    bolt.rotation.y = Math.sin(t * 0.35) * 0.32 + mx * 0.2;
    bolt.rotation.x = my * 0.08;
    rings.rotation.z = t * 0.06;
    rings.rotation.y = mx * 0.06;
    for (let i = 0; i < MAX; i++) {
      const o = slots[i];
      o.s += ((i < target ? 1 : 0) - o.s) * Math.min(1, dt * 5);
      const a = o.a + t * 0.05 * o.dir;
      v.set(Math.cos(a) * o.r, Math.sin(a) * o.r, 0);
      const s = Math.max(o.s, 0.0001); sc.set(s, s, s);
      m.compose(v, q, sc); nodes.setMatrixAt(i, m);
    }
    nodes.instanceMatrix.needsUpdate = true;
  }
  function renderOnce() { update(2.0, 1); renderer.render(scene, camera); }

  if (reduce) { renderOnce(); return; }

  let visible = true, raf = 0, prev = performance.now(), t = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now; t += dt;
    update(t, dt); renderer.render(scene, camera);
    raf = visible ? requestAnimationFrame(loop) : 0;
  }
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(loop); }
  }).observe(host);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(loop); }
  });
}

// Zwarte 3D-bliksem in het gele contactblok onderaan
export function initCtaBolt(host) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  host.classList.add('ready');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50); camera.position.set(0, 0, 9.5);
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(4, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(-5, 2, -4); scene.add(rim);
  const pts = [[725, 268], [486, 525], [601, 525], [522, 705], [755, 451], [645, 451]];
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => { const px = (x - 620) / 105, py = -(y - 486) / 105; i ? shape.lineTo(px, py) : shape.moveTo(px, py); });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 3 });
  geo.center();
  const bolt = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.55, roughness: 0.28 }));
  scene.add(bolt);
  function resize() { const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(host); resize();
  let raf = 0, visible = true, prev = performance.now(), t = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now; t += dt;
    bolt.rotation.y = Math.sin(t * 0.55) * 0.7 + 0.1; bolt.rotation.x = Math.sin(t * 0.4) * 0.1; bolt.position.y = Math.sin(t * 1.1) * 0.06;
    renderer.render(scene, camera);
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  if (reduce) { bolt.rotation.y = 0.5; renderer.render(scene, camera); return; }
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); } }).observe(host);
}

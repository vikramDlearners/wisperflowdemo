// Interactive 3D scene for the landing page: a parent speaking by voice, a family
// circle that connects around them, and the data CareCircle captures. Pure three.js,
// driven by a React wrapper that owns the narration text and the problem/solution toggle.
import * as THREE from "three";

export interface CareCircleScene {
  setMode(mode: 0 | 1): void;
  dispose(): void;
}

const C = {
  teal: new THREE.Color(0x3fd3ba),
  tealDeep: new THREE.Color(0x1f7a6e),
  warm: new THREE.Color(0xffcf7a),
  warmDeep: new THREE.Color(0xe79a3c),
  rose: new THREE.Color(0xff8e86),
  skin: new THREE.Color(0xf0c9a8),
  cloth: new THREE.Color(0x2f6f66),
  grey: new THREE.Color(0x5d6b68),
  greyDk: new THREE.Color(0x394441),
};

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface LabelOpts {
  font?: number;
  weight?: string;
  color?: string;
  bg?: string;
  stroke?: string;
  size?: number;
}

function labelSprite(text: string, opts: LabelOpts = {}): THREE.Sprite {
  const fs = opts.font || 44;
  const pad = 18;
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d")!;
  const font = (opts.weight || "600") + " " + fs + 'px "Noto Sans",ui-sans-serif,"Segoe UI",system-ui,sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  const h = fs + pad * 2;
  cv.width = w;
  cv.height = h;
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    roundRectPath(ctx, 1, 1, w - 2, h - 2, h / 2);
    ctx.fill();
    if (opts.stroke) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = opts.stroke;
      ctx.stroke();
    }
  }
  ctx.fillStyle = opts.color || "#eaf5f1";
  ctx.fillText(text, w / 2, h / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const scale = (opts.size || 1) * 0.0075;
  sp.scale.set(w * scale, h * scale, 1);
  return sp;
}

function cardSprite(icon: string, line1: string, line2: string, accent: string): THREE.Sprite {
  const W = 360,
    H = 150,
    r = 26;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "rgba(9,22,20,.92)";
  roundRectPath(ctx, 3, 3, W - 6, H - 6, r);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(60, H / 2, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#07110f";
  ctx.font = '600 42px "Noto Color Emoji","Segoe UI Emoji",system-ui,sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(icon, 60, H / 2 + 2);
  ctx.textAlign = "left";
  ctx.fillStyle = "#eaf5f1";
  ctx.font = '650 34px "Noto Sans",ui-sans-serif,system-ui,sans-serif';
  ctx.fillText(line1, 112, H / 2 - 16);
  ctx.fillStyle = "#a7c4bc";
  ctx.font = '500 26px "Noto Sans",ui-sans-serif,system-ui,sans-serif';
  ctx.fillText(line2, 112, H / 2 + 22);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(W * 0.0092, H * 0.0092, 1);
  return sp;
}

interface Ripple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  phase: number;
}
interface FamilyEntry {
  grp: THREE.Group;
  node: THREE.Mesh;
  nodeMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  name: THREE.Sprite;
  role: THREE.Sprite;
  line: THREE.Line;
  lineMat: THREE.LineBasicMaterial;
  baseX: number;
  baseZ: number;
}
interface Paper {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  spin: number;
}

export function createCareCircleScene(canvas: HTMLCanvasElement, container: HTMLElement): CareCircleScene {
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07110f, 0.018);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

  scene.add(new THREE.AmbientLight(0x3a5650, 0.55));
  const key = new THREE.DirectionalLight(0xdff5ee, 0.65);
  key.position.set(6, 12, 8);
  scene.add(key);
  const voiceLight = new THREE.PointLight(0xffcf7a, 1.1, 40, 2);
  voiceLight.position.set(0, 3.2, 0);
  scene.add(voiceLight);
  const coolFill = new THREE.PointLight(0x3fd3ba, 0.5, 44, 2);
  coolFill.position.set(-8, 4, -6);
  scene.add(coolFill);

  const world = new THREE.Group();
  scene.add(world);

  const circleRingMat = new THREE.MeshBasicMaterial({ color: C.teal.clone(), transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  const circleRing = new THREE.Mesh(new THREE.RingGeometry(5.75, 6.05, 96), circleRingMat);
  circleRing.rotation.x = -Math.PI / 2;
  circleRing.position.y = 0.02;
  world.add(circleRing);

  const groundGlowMat = new THREE.MeshBasicMaterial({ color: C.tealDeep.clone(), transparent: true, opacity: 0.12, side: THREE.DoubleSide });
  const groundGlow = new THREE.Mesh(new THREE.CircleGeometry(6.0, 96), groundGlowMat);
  groundGlow.rotation.x = -Math.PI / 2;
  world.add(groundGlow);

  // the parent
  const parent = new THREE.Group();
  world.add(parent);
  const bodyMat = new THREE.MeshStandardMaterial({ color: C.cloth.clone(), roughness: 0.75, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: C.skin.clone(), roughness: 0.65 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.82, 1.7, 28), bodyMat);
  body.position.y = 1.15;
  parent.add(body);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 18), bodyMat);
  shoulders.position.y = 1.95;
  shoulders.scale.set(1, 0.7, 1);
  parent.add(shoulders);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 28, 22), skinMat);
  head.position.y = 2.55;
  parent.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0xd7dee0, roughness: 0.9 })
  );
  hair.position.y = 2.6;
  parent.add(hair);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223b37, roughness: 0.4, metalness: 0.3 });
  const g1 = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 20), glassMat);
  g1.position.set(-0.16, 2.57, 0.4);
  parent.add(g1);
  const g2 = g1.clone();
  g2.position.x = 0.16;
  parent.add(g2);

  // glowing microphone
  const mic = new THREE.Group();
  const micMat = new THREE.MeshStandardMaterial({ color: C.warm.clone(), emissive: C.warmDeep.clone(), emissiveIntensity: 0.8, roughness: 0.4 });
  const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 16), micMat);
  micStem.position.y = 1.9;
  mic.add(micStem);
  const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), micMat);
  micHead.position.y = 2.2;
  mic.add(micHead);
  mic.position.set(0.0, 0, 0.95);
  parent.add(mic);
  const micGlowMat = new THREE.MeshBasicMaterial({ color: C.warm.clone(), transparent: true, opacity: 0.22 });
  const micGlow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), micGlowMat);
  micGlow.position.set(0, 2.2, 0.95);
  parent.add(micGlow);

  // voice ripples
  const ripples: Ripple[] = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: C.warm.clone(), transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.02, 80), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.04;
    world.add(mesh);
    ripples.push({ mesh, mat, phase: i / 4 });
  }

  // vertical voice arcs around the mic
  const voiceArcs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  for (let a = 0; a < 3; a++) {
    const mat = new THREE.MeshBasicMaterial({ color: C.warm.clone(), transparent: true, opacity: 0.5 });
    const tor = new THREE.Mesh(new THREE.TorusGeometry(0.6 + a * 0.28, 0.012, 8, 48), mat);
    tor.position.set(0, 2.2, 0.95);
    parent.add(tor);
    voiceArcs.push({ mesh: tor, mat });
  }

  // language chips rising with the voice
  const langs = [
    { t: "English" },
    { t: "தமிழ்" },
    { t: "हिन्दी" },
    { t: "తెలుగు" },
    { t: "മലയാളം" },
    { t: "ಕನ್ನಡ" },
  ];
  const langChips: THREE.Sprite[] = [];
  langs.forEach((L, idx) => {
    const sp = labelSprite(L.t, { font: 46, color: "#2a1a05", weight: "700", bg: "rgba(255,207,122,.95)", stroke: "rgba(255,255,255,.5)", size: 1.0 });
    sp.userData.idx = idx;
    sp.userData.ang = (idx / langs.length) * Math.PI * 2;
    sp.userData.base = sp.scale.x;
    sp.userData.ratio = sp.scale.y / sp.scale.x;
    parent.add(sp);
    langChips.push(sp);
  });

  // family circle
  const familyDefs = [
    { name: "Daughter", role: "gets the summary", ang: 0.35 },
    { name: "Son", role: "picks up a task", ang: 1.9 },
    { name: "Caregiver", role: "sees the plan", ang: 3.25 },
    { name: "Doctor", role: "notes on file", ang: 4.7 },
  ];
  const R = 6.0;
  const family: FamilyEntry[] = [];
  familyDefs.forEach((f) => {
    const grp = new THREE.Group();
    const x = Math.cos(f.ang) * R,
      z = Math.sin(f.ang) * R;
    grp.position.set(x, 0, z);
    const nodeMat = new THREE.MeshStandardMaterial({ color: C.teal.clone(), emissive: C.tealDeep.clone(), emissiveIntensity: 0.35, roughness: 0.5 });
    const node = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), nodeMat);
    node.position.y = 1.1;
    grp.add(node);
    const haloMat = new THREE.MeshBasicMaterial({ color: C.teal.clone(), transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 40), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    grp.add(halo);
    const nm = labelSprite(f.name, { font: 40, color: "#eaf5f1", weight: "650", bg: "rgba(10,26,22,.85)", stroke: "rgba(63,211,186,.45)", size: 1.0 });
    nm.position.y = 2.0;
    grp.add(nm);
    const rl = labelSprite(f.role, { font: 30, color: "#a7c4bc", weight: "500", size: 0.85 });
    rl.position.y = 1.66;
    grp.add(rl);
    world.add(grp);

    const lineMat = new THREE.LineBasicMaterial({ color: C.teal.clone(), transparent: true, opacity: 0.6 });
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(x, 1.1, z)]);
    const line = new THREE.Line(geo, lineMat);
    world.add(line);

    family.push({ grp, node, nodeMat, haloMat, name: nm, role: rl, line, lineMat, baseX: x, baseZ: z });
  });

  // orbiting data cards
  const cardDefs = [
    { icon: "💊", a: "Medicines", b: "8:32 AM · taken ✓", col: "#3fd3ba" },
    { icon: "🍽️", a: "Lunch", b: "rice, dal, curd", col: "#8fe0cf" },
    { icon: "📅", a: "Dr. Rao", b: "Tue 11:00 · BP check", col: "#7ad0ff" },
    { icon: "₹", a: "Next month", b: "keep aside ₹210", col: "#ffcf7a" },
    { icon: "🔔", a: "Emergency", b: "one tap · all alerted", col: "#ff8e86" },
  ];
  const cards: THREE.Sprite[] = [];
  cardDefs.forEach((d, i) => {
    const sp = cardSprite(d.icon, d.a, d.b, d.col);
    sp.userData.ang = (i / cardDefs.length) * Math.PI * 2;
    sp.userData.rad = 3.5;
    sp.userData.y = 3.3 + (i % 2) * 0.5;
    sp.userData.scatter = new THREE.Vector3((Math.random() - 0.5) * 16, -0.6 - Math.random() * 0.5, (Math.random() - 0.5) * 16);
    world.add(sp);
    cards.push(sp);
  });

  // problem-state props: scattered prescription papers
  const papers: Paper[] = [];
  for (let p = 0; p < 9; p++) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xcfd6d2, roughness: 0.95, side: THREE.DoubleSide, transparent: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.92), mat);
    const pa = Math.random() * Math.PI * 2,
      pr = 1.8 + Math.random() * 2.6;
    mesh.position.set(Math.cos(pa) * pr, 0.06, Math.sin(pa) * pr);
    mesh.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    mesh.rotation.z = Math.random() * Math.PI;
    world.add(mesh);
    papers.push({ mesh, mat, spin: (Math.random() - 0.5) * 0.4 });
  }

  // confusion question marks over the family (problem state)
  const qmarks: THREE.Sprite[] = [];
  family.forEach((f) => {
    const q = labelSprite("?", { font: 90, color: "#ff8e86", weight: "800", size: 1.3 });
    q.position.set(f.baseX, 2.7, f.baseZ);
    world.add(q);
    qmarks.push(q);
  });

  // starfield
  const starGeo = new THREE.BufferGeometry();
  const starN = 260,
    spos = new Float32Array(starN * 3);
  for (let s = 0; s < starN; s++) {
    const rr = 24 + Math.random() * 40,
      th = Math.random() * Math.PI * 2,
      ph = Math.acos(2 * Math.random() - 1);
    spos[s * 3] = rr * Math.sin(ph) * Math.cos(th);
    spos[s * 3 + 1] = Math.abs(rr * Math.cos(ph)) * 0.6 + 2;
    spos[s * 3 + 2] = rr * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(spos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x7fb8ad, size: 0.12, transparent: true, opacity: 0.5 }));
  scene.add(stars);

  // camera orbit control (minimal)
  let az = 0.7,
    pol = 1.12,
    dist = 15.5;
  const targetV = new THREE.Vector3(0, 1.6, 0);
  let dragging = false,
    px = 0,
    py = 0;
  function applyCam() {
    pol = Math.max(0.35, Math.min(1.45, pol));
    dist = Math.max(9, Math.min(26, dist));
    camera.position.set(
      targetV.x + dist * Math.sin(pol) * Math.cos(az),
      targetV.y + dist * Math.cos(pol),
      targetV.z + dist * Math.sin(pol) * Math.sin(az)
    );
    camera.lookAt(targetV);
  }
  const onDown = (e: PointerEvent) => {
    dragging = true;
    px = e.clientX;
    py = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const onUp = () => {
    dragging = false;
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    az -= (e.clientX - px) * 0.006;
    pol -= (e.clientY - py) * 0.005;
    px = e.clientX;
    py = e.clientY;
    applyCam();
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    dist += e.deltaY * 0.012;
    applyCam();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  // mode + sizing
  let mode = 1; // 0 problem, 1 solution
  let t = 1; // animated 0..1

  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  applyCam();

  // animation
  const clock = new THREE.Clock();
  let rafId = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    t += (mode - t) * Math.min(1, dt * 3.2);
    const tp = 1 - t;

    if (!dragging && !reduceMotion) {
      az += dt * 0.06;
      applyCam();
    }

    circleRingMat.opacity = 0.12 + 0.5 * t;
    circleRingMat.color.copy(C.greyDk).lerp(C.teal, t);
    groundGlowMat.opacity = 0.04 + 0.12 * t;

    const pulse = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.3);
    voiceLight.intensity = (0.25 + 1.0 * t) * (0.7 + 0.5 * pulse);
    micMat.emissiveIntensity = (0.15 + 0.85 * t) * (0.6 + 0.6 * pulse);
    micGlowMat.opacity = (0.05 + 0.22 * t) * (0.6 + 0.6 * pulse);
    bodyMat.color.copy(C.greyDk).lerp(C.cloth, t);
    skinMat.color.copy(C.grey).lerp(C.skin, 0.4 + 0.6 * t);

    ripples.forEach((rp) => {
      const ph = (time * 0.28 + rp.phase) % 1;
      const rad = 0.9 + ph * 5.0;
      rp.mesh.scale.set(rad, rad, 1);
      rp.mat.opacity = 0.55 * (1 - ph) * t;
    });
    voiceArcs.forEach((arc, i) => {
      const bob = reduceMotion ? 1 : 1 + 0.12 * Math.sin(time * 3 - i);
      arc.mesh.scale.set(bob, bob, bob);
      arc.mat.opacity = (0.5 - i * 0.12) * t;
    });

    langChips.forEach((sp) => {
      const k = (time * 0.16 + sp.userData.idx / langs.length) % 1;
      const ang = sp.userData.ang + time * 0.25;
      const rad = 1.2 + k * 3.4;
      sp.position.set(Math.cos(ang) * rad, 0.6 + k * 3.4, Math.sin(ang) * rad);
      sp.material.opacity = Math.max(0, 1 - k) * t;
      const sc = 0.7 + k * 0.7;
      const base = sp.userData.base as number;
      sp.scale.set(base * sc, sp.userData.ratio * base * sc, 1);
    });

    family.forEach((f, i) => {
      const outward = 1 + 0.55 * tp;
      const ny = 1.1 - 0.15 * tp;
      f.grp.position.set(f.baseX * outward, -0.15 * tp, f.baseZ * outward);
      f.node.position.y = ny + (reduceMotion ? 0 : 0.06 * Math.sin(time * 1.6 + i));
      f.nodeMat.emissiveIntensity = 0.08 + 0.4 * t;
      f.nodeMat.color.copy(C.grey).lerp(C.teal, t);
      f.haloMat.opacity = 0.12 + 0.45 * t;
      f.haloMat.color.copy(C.grey).lerp(C.teal, t);
      f.name.material.opacity = 0.35 + 0.65 * t;
      f.role.material.opacity = t;
      const pos = f.line.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(1, f.grp.position.x, ny, f.grp.position.z);
      pos.needsUpdate = true;
      const flow = reduceMotion ? 0.6 : 0.4 + 0.4 * Math.sin(time * 3 - i * 1.3);
      f.lineMat.opacity = 0.08 + (0.15 + 0.6 * flow) * t;
      f.lineMat.color.copy(C.greyDk).lerp(C.teal, t);
    });

    cards.forEach((sp) => {
      const ang = sp.userData.ang + time * 0.12;
      const ox = Math.cos(ang) * sp.userData.rad;
      const oz = Math.sin(ang) * sp.userData.rad;
      const oy = sp.userData.y + (reduceMotion ? 0 : 0.12 * Math.sin(time * 1.4 + sp.userData.ang));
      const scatter = sp.userData.scatter as THREE.Vector3;
      sp.position.set(ox * t + scatter.x * tp, oy * t + scatter.y * tp, oz * t + scatter.z * tp);
      sp.material.opacity = 0.15 + 0.85 * t;
    });

    papers.forEach((pm) => {
      pm.mesh.visible = tp > 0.02;
      pm.mat.opacity = Math.min(1, tp * 1.4);
      if (!reduceMotion) pm.mesh.rotation.z += pm.spin * dt * 0.4 * tp;
    });

    qmarks.forEach((q) => {
      q.material.opacity = Math.max(0, tp - 0.1);
      q.position.y = 2.7 + (reduceMotion ? 0 : 0.15 * Math.sin(time * 2));
    });

    stars.rotation.y += dt * 0.005;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);

  return {
    setMode(m: 0 | 1) {
      mode = m;
    },
    dispose() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onUp);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("wheel", onWheel);
      renderer.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const m = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else if (m) m.dispose();
      });
    },
  };
}

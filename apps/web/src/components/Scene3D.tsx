/**
 * 3D-Ansicht (Three.js) – maßstabsgetreu aus derselben Geometrie wie der Grundriss.
 * Raumkoordinaten (x, y) → Three.js (x, -z), Höhe = y-Achse, Einheit Millimeter.
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildRoomGeometry, layerOf, mm, moduleFootprint, type Module, type Room, type Variant } from '@kitchenpilot/core';

export function colorFor(name: string, fallback = '#e9e7e2'): string {
  const n = name.toLowerCase();
  const table: [RegExp, string][] = [
    [/anthrazit|graphit/, '#3a3d42'], [/schwarz/, '#24262a'], [/weiß|weiss|white/, '#f3f2ee'], [/kaschmir|beige|sand/, '#d9ccb5'],
    [/grau|grey|gray|beton/, '#9aa0a6'], [/nussbaum|walnut/, '#6b4a32'], [/eiche|oak|holz|wood/, '#b48a5a'], [/salbei|grün|green/, '#7d917a'],
    [/blau|blue|navy/, '#34506e'], [/rot|red/, '#9b3b33'], [/stein|marmor|marble/, '#cfcac2'], [/edelstahl|steel/, '#b9bec4'],
  ];
  return table.find(([r]) => r.test(n))?.[1] ?? fallback;
}

export type LightMode = 'day' | 'evening';

export function Scene3D({ room, variant, light = 'day', selected, onSelect, frontColor, worktopColor }: {
  room: Room; variant?: Variant; light?: LightMode; selected?: string | null; onSelect?: (id: string | null) => void;
  /** Vorschau ohne Speichern (Vorher-Nachher, Farbtausch). */
  frontColor?: string; worktopColor?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const camState = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const [view, setView] = useState<'orbit' | 'front' | 'top' | 'eye'>('orbit');
  const selRef = useRef(onSelect);
  selRef.current = onSelect;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { setErr('3D-Darstellung wird von diesem Gerät/Browser nicht unterstützt (WebGL fehlt).'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(light === 'day' ? '#dde5ee' : '#1b2230');
    const geo = buildRoomGeometry(room);
    const H = room.heightMm.valueMm ?? 2500;
    const b = geo.bounds;
    const cx = (b.minX + b.maxX) / 2;
    const cz = -(b.minY + b.maxY) / 2;
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 2000);
    const camera = new THREE.PerspectiveCamera(50, 1, 10, 60000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    if (camState.current && view === 'orbit') { camera.position.copy(camState.current.pos); controls.target.copy(camState.current.target); }
    else if (view === 'top') { camera.position.set(cx, size * 1.6, cz + 1); controls.target.set(cx, 0, cz); }
    else if (view === 'eye') {
      // Augenhöhe: aus der Raummitte (vom Küchenschwerpunkt abgewandt) auf die Küche blicken
      const fps = (variant?.modules ?? []).map((m) => moduleFootprint(geo, m)).filter(Boolean) as NonNullable<ReturnType<typeof moduleFootprint>>[];
      const kc = fps.length ? fps.reduce((a, f) => ({ x: a.x + (f.origin.x + f.u.x * f.width / 2) / fps.length, y: a.y + (f.origin.y + f.u.y * f.width / 2) / fps.length }), { x: 0, y: 0 }) : { x: cx, y: -cz };
      const rc = { x: cx, y: -cz };
      const d = { x: rc.x - kc.x, y: rc.y - kc.y };
      const l = Math.hypot(d.x, d.y) || 1;
      const ex = rc.x + (d.x / l) * size * 0.3; const ey = rc.y + (d.y / l) * size * 0.3;
      camera.position.set(ex, 1650, -ey); controls.target.set(kc.x, 1000, -kc.y);
    }
    else if (view === 'front') { camera.position.set(cx, 1400, cz + size * 1.1); controls.target.set(cx, 900, cz); }
    else { const k = el.clientWidth < 500 ? 1.9 : 1.3; camera.position.set(cx + size * 0.8 * k, size * 1.0 * k, cz + size * 1.1 * k); controls.target.set(cx, 700, cz); }

    // Licht
    scene.add(new THREE.HemisphereLight(light === 'day' ? 0xffffff : 0x8090b0, light === 'day' ? 0x998877 : 0x221a10, light === 'day' ? 1.1 : 0.35));
    const sun = new THREE.DirectionalLight(light === 'day' ? 0xfff4e0 : 0x8899cc, light === 'day' ? 1.6 : 0.2);
    sun.position.set(cx + size, H * 3, cz + size);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, far: size * 8 });
    scene.add(sun);
    if (light === 'evening') {
      const lamp = new THREE.PointLight(0xffd59a, 2.2, size * 2, 1.2);
      lamp.position.set(cx, H - 200, cz);
      scene.add(lamp);
    }

    // Boden
    if (geo.corners.length >= 3) {
      const shape = new THREE.Shape(geo.corners.map((c) => new THREE.Vector2(c.x, c.y)));
      const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#cbbba3', roughness: 0.9 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
    }

    // Wände mit Öffnungen
    const cutaway: { mesh: THREE.Mesh; p: THREE.Vector3; n: THREE.Vector3 }[] = [];
    const wallMat = new THREE.MeshStandardMaterial({ color: colorFor(variant?.style.wallColor ?? 'weiß', '#f1efe9'), roughness: 0.95, side: THREE.DoubleSide });
    const glass = new THREE.MeshStandardMaterial({ color: '#a8d0f0', transparent: true, opacity: 0.35, roughness: 0.1 });
    for (const f of geo.frames) {
      if (f.length <= 0) continue;
      const ops = room.openings.filter((o) => o.wallId === f.wall.id).map((o) => ({ a: mm(o.offsetMm, 0), w: mm(o.widthMm, 0), sill: mm(o.sillMm, 0), h: mm(o.heightMm, 1200), kind: o.kind })).sort((x, y) => x.a - y.a);
      const pieces: { a: number; w: number; y0: number; y1: number; mat: THREE.Material }[] = [];
      let cur = 0;
      for (const o of ops) {
        if (o.a > cur) pieces.push({ a: cur, w: o.a - cur, y0: 0, y1: H, mat: wallMat });
        if (o.sill > 0) pieces.push({ a: o.a, w: o.w, y0: 0, y1: o.sill, mat: wallMat });
        const top = Math.min(H, o.sill + o.h);
        if (top < H) pieces.push({ a: o.a, w: o.w, y0: top, y1: H, mat: wallMat });
        if (o.kind === 'window') pieces.push({ a: o.a, w: o.w, y0: o.sill, y1: top, mat: glass });
        cur = Math.max(cur, o.a + o.w);
      }
      if (cur < f.length) pieces.push({ a: cur, w: f.length - cur, y0: 0, y1: H, mat: wallMat });
      for (const p of pieces) {
        if (p.w <= 0 || p.y1 <= p.y0) continue;
        const g = new THREE.BoxGeometry(p.w, p.y1 - p.y0, p.mat === glass ? 20 : 100);
        const mesh = new THREE.Mesh(g, p.mat);
        const c = { x: f.start.x + f.dir.x * (p.a + p.w / 2) - f.normal.x * 50, y: f.start.y + f.dir.y * (p.a + p.w / 2) - f.normal.y * 50 };
        mesh.position.set(c.x, (p.y0 + p.y1) / 2, -c.y);
        mesh.rotation.y = Math.atan2(f.dir.y, f.dir.x);
        mesh.receiveShadow = true;
        scene.add(mesh);
        cutaway.push({ mesh, p: new THREE.Vector3(f.start.x, 0, -f.start.y), n: new THREE.Vector3(f.normal.x, 0, -f.normal.y) });
      }
    }

    // Möbel
    const front = new THREE.MeshStandardMaterial({ color: colorFor(frontColor ?? variant?.style.frontColor ?? 'weiß'), roughness: /hochglanz|glanz/i.test(variant?.style.frontMaterial ?? '') ? 0.15 : 0.55 });
    const carcass = new THREE.MeshStandardMaterial({ color: '#d7d3cb', roughness: 0.7 });
    const top = new THREE.MeshStandardMaterial({ color: colorFor(worktopColor ?? variant?.worktop.material ?? 'eiche'), roughness: 0.45 });
    const steel = new THREE.MeshStandardMaterial({ color: '#c4c9cf', metalness: 0.8, roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.2 });
    const selMat = new THREE.MeshStandardMaterial({ color: '#2b7bd6', emissive: '#1b4f8a', emissiveIntensity: 0.4 });
    const pickables: THREE.Object3D[] = [];
    const addBox = (m: Module, w: number, h: number, d: number, alongOff: number, inward: number, y: number, mat: THREE.Material) => {
      const fp = moduleFootprint(geo, m); if (!fp) return null;
      const c = { x: fp.origin.x + fp.u.x * (alongOff + w / 2) + fp.n.x * (inward + d / 2), y: fp.origin.y + fp.u.y * (alongOff + w / 2) + fp.n.y * (inward + d / 2) };
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(c.x, y + h / 2, -c.y);
      mesh.rotation.y = Math.atan2(fp.u.y, fp.u.x);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.moduleId = m.id;
      scene.add(mesh);
      pickables.push(mesh);
      return mesh;
    };
    const worktopH = variant?.worktop.heightMm ?? 910;
    const thick = variant?.worktop.thicknessMm ?? 38;
    for (const m of variant?.modules ?? []) {
      const layer = layerOf(m);
      const isSel = selected === m.id;
      const fm = isSel ? selMat : m.type === 'filler' ? carcass : front;
      if (m.type === 'shelf') { addBox(m, m.widthMm, 30, m.depthMm, 0, 0, m.elevationMm, top); continue; }
      if (m.type === 'hood') { addBox(m, m.widthMm, 60, 450, 0, 0, m.elevationMm, steel); addBox(m, 250, Math.max(100, H - m.elevationMm - 60), 250, m.widthMm / 2 - 125, 50, m.elevationMm + 60, steel); continue; }
      if (layer === 'base' || layer === 'free') {
        addBox(m, m.widthMm, 100, m.depthMm - 60, 0, 0, 0, carcass); // Sockel
        addBox(m, m.widthMm - 4, m.heightMm - 100, m.depthMm - 20, 2, 0, 100, fm);
        if (m.type !== 'filler') addBox(m, m.widthMm, thick, m.depthMm + (m.type === 'island' ? 0 : 20), 0, 0, worktopH - thick, top);
        if ((m.appliances ?? []).includes('sink')) addBox(m, Math.min(m.widthMm - 100, 700), 12, 420, 50, 90, worktopH + 1, steel);
        if ((m.appliances ?? []).includes('cooktop')) addBox(m, Math.min(m.widthMm - 40, 780), 8, 500, 20, 50, worktopH + 1, black);
        if (m.type === 'base-oven') addBox(m, m.widthMm - 40, 560, 6, 20, m.depthMm, 300, black);
      } else if (layer === 'tall') {
        addBox(m, m.widthMm - 4, m.heightMm, m.depthMm, 2, 0, 0, fm);
        if (m.type === 'tall-oven') addBox(m, m.widthMm - 40, 560, 6, 20, m.depthMm, 950, black);
      } else {
        addBox(m, m.widthMm - 4, m.heightMm, m.depthMm, 2, 0, m.elevationMm, fm);
      }
    }

    const ray = new THREE.Raycaster();
    const onClick = (e: MouseEvent) => {
      if (!selRef.current) return;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(pickables)[0];
      selRef.current(hit ? String(hit.object.userData.moduleId) : null);
    };
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) onClick(e); };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = el.clientWidth; const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    const tmp = new THREE.Vector3();
    const loop = () => {
      controls.update();
      // Puppenhaus-Ansicht: Wände zwischen Kamera und Raum ausblenden
      for (const c of cutaway) c.mesh.visible = view === 'top' || tmp.copy(camera.position).sub(c.p).dot(c.n) > 0;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      camState.current = { pos: camera.position.clone(), target: controls.target.clone() };
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
      renderer.dispose(); el.removeChild(renderer.domElement);
    };
  }, [room, variant, light, selected, frontColor, worktopColor, view]);

  if (err) return <div className="notice warn">{err}</div>;
  return <div>
    <div className="row" style={{ marginBottom: 8 }}>
      {([['orbit', 'Frei drehen'], ['front', 'Frontal'], ['top', 'Draufsicht'], ['eye', 'Augenhöhe']] as const).map(([k, l]) =>
        <button key={k} className={`btn small ${view === k ? 'primary' : ''}`} onClick={() => { camState.current = null; setView(k); }}>{l}</button>)}
      <span className="help">Ziehen = drehen, Mausrad/Zwei Finger = zoomen, Klick = Element wählen</span>
    </div>
    <div ref={ref} className="view3d" aria-label="3D-Ansicht der Küche" />
  </div>;
}

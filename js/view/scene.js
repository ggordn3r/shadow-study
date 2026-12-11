// Isometric 3D view: the stepped building, its no-setback ghost, the ground shadow, the neighbor
// house, and the sun. It draws exactly the boxes and polygons the model reports. World feet,
// x = east, y = north, z = up. Renders on demand (after each update and interaction), no loop.
import * as THREE from '../../vendor/three/three.module.js';
import { towardSun } from '../model/sun.js';
import { wrap360, sunReadout } from './compass.js';

const NO_WEBGL = 'The 3D view needs WebGL. The numbers below still work.';
const ISO_ELEVATION = Math.atan(1 / Math.SQRT2); // 35.264°, the classic isometric angle
const DEFAULT_AZIMUTH = 315;    // camera stands north-west of the lot, looking south-east
const CAMERA_DISTANCE = 20000;  // ft; orthographic, so distance only has to clear the scene
const ZOOM_MIN = 0.1, ZOOM_MAX = 10;
const ROTATE_DEG_PER_PX = 0.4;
const FIT_MARGIN = 1.2;
const REFIT_CHANGE = 0.25;      // refit when the framed extent changes by more than 25%
const GROUND_SIZE = 60000;      // ft; winter shadows of tall buildings run thousands of feet
const GRID_SIZE = 10000, GRID_STEP = 50;
const SHADOW_Z = 0.05, BASELINE_Z = 0.08;
const HOUSE_SUN = 0xc9a57c, HOUSE_SHADE = 0x6b5843;
const HINT_MS = 1500;
const IS_MAC = /Mac|iPhone|iPad|iPod/.test(navigator.userAgentData?.platform ?? navigator.platform ?? '');

const STYLE = `
.scene-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: pan-y; cursor: grab; }
.scene-canvas.dragging { cursor: grabbing; }
.scene-overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.scene-chip { position: absolute; padding: .1rem .45rem; border-radius: 4px; font-size: .78rem; line-height: 1.4; font-weight: 600;
  white-space: nowrap; background: rgba(255,255,255,.94); color: #1d2a2f; border: 1px solid rgba(29,42,47,.25); }
.scene-label { left: 0; top: 0; }
.scene-label.shade { background: #1d2a2f; color: #fff; border-color: #1d2a2f; }
.scene-label.dropped { color: #a3321f; border-color: #a3321f; }
.scene-label.north { font-weight: 700; padding: .05rem .4rem; }
.scene-readout { top: .5rem; left: .5rem; white-space: normal; max-width: calc(100% - 8rem); }
.scene-legend { left: .5rem; bottom: .5rem; font-weight: 500; display: flex; flex-direction: column; white-space: normal; max-width: min(24rem, calc(100% - 1rem)); }
.scene-legend > span { padding-left: calc(16px + .4rem); text-indent: calc(-16px - .4rem); }
.scene-hint { left: 50%; top: 50%; transform: translate(-50%, -50%); background: rgba(29,42,47,.82); color: #fff; border-color: transparent;
  font-size: .9rem; padding: .35rem .7rem; opacity: 0; transition: opacity .2s; }
.scene-hint.show { opacity: 1; }
.scene-swatch { display: inline-block; width: 16px; height: 10px; margin-right: .4rem; vertical-align: middle; border-radius: 2px; }
.scene-swatch.dashed { height: 0; border-top: 2px dashed #1d2a2f; border-radius: 0; }
.scene-reset { position: absolute; top: .5rem; right: .5rem; pointer-events: auto; font-size: .85rem; padding: .2rem .55rem; }
`;

function injectStyle() {
  if (document.getElementById('scene-style')) return;
  const el = document.createElement('style');
  el.id = 'scene-style';
  el.textContent = STYLE;
  document.head.append(el);
}

const v2 = ([x, y]) => new THREE.Vector2(x, y);

function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

// Closed ring (first point repeated last) -> open list of Vector2.
function openRing(ring) {
  const n = ring.length;
  const closed = n > 1 && ring[0][0] === ring[n - 1][0] && ring[0][1] === ring[n - 1][1];
  return (closed ? ring.slice(0, n - 1) : ring).map(v2);
}

// MultiPolygon -> Shapes: in each polygon the first ring is the outline, the rest are holes.
function shapesOf(multiPolygon) {
  const shapes = [];
  for (const poly of multiPolygon ?? []) {
    if (!poly.length || poly[0].length < 4) continue;
    const shape = new THREE.Shape(openRing(poly[0]));
    for (const hole of poly.slice(1)) if (hole.length >= 4) shape.holes.push(new THREE.Path(openRing(hole)));
    shapes.push(shape);
  }
  return shapes;
}

const usableBox = (b) => b.z1 > b.z0 && Math.abs(signedArea(b.corners)) > 1e-6;

function boxGeometry(box) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(box.corners.map(v2)), { depth: box.z1 - box.z0, bevelEnabled: false });
  g.translate(0, 0, box.z0);
  return g;
}

// Line through the given [x, y] points at height z; `closed` repeats the first point.
function lineGeometry(points, z, closed) {
  const pts = points.map(([x, y]) => new THREE.Vector3(x, y, z));
  if (closed) pts.push(pts[0].clone());
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const centroid = (pts, z) => new THREE.Vector3(
  pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length, z);

const sameRing = (a, b) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

// Points the auto-fit frames: the lot, the house, and the building's full requested height.
function fitPoints(geo) {
  const pts = [];
  for (const [x, y] of geo.site.lotCorners) pts.push(new THREE.Vector3(x, y, 0));
  for (const [x, y] of geo.site.house.corners) pts.push(new THREE.Vector3(x, y, 0), new THREE.Vector3(x, y, geo.site.house.height));
  for (const b of [...geo.floorBoxes, ...geo.baselineBoxes, ...geo.droppedBoxes]) {
    for (const [x, y] of b.corners) pts.push(new THREE.Vector3(x, y, b.z0), new THREE.Vector3(x, y, b.z1));
  }
  return pts;
}

function extentOf(points) {
  const box = new THREE.Box3().setFromPoints(points);
  return { center: box.getCenter(new THREE.Vector3()), size: Math.max(1, box.getSize(new THREE.Vector3()).length()) };
}

function extentChanged(prev, next) {
  if (!prev) return true;
  return Math.abs(next.size - prev.size) / prev.size > REFIT_CHANGE
    || next.center.distanceTo(prev.center) / prev.size > REFIT_CHANGE;
}

function disposeChildren(group) {
  for (const child of [...group.children]) {
    child.geometry?.dispose();
    group.remove(child);
  }
}

function inertScene() {
  return { update() {}, resetView() {}, dispose() {} };
}

export function createScene(container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    container.textContent = NO_WEBGL;
    return inertScene();
  }

  injectStyle();
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.textContent = '';
  renderer.setClearColor(0xe9ede9);
  const canvas = renderer.domElement;
  canvas.className = 'scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  // ---- Overlay: readout, legend, projected labels, Reset view ----
  const overlay = document.createElement('div');
  overlay.className = 'scene-overlay';
  const chip = (cls, text) => {
    const el = document.createElement('div');
    el.className = `scene-chip ${cls}`;
    if (text) el.textContent = text;
    return el;
  };
  const readout = chip('scene-readout');
  const legend = chip('scene-legend');
  for (const [swatch, text] of [
    // The whole shadow is drawn; the outputs count only the part off the lot.
    ['background: rgba(43,48,53,.45)', "Building's shadow now (the part off the lot is counted)"],
    [null, 'Shadow with no setback'],
    ['background: rgba(79,126,168,.22); border: 1px solid #4f7ea8', 'Removed by the setback'],
  ]) {
    const row = document.createElement('span');
    const sw = document.createElement('span');
    sw.className = swatch ? 'scene-swatch' : 'scene-swatch dashed';
    if (swatch) sw.style.cssText = swatch;
    row.append(sw, text);
    legend.append(row);
  }
  const houseLabel = chip('scene-label shade', 'in shadow');
  const droppedLabel = chip('scene-label dropped', 'too small to build');
  const northLabel = chip('scene-label north', 'N');
  houseLabel.hidden = droppedLabel.hidden = true;
  // Shown briefly when a plain wheel over the view scrolls the page instead of zooming.
  const hint = chip('scene-hint', `${IS_MAC ? '⌘' : 'Ctrl'} + scroll to zoom`);
  hint.setAttribute('aria-hidden', 'true');
  overlay.append(readout, legend, northLabel, houseLabel, droppedLabel, hint);

  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'btn scene-reset';
  resetButton.textContent = 'Reset view';
  container.append(canvas, overlay, resetButton);

  // ---- Scene, camera, lights ----
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, CAMERA_DISTANCE * 3);
  camera.up.set(0, 0, 1);
  const sunLight = new THREE.DirectionalLight(0xffffff, 2.4);
  scene.add(sunLight, new THREE.AmbientLight(0xffffff, 1.6));

  const mat = {
    ground: new THREE.MeshBasicMaterial({ color: 0xeef1ec, depthWrite: false }),
    street: new THREE.MeshBasicMaterial({ color: 0xd6d9d7, depthWrite: false }),
    lot: new THREE.LineBasicMaterial({ color: 0x4d5a55, depthWrite: false }),
    yard: new THREE.LineDashedMaterial({ color: 0x6b7a73, dashSize: 4, gapSize: 3, depthWrite: false }),
    arrow: new THREE.MeshBasicMaterial({ color: 0x1d2a2f, depthWrite: false }),
    floor: new THREE.MeshLambertMaterial({ color: 0xf3eee5, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    floorEdge: new THREE.LineBasicMaterial({ color: 0x8c857a }),
    ghost: new THREE.MeshLambertMaterial({
      color: 0x4f7ea8, transparent: true, opacity: 0.12, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    }),
    ghostEdge: new THREE.LineBasicMaterial({ color: 0x4f7ea8, transparent: true, opacity: 0.75, depthWrite: false }),
    dropped: new THREE.MeshLambertMaterial({ color: 0xd2462f, transparent: true, opacity: 0.35, depthWrite: false }),
    droppedEdge: new THREE.LineBasicMaterial({ color: 0xb2321f, transparent: true, opacity: 0.9, depthWrite: false }),
    house: new THREE.MeshLambertMaterial({ color: HOUSE_SUN, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    houseEdge: new THREE.LineBasicMaterial({ color: 0x4f4234 }),
    shadow: new THREE.MeshBasicMaterial({ color: 0x2b3035, transparent: true, opacity: 0.35, depthWrite: false }),
    baseline: new THREE.LineDashedMaterial({ color: 0x1d2a2f, dashSize: 6, gapSize: 4, depthWrite: false }),
    sun: new THREE.MeshBasicMaterial({ color: 0xf5b301 }),
  };

  // Ground: built once. The ground writes no depth, so nothing drawn on it can z-fight.
  const groundGeo = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE);
  const ground = new THREE.Mesh(groundGeo, mat.ground);
  ground.renderOrder = -4;
  const grid = new THREE.GridHelper(GRID_SIZE, GRID_SIZE / GRID_STEP, 0xd3d9d2, 0xd3d9d2);
  grid.rotation.x = Math.PI / 2; // GridHelper lies in XZ; turn it into the XY ground plane
  grid.position.z = 0.005;
  grid.material.transparent = true;
  grid.material.opacity = 0.8;
  grid.material.depthWrite = false;
  grid.renderOrder = -3;
  // North arrow: unit length along +y, scaled and placed beside the lot on each geometry change.
  const arrowGeo = new THREE.ShapeGeometry(new THREE.Shape([
    [-0.06, -0.5], [0.06, -0.5], [0.06, 0.15], [0.22, 0.15], [0, 0.5], [-0.22, 0.15], [-0.06, 0.15],
  ].map(v2)));
  const arrow = new THREE.Mesh(arrowGeo, mat.arrow);
  arrow.position.z = 0.04;
  arrow.renderOrder = -1;
  const sunGeo = new THREE.SphereGeometry(1, 20, 12);
  const sunMarker = new THREE.Mesh(sunGeo, mat.sun);
  scene.add(ground, grid, arrow, sunMarker);

  // Rebuilt groups.
  const siteGroup = new THREE.Group();     // street band, lot and yard lines (per geometry)
  const buildingGroup = new THREE.Group(); // floors, ghost, dropped floors (per geometry)
  const houseGroup = new THREE.Group();    // neighbor house (per geometry)
  const shadowGroup = new THREE.Group();   // shadow now and baseline outline (per update)
  scene.add(siteGroup, buildingGroup, houseGroup, shadowGroup);

  // ---- View state ----
  let size = { w: 0, h: 0 };
  let azimuth = DEFAULT_AZIMUTH;
  let zoom = 1;
  const target = new THREE.Vector3();
  let need = { halfW: 100, halfH: 100 }; // half extents to frame, in feet at zoom 1
  let fitPts = [];
  let fitExtent = null;
  const sunDir = new THREE.Vector3(0, 0, 1); // unit vector toward the sun
  let lastGeometry = null;
  let houseAnchor = null, droppedAnchor = null;
  const northAnchor = new THREE.Vector3();
  let disposed = false;

  // Camera axes for a compass azimuth: `back` points from the target toward the camera.
  function cameraBasis(az) {
    const a = az * Math.PI / 180, c = Math.cos(ISO_ELEVATION);
    const back = new THREE.Vector3(Math.sin(a) * c, Math.cos(a) * c, Math.sin(ISO_ELEVATION));
    const right = new THREE.Vector3(0, 0, 1).cross(back).normalize();
    const up = back.clone().cross(right).normalize();
    return { back, right, up };
  }

  // The sun marker sits along the sun's direction from the view center, kept inside the frame.
  function placeSun(basis) {
    const halfW = (camera.right - camera.left) / 2 / camera.zoom, halfH = (camera.top - camera.bottom) / 2 / camera.zoom;
    const dr = Math.abs(sunDir.dot(basis.right)), du = Math.abs(sunDir.dot(basis.up));
    const d = Math.min(dr > 1e-3 ? 0.75 * halfW / dr : Infinity, du > 1e-3 ? 0.75 * halfH / du : Infinity, CAMERA_DISTANCE / 4);
    sunMarker.position.copy(target).addScaledVector(sunDir, d);
    sunMarker.scale.setScalar(halfH * 0.03);
  }

  function applyCamera() {
    const basis = cameraBasis(azimuth);
    camera.position.copy(target).addScaledVector(basis.back, CAMERA_DISTANCE);
    camera.lookAt(target);
    const aspect = size.w && size.h ? size.w / size.h : 1;
    const half = Math.max(need.halfH, need.halfW / aspect) * FIT_MARGIN;
    camera.left = -half * aspect; camera.right = half * aspect;
    camera.top = half; camera.bottom = -half;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    placeSun(basis);
  }

  // Frame the fit points around their center, as seen from the current azimuth.
  function fit() {
    const ext = extentOf(fitPts.length ? fitPts : [new THREE.Vector3(-50, -50, 0), new THREE.Vector3(50, 50, 0)]);
    fitExtent = ext;
    target.copy(ext.center);
    const { right, up } = cameraBasis(azimuth);
    let halfW = 1, halfH = 1;
    const d = new THREE.Vector3();
    for (const p of fitPts) {
      d.subVectors(p, target);
      halfW = Math.max(halfW, Math.abs(d.dot(right)));
      halfH = Math.max(halfH, Math.abs(d.dot(up)));
    }
    need = { halfW, halfH };
    zoom = 1;
    applyCamera();
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h || (w === size.w && h === size.h && ratio === renderer.getPixelRatio())) return;
    size = { w, h };
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    applyCamera();
  }

  const projected = new THREE.Vector3();
  function placeLabel(el, anchor, show) {
    if (!show || !anchor) { el.hidden = true; return; }
    projected.copy(anchor).project(camera);
    const inView = Math.abs(projected.x) <= 1.02 && Math.abs(projected.y) <= 1.02 && projected.z <= 1;
    el.hidden = !inView;
    if (!inView) return;
    const x = (projected.x + 1) / 2 * size.w, y = (1 - projected.y) / 2 * size.h;
    el.style.transform = `translate(${x.toFixed(1)}px, ${(y - 4).toFixed(1)}px) translate(-50%, -100%)`;
  }

  let houseShaded = false;
  function render() {
    if (disposed || !size.w || !size.h) return;
    renderer.render(scene, camera);
    placeLabel(houseLabel, houseAnchor, houseShaded);
    placeLabel(droppedLabel, droppedAnchor, droppedAnchor !== null);
    placeLabel(northLabel, northAnchor, true);
  }

  // ---- Per-geometry rebuild: site lines, building, ghosts, house ----
  function addBox(group, box, faceMat, edgeMat, order) {
    if (!usableBox(box)) return;
    const g = boxGeometry(box);
    const mesh = new THREE.Mesh(g, faceMat);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat);
    mesh.renderOrder = order; edges.renderOrder = order + 1;
    group.add(mesh, edges);
  }

  function rebuildGeometry(geo) {
    const site = geo.site;
    disposeChildren(siteGroup);
    const street = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(site.streetBand.map(v2))), mat.street);
    street.position.z = 0.01; street.renderOrder = -2;
    const lot = new THREE.Line(lineGeometry(site.lotCorners, 0.03, true), mat.lot);
    lot.renderOrder = -1;
    siteGroup.add(street, lot);
    if (!sameRing(site.yardCorners, site.lotCorners) && Math.abs(signedArea(site.yardCorners)) > 1e-6) {
      const yard = new THREE.Line(lineGeometry(site.yardCorners, 0.03, true), mat.yard);
      yard.computeLineDistances(); yard.renderOrder = -1;
      siteGroup.add(yard);
    }

    disposeChildren(buildingGroup);
    for (const b of geo.floorBoxes) addBox(buildingGroup, b, mat.floor, mat.floorEdge, 0);
    for (const b of geo.droppedBoxes) addBox(buildingGroup, b, mat.dropped, mat.droppedEdge, 4);
    for (const b of geo.baselineBoxes) addBox(buildingGroup, b, mat.ghost, mat.ghostEdge, 6);

    disposeChildren(houseGroup);
    addBox(houseGroup, { corners: site.house.corners, z0: 0, z1: site.house.height }, mat.house, mat.houseEdge, 0);
    const hc = site.house.corners;
    houseAnchor = centroid(hc, site.house.height + 2);
    const top = geo.droppedBoxes.reduce((a, b) => (a && a.z1 >= b.z1 ? a : b), null);
    droppedAnchor = top ? centroid(top.corners, top.z1 + 2) : null;

    // North arrow west of everything on the ground (lot, street band, house).
    const xy = [...site.lotCorners, ...site.streetBand, ...hc];
    const minX = Math.min(...xy.map(p => p[0]));
    const minY = Math.min(...xy.map(p => p[1])), maxY = Math.max(...xy.map(p => p[1]));
    const len = Math.min(60, Math.max(24, site.lot.width * 0.3));
    arrow.scale.set(len, len, 1);
    arrow.position.set(minX - len * 0.5 - 15, (minY + maxY) / 2, 0.04);
    northAnchor.set(arrow.position.x, arrow.position.y + len * 0.5 + 2, 0);

    fitPts = fitPoints(geo);
    const extent = extentOf(fitPts);
    if (extentChanged(fitExtent, extent)) fit();
  }

  // ---- Per-update: shadow, sun, house shade ----
  function rebuildShadow(shadow) {
    disposeChildren(shadowGroup);
    const shapes = shapesOf(shadow?.now);
    if (shapes.length) {
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(shapes), mat.shadow);
      fill.position.z = SHADOW_Z; fill.renderOrder = 1;
      shadowGroup.add(fill);
    }
    for (const poly of shadow?.baselineNow ?? []) {
      for (const ring of poly) {
        if (ring.length < 4) continue;
        const line = new THREE.Line(lineGeometry(ring, BASELINE_Z, false), mat.baseline);
        line.computeLineDistances(); line.renderOrder = 2;
        shadowGroup.add(line);
      }
    }
  }

  function updateSun(sun) {
    readout.textContent = sunReadout(sun);
    const [sx, sy] = towardSun(sun.azimuthDeg);
    const alt = Math.max(0.5, sun.altitudeDeg) * Math.PI / 180;
    sunDir.set(sx * Math.cos(alt), sy * Math.cos(alt), Math.sin(alt));
    sunLight.position.copy(sunDir).multiplyScalar(1000); // the light's target stays at the origin
    placeSun(cameraBasis(azimuth));
  }

  function update(result) {
    if (disposed || !result) return;
    if (result.geometry !== lastGeometry) {
      rebuildGeometry(result.geometry);
      lastGeometry = result.geometry;
    }
    rebuildShadow(result.shadow);
    updateSun(result.sun);
    houseShaded = Boolean(result.house?.shadedNow);
    mat.house.color.setHex(houseShaded ? HOUSE_SHADE : HOUSE_SUN);
    render();
  }

  function resetView() {
    if (disposed) return;
    azimuth = DEFAULT_AZIMUTH;
    fit();
    render();
  }

  // ---- Interaction: drag rotates (azimuth only); Ctrl/⌘ + wheel and pinch zoom ----
  const pointers = new Map();
  let pinchDist = 0;
  const pinchDistance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const setZoom = (z) => {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    applyCamera();
    render();
  };

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointers.size >= 2) return;
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinchDist = pinchDistance();
    canvas.classList.add('dragging');
  }
  function onPointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) {
      if (dx === 0) return;
      azimuth = wrap360(azimuth + dx * ROTATE_DEG_PER_PX);
      applyCamera();
      render();
    } else if (pointers.size === 2) {
      const d = pinchDistance();
      if (pinchDist > 0 && d > 0) setZoom(zoom * d / pinchDist);
      pinchDist = d;
    }
  }
  function onPointerEnd(e) {
    if (!pointers.delete(e.pointerId)) return;
    pinchDist = pointers.size === 2 ? pinchDistance() : 0;
    if (pointers.size === 0) canvas.classList.remove('dragging');
  }
  // The view sits beside a long sidebar, so a plain wheel scrolls the page. Ctrl/⌘ + wheel zooms;
  // a trackpad pinch arrives as a wheel event with ctrlKey set.
  let hintTimer = null;
  function showHint() {
    hint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('show'), HINT_MS);
  }
  function onWheel(e) {
    if (!e.ctrlKey && !e.metaKey) { showHint(); return; }
    e.preventDefault(); // otherwise the browser zooms the whole page
    hint.classList.remove('show');
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    setZoom(zoom * Math.exp(-dy * 0.0015));
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('lostpointercapture', onPointerEnd);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  resetButton.addEventListener('click', resetView);

  const observer = new ResizeObserver(() => { resize(); render(); });
  observer.observe(container);
  resize();
  applyCamera();

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(hintTimer);
    observer.disconnect();
    for (const g of [siteGroup, buildingGroup, houseGroup, shadowGroup]) disposeChildren(g);
    for (const m of Object.values(mat)) m.dispose();
    groundGeo.dispose(); arrowGeo.dispose(); sunGeo.dispose(); grid.dispose();
    renderer.dispose();
    canvas.remove(); overlay.remove(); resetButton.remove();
  }

  return { update, resetView, dispose };
}

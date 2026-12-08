import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const COLORS = { green: "#3fae7a", amber: "#f2a93b", red: "#ff4d3d" };
const SLOTS = 32;
const CROWD = 90;
const FLEET = 90;
const GHOSTS = 120;
const rows = [-8, 1, 10];
const cols = [-18.6, -11.6, -4.6, 4.6, 11.6, 18.6];
// Positions are illustrative. The two spare lots become parks.
const lots = {
  "STR-1044": [3, 2], "STR-1006": [1, 1], "STR-1094": [5, 1],
  "STR-1026": [0, 0], "STR-1038": [1, 0], "STR-1074": [2, 0], "STR-1075": [3, 0], "STR-1080": [4, 0], "STR-1145": [5, 0],
  "STR-1163": [2, 1], "STR-1198": [3, 1], "STR-1229": [4, 1],
  "STR-1235": [1, 2], "STR-1253": [2, 2], "STR-1305": [4, 2], "STR-1350": [5, 2],
};
const parks = [[0, 1], [0, 2]];
const walls = ["#e8b89a", "#9fc0b4", "#e9d09a", "#b4b8d6", "#dba9a4", "#a9c79b", "#d8c3ac", "#a8c6d8"];
const coats = ["#3c6e91", "#b5566b", "#d7a13b", "#4f8a6c", "#7a5c99", "#c96f43"].map((c) => new THREE.Color(c));
const cartons = ["#f3e3c3", "#e9c98f", "#f7efe0", "#dfb98a"].map((c) => new THREE.Color(c));

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (v) => { const x = clamp(v); return x * x * x * (x * (6 * x - 15) + 10); };
const lerp = (a, b, k) => a + (b - a) * k;
const box = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
const tint = new THREE.Color();

function material(color, extra) {
  return new THREE.MeshStandardMaterial({ color, roughness: .78, metalness: 0, ...extra });
}

function sign(text, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 112;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 112);
  ctx.fillStyle = "#fff8ea"; ctx.font = "700 70px 'Space Grotesk', 'Segoe UI', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 256, 60);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

function outline() {
  // Twelve thin bars, so the missing box stays readable at any distance.
  const t = .09, parts = [];
  for (const a of [-.5, .5]) for (const b of [-.5, .5]) {
    parts.push([1 + t, t, t, 0, a, b], [t, 1 + t, t, a, 0, b], [t, t, 1 + t, a, b, 0]);
  }
  const positions = [], normals = [];
  for (const [w, h, d, x, y, z] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    positions.push(...g.attributes.position.array); normals.push(...g.attributes.normal.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return g;
}

export class Town {
  constructor(canvas, data) {
    this.data = data;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setScissorTest(true);
    this.renderer = renderer;
    this.pixelRatio = Math.min(2, devicePixelRatio);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color();
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    this.camera = new THREE.PerspectiveCamera(32, 1, .5, 400);

    this.hemisphere = new THREE.HemisphereLight("#fff3dd", "#8a7358", .7);
    this.sun = new THREE.DirectionalLight("#ffe2b8", 2.6);
    this.sun.position.set(-22, 38, 20);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -32, right: 32, top: 30, bottom: -30, near: 5, far: 100 });
    this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .04;
    this.sun.shadow.radius = 5;
    this.scene.add(this.hemisphere, this.sun);

    this.glassy = [];
    this.batches = new Map();
    this.hits = [];
    this.buildGround();
    this.buildStores();
    this.flush();
    this.layers = [new Layer(this), new Layer(this)];
  }

  add(w, h, d, x, y, z, mat, { glass = false, round = 0 } = {}) {
    if (glass && !this.glassy.includes(mat)) this.glassy.push(mat);
    if (!round) {
      // Plain boxes that share a material are drawn together.
      if (!this.batches.has(mat)) this.batches.set(mat, []);
      this.batches.get(mat).push([w, h, d, x, y + h / 2, z]);
      return;
    }
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, round), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
  }

  flush() {
    for (const [mat, list] of this.batches) {
      const mesh = new THREE.InstancedMesh(box, mat, list.length);
      list.forEach(([w, h, d, x, y, z], i) => {
        dummy.rotation.set(0, 0, 0); dummy.scale.set(w, h, d); dummy.position.set(x, y, z);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
  }

  buildGround() {
    this.tableMat = material("#c79f74", { roughness: .9 });
    const table = new THREE.Mesh(new THREE.CircleGeometry(220, 48), this.tableMat);
    table.rotation.x = -Math.PI / 2; table.position.y = -2.3; table.receiveShadow = true;
    this.scene.add(table);
    this.add(49, 1.6, 40, 0, -2.2, -2, material("#8d6a4a"), { round: .5 });
    this.add(48, .7, 39, 0, -.7, -2, material("#a9bf8f"), { round: .3 });
    const road = material("#6d6f75"), walk = material("#ddd2bf"), paint = material("#f5ecd8");
    this.add(3.2, .06, 29, 0, 0, 1.1, road);
    const dashes = [];
    for (const z of rows) {
      this.add(45, .05, 2.4, 0, 0, z + 4.1, road);
      for (const side of [-1, 1]) this.add(20.6, .12, 5.4, side * 11.9, 0, z + .1, walk);
      for (let x = -21.5; x <= 21.5; x += 2) if (Math.abs(x) > 2) dashes.push([.8, .09, x, z + 4.1]);
    }
    for (let z = -12; z < 15; z += 2) dashes.push([.09, .8, 0, z]);
    const marks = new THREE.InstancedMesh(box, paint, dashes.length);
    dashes.forEach(([w, d, x, z], i) => {
      dummy.rotation.set(0, 0, 0); dummy.scale.set(w, .08, d); dummy.position.set(x, .04, z);
      dummy.updateMatrix(); marks.setMatrixAt(i, dummy.matrix);
    });
    marks.receiveShadow = true; this.scene.add(marks);

    const trim = material("#f2a93b"), navy = material("#3f4b63"), door = material("#e8e1d2");
    this.add(17, 5, 6.4, 0, 0, -17, material("#5b6b86"), { round: .12 });
    this.add(17.6, .5, 7, 0, 5, -17, navy, { round: .12 });
    for (let x = -6; x <= 6; x += 4) {
      this.add(2.4, 2.7, .2, x, .3, -13.78, door);
      this.add(2.8, .25, .7, x, 3.2, -13.6, trim);
    }
    this.add(18, .05, 1.8, 0, 0, -12.8, road);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.75), new THREE.MeshBasicMaterial({ map: sign("WAREHOUSE", "#3f4b63") }));
    label.position.set(0, 6.4, -14.6); this.scene.add(label);
    this.add(8.2, 1.9, .2, 0, 5.45, -14.75, navy);

    const spots = [];
    for (const [c, r] of parks) for (const [dx, dz] of [[-2, -1], [1.6, -1.3], [0, .6], [-1.2, 1.6], [2.3, 1.2], [-2.6, .6]]) spots.push([cols[c] + dx, rows[r] + dz, 1.15]);
    for (let x = -22; x <= 22; x += 3.4) if (Math.abs(x) > 10) spots.push([x, -16 + Math.sin(x * 7) * 2.6, 1 + Math.sin(x * 3) * .25]);
    for (const z of rows) for (const x of [-15.1, -8.1, 8.1, 15.1]) spots.push([x, z - 1.6, .7]);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .15, .9, 6), material("#7d5a3c"), spots.length);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.85, 2), material("#ffffff"), spots.length);
    spots.forEach(([x, z, s], i) => {
      dummy.rotation.set(0, i, 0); dummy.scale.setScalar(s);
      dummy.position.set(x, .4 * s, z); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 1.45 * s, z); dummy.scale.set(s, s * 1.15, s); dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix);
      crown.setColorAt(i, tint.set(["#6fa06a", "#83b06f", "#5c9170"][i % 3]));
    });
    for (const mesh of [trunk, crown]) { mesh.castShadow = mesh.receiveShadow = true; this.scene.add(mesh); }
    for (const [c, r] of parks) this.add(5.6, .16, 4.4, cols[c], 0, rows[r], material("#93b47b"), { round: .07 });
  }

  buildStores() {
    const stores = [...new Set(this.data.shelves.map((s) => s.store))];
    this.stores = new Map();
    this.racks = [];
    const frame = material("#4b5a52"), floor = material("#f1e6d3"), dark = material("#33403b");
    const wood = material("#c99a67"), shoes = new THREE.MeshBasicMaterial({ map: sign("SHOES", "#c8643f") });
    const hitMat = new THREE.MeshBasicMaterial();
    const wallMats = walls.map((c) => material(c, { transparent: true }));
    const roofMats = ["#8c5a4a", "#4f6673", "#7a6a53"].map((c) => material(c, { transparent: true }));
    const bars = [];
    stores.forEach((id, i) => {
      const [c, r] = lots[id];
      const x = cols[c], z = rows[r];
      const mat = wallMats[i % walls.length], roof = roofMats[i % 3];
      this.add(6, .16, 4.4, x, .05, z, floor, { round: .06 });
      this.add(6, 3.1, .22, x, .2, z - 2.1, mat, { glass: true });
      for (const side of [-1, 1]) {
        this.add(.22, 3.1, 2.4, x + side * 2.9, .2, z - 1, mat, { glass: true });
        this.add(.22, 1.1, 2, x + side * 2.9, .2, z + 1.2, mat, { glass: true });
      }
      this.add(6.3, .2, .9, x, 3.3, z - 1.8, roof, { glass: true });
      this.add(4.4, .95, .16, x, 3.5, z - 1.5, dark);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(4.2, .88), new THREE.MeshBasicMaterial({ map: sign(id, "#33403b") }));
      label.position.set(x, 3.97, z - 1.41); this.scene.add(label);
      this.add(1, .8, .6, x + 2.1, .2, z + 1.2, wood, { round: .06 });
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .33), shoes);
      poster.position.set(x + (id === "STR-1044" ? 1.6 : 0), 2.5, z - 1.97); this.scene.add(poster);
      this.stores.set(id, { id, x, z, lane: i });

      const shelves = this.data.shelves.filter((s) => s.store === id);
      shelves.forEach((shelf, n) => {
        const rx = x + (n - (shelves.length - 1) / 2) * 1.42 - (shelves.length < 4 ? .25 : 0), rz = z - .75;
        for (const side of [-.67, .67]) bars.push([.06, 2.6, .62, rx + side, 1.5, rz]);
        for (let tier = 0; tier < 5; tier += 1) bars.push([1.34, .05, .62, rx, .27 + tier * .62, rz]);
        const hit = new THREE.Mesh(box, hitMat);
        hit.scale.set(1.4, 2.8, 1.2); hit.position.set(rx, 1.5, rz); hit.visible = false;
        hit.updateMatrixWorld();
        this.hits.push(hit);
        this.racks.push({ shelf, store: id, x: rx, z: rz, hit });
      });
    });
    const racks = new THREE.InstancedMesh(box, frame, bars.length);
    bars.forEach(([w, h, d, x, y, z], i) => {
      dummy.rotation.set(0, 0, 0); dummy.scale.set(w, h, d); dummy.position.set(x, y, z);
      dummy.updateMatrix(); racks.setMatrixAt(i, dummy.matrix);
    });
    racks.castShadow = racks.receiveShadow = true; this.scene.add(racks);
    const order = new Map(this.data.shelves.map((s, i) => [s.id, i]));
    this.racks.sort((a, b) => order.get(a.shelf.id) - order.get(b.shelf.id));
    this.racks.forEach((rack, i) => { rack.hit.userData.index = i; });
  }

  route(store) {
    const start = -6 + (store.lane % 4) * 4;
    const street = store.z + 4.1 + (store.x > 0 ? -.55 : .55);
    return [[start, -13.2], [start, -12.4], [.75, -12.4], [.75, street], [store.x - 1.2, street]];
  }

  pick(nx, ny) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    return ray.intersectObjects(this.hits, false)[0]?.object.userData.index ?? null;
  }

  resize(width, height) {
    this.width = width; this.height = height;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  mood(dusk) {
    this.scene.background.set("#ead9be").lerp(tint.set("#3c3a55"), dusk);
    this.tableMat.color.set("#d9b88e").lerp(tint.set("#6b5a66"), dusk);
    this.sun.color.set("#ffe2b8").lerp(tint.set("#ff9d73"), dusk);
    this.sun.intensity = lerp(2.5, 1.25, dusk);
    this.hemisphere.color.set("#fff3dd").lerp(tint.set("#8f93d6"), dusk);
    this.hemisphere.intensity = lerp(.75, .9, dusk);
    this.scene.environmentIntensity = lerp(.35, .14, dusk);
    this.renderer.toneMappingExposure = lerp(1.02, 1.1, dusk);
  }

  setGlass(k) {
    for (const mat of this.glassy) { mat.opacity = 1 - .84 * k; mat.depthWrite = k < .5; }
  }

  // parts: [{ layer, share, dusk }], drawn left to right, or top to bottom on tall screens
  draw(parts) {
    const { width, height, renderer } = this;
    const tall = height > width;
    const full = tall ? height : width;
    let offset = 0;
    for (const { layer, share, dusk } of parts) {
      const size = share * full;
      if (size >= 1) {
        for (const other of this.layers) other.group.visible = other === layer;
        this.mood(dusk);
        const shift = offset + size / 2 - full / 2;
        if (tall) {
          renderer.setViewport(0, -shift, width, height);
          renderer.setScissor(0, height - offset - size, width, size);
        } else {
          renderer.setViewport(shift, 0, width, height);
          renderer.setScissor(offset, 0, size, height);
        }
        renderer.render(this.scene, this.camera);
      }
      offset += size;
    }
  }
}

function along(path, k) {
  let total = 0;
  const lengths = path.slice(1).map((p, i) => { const l = Math.hypot(p[0] - path[i][0], p[1] - path[i][1]); total += l; return l; });
  let left = clamp(k) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] ? Math.min(1, left / lengths[i]) : 0, a = path[i], b = path[i + 1];
      return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), Math.atan2(b[0] - a[0], b[1] - a[1])];
    }
    left -= lengths[i];
  }
  return [0, 0, 0];
}

// Everything that changes with time. Each frame is a pure function of the week, so playback can scrub and rewind.
class Layer {
  constructor(town) {
    this.town = town;
    this.group = new THREE.Group();
    town.scene.add(this.group);
    const make = (geometry, mat, count, shadow = true) => {
      const mesh = new THREE.InstancedMesh(geometry, mat, count);
      mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      mesh.setColorAt(0, tint.set("#ffffff"));
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    const white = () => material("#ffffff");
    const n = town.racks.length;
    this.boxes = make(new THREE.BoxGeometry(.29, .2, .5), white(), n * SLOTS);
    this.lids = make(new THREE.BoxGeometry(.305, .06, .515), white(), n * SLOTS, false);
    this.bodies = make(new THREE.CapsuleGeometry(.2, .52, 4, 10), white(), CROWD);
    this.heads = make(new THREE.SphereGeometry(.18, 14, 10), white(), CROWD);
    this.legs = make(new THREE.CapsuleGeometry(.075, .32, 2, 6), white(), CROWD * 2);
    this.carry = make(new THREE.BoxGeometry(.32, .22, .5), white(), CROWD);
    this.cargo = make(new RoundedBoxGeometry(1.1, 1.15, 1.8, 2, .08), white(), FLEET);
    this.cabs = make(new RoundedBoxGeometry(1.02, .85, .75, 2, .12), white(), FLEET);
    this.wheels = make(new THREE.CylinderGeometry(.22, .22, 1.2, 12).rotateZ(Math.PI / 2), white(), FLEET * 2);
    this.ghosts = make(outline(), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), GHOSTS, false);
    this.lamps = make(new THREE.SphereGeometry(.11, 12, 10), new THREE.MeshBasicMaterial({ toneMapped: false }), n, false);
    this.beams = make(new THREE.CylinderGeometry(.42, .42, 1, 20, 1, true),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), n, false);
  }

  setRun(run) {
    if (this.run === run) return;
    this.run = run;
    this.visits = [];
    this.shelves = run.shelves.map((result, index) => ({ ...result, index, rack: this.town.racks[index] }));
    for (const s of this.shelves) {
      s.weeks.forEach((week, w) => {
        for (let j = 0; j < week.demand; j += 1) {
          this.visits.push({ at: w + .38 + .58 * (j + .5) / week.demand, got: j < week.served, rack: s.rack, shelf: s.index,
            side: (s.index + j + w) % 2 ? 1 : -1, coat: (s.index * 3 + j + w * 5) % coats.length });
        }
      });
    }
    this.visits.sort((a, b) => a.at - b.at);
    const perStore = new Map();
    for (const visit of this.visits) if (!visit.got) {
      visit.ghost = perStore.get(visit.rack.store) ?? 0;
      perStore.set(visit.rack.store, visit.ghost + 1);
    }
    const trips = new Map();
    for (const s of this.shelves) for (const o of s.orders) {
      trips.set(`${s.rack.store}|${o.placed}|${o.due}`, { store: this.town.stores.get(s.rack.store), ...o });
    }
    this.trips = [...trips.values()].map((trip) => ({ ...trip, path: this.town.route(trip.store) }));
  }

  missedBy(w) {
    let count = 0;
    for (const visit of this.visits) { if (visit.at > w) break; if (!visit.got) count += 1; }
    return count;
  }

  stockAt(s, w) {
    const i = Math.min(s.weeks.length - 1, Math.floor(w));
    const f = w >= s.weeks.length ? 1 : w - i;
    const week = s.weeks[i];
    let stock = week.opening + week.received * clamp((f - .2) / .15);
    for (let j = 0; j < week.served; j += 1) if (f >= .38 + .58 * (j + .5) / week.demand) stock -= 1;
    return stock;
  }

  // pace = weeks per second of screen time, so people and boxes move at a readable speed
  update(w, pace, { reveal = 0, time = 0, settle = 0, linger = 0 } = {}) {
    const set = (mesh, color) => {
      if (mesh.count * 16 >= mesh.instanceMatrix.array.length) return;
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.setColorAt(mesh.count, color);
      mesh.count += 1;
    };
    for (const mesh of this.group.children) mesh.count = 0;

    const hurt = new Set();
    for (const visit of this.visits) { if (visit.at > w) break; if (!visit.got) hurt.add(visit.shelf); }

    for (const s of this.shelves) {
      const { x, z } = s.rack;
      const stock = this.stockAt(s, w);
      dummy.rotation.set(0, 0, 0);
      const lid = s.shelf.sku.startsWith("PROD-14") ? "#c8643f" : "#3d7f8c";
      for (let k = 0; k < Math.min(SLOTS, Math.ceil(stock)); k += 1) {
        const tier = [2, 1, 0, 3][Math.floor(k / 8)], col = k % 4, up = Math.floor((k % 8) / 4);
        const size = clamp(stock - k);
        dummy.position.set(x - .48 + col * .32, .4 + tier * .62 + up * .25 + (1 - size) * .5, z + .05);
        dummy.scale.setScalar(Math.max(.01, size));
        set(this.boxes, cartons[(k + s.index) % cartons.length]);
        dummy.position.y += .085 * size;
        set(this.lids, tint.set(lid));
      }
      const bad = hurt.has(s.index);
      dummy.scale.setScalar(bad ? 1.25 + .25 * Math.sin(time * 5) : 1);
      dummy.position.set(x, 3.02, z + .2);
      set(this.lamps, tint.set(bad ? COLORS.red : stock < .5 ? COLORS.amber : COLORS.green));
      if (reveal > 0) {
        const red = s.missed > 0;
        const tall = red ? 4 + s.missed * .65 : 3.2;
        const grow = ease(reveal * 1.6 - (red ? .6 : (s.index % 8) / 13));
        const wide = red ? 1.35 : .8;
        dummy.scale.set(wide, Math.max(.01, tall * grow), wide);
        dummy.position.set(x, .2 + tall * grow / 2, z);
        if (grow > 0) set(this.beams, tint.set(red ? COLORS.red : COLORS.green));
      }
    }

    const stay = clamp(2.6 * pace, .08, 1.3);
    for (const v of this.visits) {
      const u = (w - v.at) / stay;
      if (!v.got && w >= v.at) {
        const age = clamp((w + settle - v.at) / Math.max(.02, linger, pace * 2.2));
        const store = this.town.stores.get(v.rack.store);
        const rise = ease(age * 1.9 - .9), pop = Math.min(1, age * 10);
        const tx = store.x + (v.ghost % 3 - 1) * .95, ty = 5.2 + Math.floor(v.ghost / 3) * .72 + Math.sin(time * 1.6 + v.ghost) * .05;
        dummy.position.set(lerp(v.rack.x, tx, rise), lerp(1.55, ty, rise), lerp(v.rack.z + .5, store.z - .6, rise));
        dummy.rotation.set(0, rise * Math.PI * 2, 0);
        const size = lerp(1.2, 1.55, rise) * pop;
        dummy.scale.set(.5 * size, .32 * size, .7 * size);
        set(this.ghosts, tint.set(COLORS.red));
      }
      if (u < -.5 || u > .5 || w >= this.run.count) continue;
      const spot = (v.coat % 3 - 1) * .4;
      const door = [v.rack.x + v.side * 2.6, v.rack.z + 3.5], front = [v.rack.x + spot, v.rack.z + .95 + (v.coat % 2) * .35], exit = [v.rack.x - v.side * 2.6, v.rack.z + 3.5];
      const entering = u < 0, k = entering ? ease((u + .5) / .36) : ease((u - .14) / .36);
      const [a, b] = entering ? [door, front] : [front, exit];
      const px = lerp(a[0], b[0], k), pz = lerp(a[1], b[1], k);
      const walking = k > .02 && k < .98;
      const step = walking ? Math.sin(time * 13 + v.at * 40) : 0;
      let face = walking || (!entering && u > .14) ? Math.atan2(b[0] - a[0], b[1] - a[1]) : Math.PI;
      if (!v.got && !walking && u > 0 && u < .14) face += Math.sin(u / .14 * Math.PI * 4) * .45;
      dummy.rotation.set(0, face, 0);
      dummy.scale.setScalar(Math.max(.01, clamp(Math.min(u + .5, .5 - u) / .05)));
      const lift = .2 + Math.abs(step) * .05;
      dummy.position.set(px, lift + .88, pz); set(this.bodies, coats[v.coat]);
      dummy.position.y = lift + 1.48; set(this.heads, tint.set(["#e8bd96", "#a87551", "#d69e70"][v.coat % 3]));
      for (const side of [-1, 1]) {
        dummy.position.set(px + Math.cos(face) * .09 * side + Math.sin(face) * step * .13 * side, .46, pz - Math.sin(face) * .09 * side + Math.cos(face) * step * .13 * side);
        set(this.legs, tint.set("#39424e"));
      }
      if (v.got && u > 0) {
        dummy.position.set(px + Math.sin(face) * .33, lift + .85, pz + Math.cos(face) * .33);
        set(this.carry, cartons[v.coat % cartons.length]);
      }
    }

    dummy.scale.setScalar(1);
    for (const trip of this.trips) {
      const delayed = trip.due - trip.placed > 1;
      const lag = trip.store.lane * 7 % 16 / 16;
      const start = trip.placed + .05 + lag * .4, arrive = trip.due + .2;
      let k, stuck = false, back = false;
      if (w < start || w > trip.due + .95 || w >= this.run.count) continue;
      if (w > trip.due + .4) { k = 1 - ease((w - trip.due - .4 - lag * .1) / .45); back = true; }
      else if (!delayed) k = clamp((w - start) / (arrive - start));
      else {
        const hold = .16 + lag * .6;
        const first = ease((w - start) / .6), second = ease((w - (arrive - .6)) / .6);
        k = hold * first + (1 - hold) * second;
        stuck = first >= 1 && second <= 0;
      }
      let [x, z, face] = along(trip.path, k);
      if (back) face += Math.PI;
      dummy.rotation.set(0, face, 0);
      const fx = Math.sin(face), fz = Math.cos(face);
      const color = stuck ? (Math.sin(time * 6 + trip.store.lane) > 0 ? COLORS.red : "#b4552f") : back ? "#d9d4c8" : COLORS.amber;
      dummy.position.set(x - fx * .35, 1, z - fz * .35); set(this.cargo, tint.set(color));
      dummy.position.set(x + fx * .98, .78, z + fz * .98); set(this.cabs, tint.set("#fff6e6"));
      for (const o of [-.85, .85]) { dummy.position.set(x + fx * o, .26, z + fz * o); set(this.wheels, tint.set("#2c2e33")); }
    }

    for (const mesh of this.group.children) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
}

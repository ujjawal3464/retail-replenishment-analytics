import { timing } from "./sim-model.mjs";

const WIDTH = 1000;
const HEIGHT = 490;
const wall = ["#f5f8ee", "#bbcec1", "#d9e5d8"];
const rack = ["#447b68", "#153d34", "#215847"];
const goods = ["#e9edb5", "#a8ba60", "#c3d683"];
const kraft = ["#f9da8e", "#be873a", "#deb263"];
const worker = ["#c46135", "#813a22", "#203849", "#d9a072", "#274332"];
const people = [
  ["#4f769b", "#335572", "#263845", "#ddad86", "#45362c"],
  ["#a9516a", "#723449", "#233c3e", "#a97953", "#2e2825"],
  ["#cca64e", "#896429", "#284941", "#e0a976", "#4f352d"],
  ["#53796d", "#315849", "#2c3548", "#b67f56", "#3a292a"],
];
const p = (x, y, z = 0) => [472 + (x - y) * 54, 137 + (x + y) * 24 - z];
const clamp = (value) => Math.min(1, Math.max(0, value));
const lerp = (start, end, amount) => start + (end - start) * clamp(amount);
const between = (start, end, amount) => start.map((value, i) => lerp(value, end[i], amount));
const ease = (value) => 1 - (1 - clamp(value)) ** 3;

function polygon(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, [x1, y1], [x2, y2], color, size = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.stroke();
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx, text, [x, y], size, color, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = "700 " + size + "px DM Sans, Segoe UI, sans-serif";
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function box(ctx, x, y, w, d, z, h, [top, side, front]) {
  const a = p(x, y, z + h);
  const b = p(x + w, y, z + h);
  const c = p(x + w, y + d, z + h);
  const e = p(x, y + d, z + h);
  const bottom = p(x + w, y + d, z);
  polygon(ctx, [e, c, bottom, p(x, y + d, z)], front);
  polygon(ctx, [b, c, bottom, p(x + w, y, z)], side);
  polygon(ctx, [a, b, c, e], top);
}

function carton(ctx, x, y, z, scale = 1, colors = goods) {
  const w = .47 * scale, d = .44 * scale, h = 17 * scale;
  box(ctx, x, y, w, d, z, h, colors);
  line(ctx, p(x + w * .5, y, z + h), p(x + w * .5, y + d, z + h), "#798e4a", 1);
  line(ctx, p(x + w * .5, y + d, z + h), p(x + w * .5, y + d, z + h * .72), "#87974e");
  line(ctx, p(x + w * .11, y + d, z + h * .33), p(x + w * .32, y + d, z + h * .33), "#788d4a", 1.1);
}

function backdrop(ctx) {
  ctx.fillStyle = "#deeadf";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#68877632";
  for (let y = 9; y < HEIGHT; y += 15) {
    for (let x = 4; x < WIDTH; x += 15) ctx.fillRect(x, y, 1, 1);
  }

  box(ctx, -2.25, 4.25, 5.41, 2.84, -12, 13, ["#a4b8a7", "#788e7f", "#90a796"]);
  for (let x = -1.9; x < 2.7; x += .65) line(ctx, p(x, 6.85, 2), p(x + .35, 6.85, 2), "#e7ecd3", 3);
  line(ctx, p(-1.85, 4.65, 2), p(2.47, 4.65, 2), "#e9d799", 3.4);
  box(ctx, .03, .04, 8.34, 5.37, -14, 20, ["#efeada", "#a3ad97", "#b9c3aa"]);
  for (let x = .4; x < 8.2; x += .62) line(ctx, p(x, .04, 6), p(x, 5.41, 6), "#d9d9c5");
  for (let y = .1; y < 5.4; y += .62) line(ctx, p(.03, y, 6), p(8.36, y, 6), "#d9d9c5");
  box(ctx, 6.39, 4.41, 1.98, .97, 6, 1, ["#adbd9c", "#93a887", "#9eae91"]);
  for (let x = 6.52; x < 8.3; x += .22) line(ctx, p(x, 4.43, 8), p(x, 5.35, 8), "#bdc9af", 1.3);

  box(ctx, .03, .02, 8.34, .14, 6, 112, wall);
  box(ctx, .03, .06, .13, 3.55, 6, 112, ["#dae5d7", "#9eb5a4", "#c6d6c9"]);
  box(ctx, .04, .17, 8.3, .07, 23, 8, ["#719887", "#4c7163", "#638777"]);
  for (const x of [.61, 2.14, 6.52]) {
    box(ctx, x, .17, 1.14, .02, 60, 42, ["#c9ded2", "#aae1d7", "#c7ddd6"]);
    box(ctx, x + .545, .2, .055, .03, 60, 42, wall);
    line(ctx, p(x + .03, .23, 61), p(x + 1.17, .23, 85), "#edf5ed", 1.8);
    box(ctx, x - .04, .16, 1.23, .19, 57, 3, wall);
  }
  box(ctx, .04, 3.66, .46, 1.37, 6, 7, ["#ddc785", "#766a4e", "#aa9769"]);
  label(ctx, "RECEIVING", [177, 286], 11, "#355746", .415);
}

function fixtures(ctx) {
  box(ctx, .36, 1.07, 1.82, .72, 6, 36, ["#cfddc8", "#768e79", "#98af95"]);
  for (let i = 0; i < 3; i += 1) line(ctx, p(.43, 1.8, 15 + i * 8), p(2.1, 1.8, 15 + i * 8), "#688775");
  carton(ctx, .52, 1.16, 43, .75, kraft);
  carton(ctx, .97, 1.35, 43, .73, kraft);
  box(ctx, 7.31, .53, .43, .51, 6, 21, ["#ddab7a", "#8f684a", "#b48660"]);
  const [x, y] = p(7.52, .78, 29);
  oval(ctx, x - 5, y - 7, 8, 13, "#4d8066");
  oval(ctx, x + 4, y - 4, 7, 9, "#629874");
  oval(ctx, x + 10, y - 12, 4.5, 9, "#37654f");
}

function slot(index) {
  return [3.98 + (index % 4) * .52, 1.82, index < 4 ? 18 : 51];
}

function drawShelf(ctx, state) {
  const x = 3.79, y = 1.56;
  box(ctx, x, y, 2.5, .07, 6, 86, rack);
  box(ctx, x, y, .09, .81, 6, 86, rack);
  box(ctx, x + 2.41, y, .09, .81, 6, 86, rack);
  for (const tier of [0, 1]) {
    box(ctx, x, y, 2.5, .81, 12 + 33 * tier, 5, rack);
    for (let index = tier * 4; index < tier * 4 + 4; index += 1) {
      const [sx, sy, z] = slot(index);
      line(ctx, p(sx, sy + .51, z - 1), p(sx + .47, sy + .51, z - 1), "#bad0bd", 1.5);
      if (index < state.onHand) carton(ctx, sx, sy, z, 1, index % 3 ? goods : ["#f2e4b0", "#bb9e58", "#d8c07a"]);
    }
  }
  box(ctx, x - .08, y - .03, 2.66, .93, 88, 9, rack);
  label(ctx, "RETAIL SHELF", p(x + .42, y + .88, 91), 9, "#eef1da", .415);
  const low = state.onHand <= state.settings.threshold;
  const [lx, ly] = p(x + .19, y + .18, 104);
  if (low && state.sold) oval(ctx, lx, ly, 10, 6, "#ffe48190");
  box(ctx, x + .09, y + .09, .18, .18, 97, 8, low ? ["#ffe688", "#cc7430", "#f2ae50"] : goods);
}

function checkout(ctx, state) {
  box(ctx, 6.36, 3.76, 1.38, .47, 6, 29, ["#ededda", "#2b6857", "#3c785e"]);
  box(ctx, 6.3, 3.69, 1.5, .61, 34, 5, ["#e7e8d2", "#91a18c", "#a7b7a0"]);
  box(ctx, 6.92, 3.78, .26, .2, 40, 13, ["#9fb6ab", "#234d47", "#32765e"]);
  box(ctx, 6.97, 4.02, .29, .17, 39, 2, ["#205745", "#173c2d", "#173c2d"]);
  if (state.shoppers.some((person) => person.outcome === "bought" && state.time - person.checkoutAt < .48)) {
    const [x, y] = p(7.1, 4.08, 44);
    oval(ctx, x, y, 11, 4.2, "#d6ff80");
  }
  label(ctx, "CHECKOUT", p(6.54, 4.27, 22), 9, "#e3eee2", .415);
}

function truck(ctx, x, y, remaining, parked) {
  const white = ["#faf5d9", "#b9c4a4", "#d6ddbc"];
  const body = ["#68a98a", "#276450", "#438871"];
  const [tx, ty] = p(x + 1.19, y + .51);
  oval(ctx, tx + 1, ty + 13, 81, 21, "#22443829");
  box(ctx, x + .05, y + .04, 2.49, .92, 10, 8, rack);
  for (const axle of [.37, 2.01]) {
    const [wx, wy] = p(x + axle, y + .92, 9);
    oval(ctx, wx, wy, 10.5, 12.2, "#1b3b36");
    oval(ctx, wx - 1, wy - .2, 4.8, 5.4, "#9cb0a6");
  }
  box(ctx, x, y, .76, .93, 18, 22, body);
  box(ctx, x + .26, y, .48, .93, 39, 18, body);
  polygon(ctx, [p(x + .30, y + .934, 53), p(x + .65, y + .934, 53),
    p(x + .65, y + .934, 43), p(x + .22, y + .934, 43)], "#b9dad5");
  box(ctx, x + .12, y + .92, .14, .04, 22, 4, ["#ffdfa3", "#dcb775", "#ffdfa3"]);
  box(ctx, x + .8, y, 1.75, .94, 18, 45, white);
  if (parked && remaining > 0) {
    box(ctx, x + 2.54, y + .07, .02, .79, 20, 39, rack);
    for (let i = 0; i < Math.min(4, remaining); i += 1) {
      box(ctx, x + 2.55, y + .13 + (i % 2) * .29, .13, .24, 21 + Math.floor(i / 2) * 10, 9, kraft);
    }
  }
  label(ctx, "RESTOCK", p(x + 1.14, y + .951, 45), 11, "#235140", .415);
}

function carried(ctx, x, y, colors) {
  polygon(ctx, [[x - 6, y - 13], [x + 5, y - 16], [x + 14, y - 12], [x + 3, y - 8]], colors[0]);
  polygon(ctx, [[x + 3, y - 8], [x + 14, y - 12], [x + 14, y - 2], [x + 3, y + 2]], colors[1]);
  polygon(ctx, [[x - 6, y - 13], [x + 3, y - 8], [x + 3, y + 2], [x - 6, y - 3]], colors[2]);
  line(ctx, [x - 1, y - 14], [x + 8, y - 10], "#7a8951");
}

function drawPerson(ctx, pose, colors, phase, cap = false) {
  const [jacket, shade, pants, skin, hair] = colors;
  const [x, y] = p(...pose.position, 6);
  oval(ctx, x + 1, y + 1, 13, 4.8, "#2343372b");
  ctx.save();
  ctx.translate(x, y - Math.abs(phase) * 1.25);
  ctx.scale(pose.facing, 1);
  ctx.lineCap = "round";
  const step = phase * 4;
  line(ctx, [-4, -19], [-5 + step, -2], pants, 4.3);
  line(ctx, [4, -19], [5 - step, -2], pants, 4.3);
  line(ctx, [-5 + step, -1.5], [-2 + step, -1.5], "#142d2d", 3);
  line(ctx, [5 - step, -1.5], [8 - step, -1.5], "#142d2d", 3);
  polygon(ctx, [[-8, -40], [-5, -43], [5, -43], [8, -39], [7, -19], [-6, -19]], jacket);
  line(ctx, [-7, -37], [-9 - step * .35, -24], shade, 4);
  line(ctx, [7, -37], [11, pose.hand ? -27 : -24 + step * .4], jacket, 4);
  oval(ctx, 11, pose.hand ? -26 : -22 + step * .4, 2.4, 2.7, skin);
  oval(ctx, 0, -49, 6.6, 7.2, skin);
  oval(ctx, -.9, -53.8, 6.2, 3.7, hair);
  oval(ctx, 2.2, -49.5, .75, .85, "#2e342c");
  if (cap) line(ctx, [1, -53], [8, -53], hair, 2.8);
  if (pose.hand) carried(ctx, 9, -21, pose.hand);
  if (pose.units === 2) carried(ctx, 8, -30, pose.hand);
  ctx.restore();
}

const dock = [1.92, 5.26];
const rackFront = [4.13, 2.55];
const entrance = [8.35, 5.24];
const register = [7.55, 4.49];

function shopperPose(person, time, reduced) {
  const elapsed = time - person.started;
  const shelf = [5.12 + (person.id % 2) * .15, 2.45];
  if (elapsed < timing.pickup) {
    const waypoint = [6.02, 3.82 + (person.id % 3) * .12];
    const position = reduced ? shelf : elapsed < .72 ? between(entrance, waypoint, elapsed / .72)
      : between(waypoint, shelf, (elapsed - .72) / (timing.pickup - .72));
    return { position, facing: -1, hand: null };
  }
  const hasItem = person.outcome === "bought" || person.outcome === "holding";
  const destination = hasItem ? register : [7.25, 4.82];
  const position = elapsed < 2.24 ? (reduced ? destination : between(shelf, destination, (elapsed - timing.pickup) / 1.04))
    : (reduced ? entrance : between(destination, entrance, (elapsed - 2.24) / (timing.visit - 2.24)));
  const hasProduct = hasItem && (reduced || elapsed > timing.pickup + .34);
  return { position, facing: 1, hand: hasProduct ? goods : null };
}

function workerPose(delivery, time, reduced) {
  if (!delivery) return { position: [2.27, 4.7], facing: -1, hand: null };
  const elapsed = time - delivery.started;
  const firstTrip = elapsed < timing.firstDrop;
  const cycle = Math.max(0, elapsed - timing.firstDrop) % timing.batch;
  const finished = !delivery.order.remaining;
  const carrying = firstTrip ? elapsed >= timing.truckParking : !finished && cycle > .42;
  const progress = firstTrip ? (elapsed - timing.truckParking) / (timing.firstDrop - timing.truckParking)
    : (cycle - .42) / (timing.batch - .42);
  if (carrying) return { position: reduced ? rackFront : between(dock, rackFront, progress),
    facing: 1, hand: kraft, units: Math.min(2, delivery.order.remaining) };
  const returning = finished ? (time - delivery.parkedUntil + .2) / .65 : cycle / .42;
  return { position: firstTrip || reduced ? dock : between(rackFront, dock, returning), facing: -1, hand: null };
}

function productInMotion(ctx, shopper, pose, time) {
  const elapsed = time - shopper.pickAt;
  if (shopper.outcome !== "holding" || elapsed < 0 || elapsed > .34) return;
  const [tx, ty] = p(...pose.position, 6);
  const [x, y] = between(p(...slot(shopper.pickedFrom)), [tx + 11, ty - 20], elapsed / .34);
  carried(ctx, x, y - Math.sin(elapsed / .34 * Math.PI) * 7, goods);
}

function reorderSignal(ctx, state, reduced) {
  if (state.lastOrderAt === null || state.time - state.lastOrderAt > 1.38) return;
  const start = p(4.05, 1.7, 104);
  const end = p(1.61, 4.66, 49);
  const [x, y] = reduced ? end : between(start, end, ease((state.time - state.lastOrderAt) / 1.15));
  ctx.save();
  ctx.setLineDash([3, 6]);
  line(ctx, start, [x, y], "#cc8c3d", 1.5);
  ctx.restore();
  ctx.fillStyle = "#f7dd9a";
  ctx.strokeStyle = "#895423";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 7, 21, 15, 2);
  ctx.fill();
  ctx.stroke();
  line(ctx, [x - 5, y - 2], [x + 6, y - 2], "#895423");
  line(ctx, [x - 5, y + 2], [x + 3, y + 2], "#895423");
}

export function createScene(canvas) {
  const background = document.createElement("canvas");
  background.width = WIDTH * 2;
  background.height = HEIGHT * 2;
  const flat = background.getContext("2d");
  flat.scale(2, 2);
  backdrop(flat);
  const ctx = canvas.getContext("2d");
  return (state, reduced) => {
    const width = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
    if (!width) return;
    const height = Math.round(width * HEIGHT / WIDTH);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
    ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
    const objects = [
      { depth: 2.87, draw: () => fixtures(ctx) },
      { depth: 6.26, draw: () => drawShelf(ctx, state) },
      { depth: 10.82, draw: () => checkout(ctx, state) },
    ];
    const delivery = state.delivery;
    if (delivery) {
      const elapsed = state.time - delivery.started;
      const parking = elapsed < timing.truckParking;
      const leaving = state.time >= delivery.parkedUntil;
      const x = reduced ? -.24 : parking ? lerp(-5.7, -.24, ease(elapsed / timing.truckParking))
        : leaving ? lerp(-.24, -5.7, clamp((state.time - delivery.parkedUntil) / timing.exit) ** 1.45) : -.24;
      objects.push({ depth: x + 7.01, draw: () => truck(ctx, x, 5.51, delivery.order.remaining, !parking && !leaving) });
    }
    const associate = workerPose(delivery, state.time, reduced);
    objects.push({ depth: associate.position[0] + associate.position[1],
      draw: () => drawPerson(ctx, associate, worker, reduced || !delivery ? 0 : Math.sin(state.time * 16), true) });
    for (const shopper of state.shoppers) {
      const pose = shopperPose(shopper, state.time, reduced);
      objects.push({ depth: pose.position[0] + pose.position[1], draw: () => {
        drawPerson(ctx, pose, people[shopper.id % people.length], reduced ? 0 : Math.sin(state.time * 16 + shopper.id));
        if (!reduced) productInMotion(ctx, shopper, pose, state.time);
      } });
    }
    objects.sort((first, second) => first.depth - second.depth).forEach((object) => object.draw());
    reorderSignal(ctx, state, reduced);
  };
}

// The narrated film: six chapters, one entry per spoken line.
export const CHAPTERS = ["Problem", "Method", "Test", "Impact", "Meaning", "Decision"];

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const x = clamp(v); return x * x * x * (x * (6 * x - 15) + 10); };
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// The one worked example: STR-1094, test week 4, with late deliveries. tests/test_story.mjs checks it.
export const EXAMPLE = { id: "STR-1094/PROD-100804", week: 3, target: 7, shelf: 2, coming: 2, order: 3 };

const LINES = [
  ["p1", 0, "A customer walks in for a pair of shoes."],
  ["p2", 0, "The shelf is empty, so they leave."],
  ["p3", 0, "The store could order more, but every extra box ties up money."],
  ["p4", 0, "Order too little and you lose the sale."],
  ["p5", 0, "Order too much and you’re left with stock."],
  ["p6", 0, "And if the truck comes a week late, even a good plan can fail."],
  ["q1", 1, "So I asked: how much should each store order every week, to fill 95 of every 100 sales with the least stock?"],
  ["q2", 1, "My method is simple. Set a target that covers expected sales until the next order can arrive, plus a safety cushion."],
  ["q3", 1, "Subtract what’s on the shelf and what’s already on the way."],
  ["q4", 1, "Order the rest."],
  ["r1", 2, "I compared two ways to set that target."],
  ["r2", 2, "One holds steady. The other follows last week’s sales."],
  ["r3", 2, "I tuned both on past weeks, locked them, then ran them on eleven weeks they had never seen."],
  ["i0", 3, "", 6],
  ["i1", 3, "The steady target missed 8 of 132 sales."],
  ["i2", 3, "Following last week’s sales missed 10, and held 5 percent more stock."],
  ["i3", 3, "Then I made every delivery a week late."],
  ["i4", 3, "", 6],
  ["i5", 3, "With the steady target, misses jumped from 8 to 17."],
  ["i6", 3, "When I planned for the delay, they fell to 13."],
  ["m1", 4, "How do I read that? Two sales is too close to call a winner. The delay matters far more."],
  ["m2", 4, "And every miss came from three shelves, selling two to four times faster than planned."],
  ["m3", 4, "I could add two weeks of stock everywhere. That cuts 17 misses to 9, but takes 17 percent more stock."],
  ["m4", 4, "I could add it only where shelves ran out before. That wouldn’t have saved a single sale, because in winter it was different shelves."],
  ["d1", 5, "So here’s my call. Use the steady target, because it’s simpler and holds less stock."],
  ["d2", 5, "Plan every order around the supplier’s real delivery time."],
  ["d3", 5, "Check each week for shelves selling faster than planned."],
  ["d4", 5, "And don’t roll this out yet. Even on time, it fills 94 percent, short of my goal. I’d pilot it first, and stop if it can’t reach 95."],
  ["d5", 5, "That’s my decision, and I own the result."],
];

let clock = 0;
export const CUES = LINES.map(([id, chapter, text, seconds]) => {
  const length = seconds ?? Math.max(3, text.split(/\s+/).length / 2.55 + .8);
  const cue = { id, chapter, text, start: clock, length, end: clock + length };
  clock += length;
  return cue;
});
CUES.at(-1).length += 1.5; CUES.at(-1).end += 1.5;
export const LENGTH = CUES.at(-1).end;
export const cueAt = (t) => CUES.find((cue) => t < cue.end) ?? CUES.at(-1);
export const chapterStart = (chapter) => CUES.find((cue) => cue.chapter === chapter).start;

const boxes = (n, kind) => `<span class="boxes ${kind}">${"<i></i>".repeat(n)}</span>`;
const term = (n, label, kind, shown) => `<div class="term ${shown ? "" : "wait"}"><b>${n}</b>${boxes(n, kind)}<em>${label}</em></div>`;
const sign = (s, shown) => `<div class="op ${shown ? "" : "wait"}">${s}</div>`;
const equation = (step) => `<div class="equation">${term(EXAMPLE.target, "target", "t", true)}${sign("−", step > 0)}${term(EXAMPLE.shelf, "on the shelf", "s", step > 0)}${sign("−", step > 0)}${term(EXAMPLE.coming, "on the way", "c", step > 0)}${sign("=", step > 1)}${term(EXAMPLE.order, "to order", "o", step > 1)}</div>`;
const week = (kind, n) => `<span class="${kind}">${"<i></i>".repeat(n)}</span>`;
const DECISIONS = ["Use the steady target", "Plan for real delivery times", "Check fast-selling shelves weekly", "Pilot it before any rollout"];
const decisions = (n) => `<ol class="calls">${DECISIONS.map((d, i) => `<li class="${i < n ? "" : "wait"} ${i === n - 1 ? "new" : ""}">${d}</li>`).join("")}</ol>`;
const option = (name, missed, stock, verdict, shown) => `<div class="option ${shown ? "" : "wait"}"><h2>${name}</h2><p><b>17 → ${missed}</b> missed sales</p><p><b>+${stock}%</b> stock</p><strong>${verdict}</strong></div>`;

const BOARDS = {
  q1: `<p class="goal"><b>95 of 100</b> sales filled,<br>with the least stock</p>`,
  q2: equation(0), q3: equation(1), q4: equation(2),
  r2: `<div class="pair"><svg viewBox="0 0 200 60" aria-hidden="true"><path d="M5 30H195"/></svg><svg viewBox="0 0 200 60" aria-hidden="true"><path d="M5 45H30V18H58V50H86V8H114V38H142V24H170V48H195"/></svg></div>`,
  r3: `<div class="calendar"><div>${week("learn", 26)}<em>Learn</em></div><div>${week("tune", 9)}<em>Tune</em></div><div>${week("lock", 11)}<em>Test, unseen</em></div></div>`,
  m1: `<div class="read"><div><em>Choice of rule</em><p><b>8</b> vs. <b>10</b> missed</p><strong>Too close to call</strong></div><div class="hot"><em>Late deliveries</em><p><b>8</b> vs. <b>17</b> missed</p><strong>The bigger problem</strong></div></div>`,
  m3: `<div class="options">${option("More stock everywhere", 9, 17, "Too expensive", true)}${option("Only where it ran out before", 17, 6, "Doesn’t help", false)}</div>`,
  m4: `<div class="options">${option("More stock everywhere", 9, 17, "Too expensive", true)}${option("Only where it ran out before", 17, 6, "Doesn’t help", true)}</div>`,
  d1: decisions(1), d2: decisions(2), d3: decisions(3), d4: decisions(4),
  d5: `<p class="sign">That’s my decision.<br><b>Ujjawal</b></p>`,
};

export function createFilm({ town, runs, fit, $ }) {
  const [A, B] = town.layers;
  const hero = town.racks.find((r) => r.store === "STR-1044");
  const sample = town.racks.find((r) => r.shelf.id === EXAMPLE.id);
  const [x, z] = [hero.x, hero.z];
  const weeks = runs.base.count;
  const POSE = {
    door: [[x + 3.6, 3.1, z + 8], [x + .2, 1.45, z + .4], 0],
    shelf: [[x + 2.4, 2.9, z + 6.9], [x + .2, 1.5, z + .4], 0],
    twin: [[x + .5, 3, z + 8.6], [x, 1.6, z + .3], 0],
    road: [[0, 9, 23], [0, .5, -3], .2],
    town: [[0, 33, 50], [0, 0, -1.5], 1],
    sample: [[sample.x - .8, 3.1, sample.z + 5.9], [sample.x, 2.35, sample.z], 0],
    split: [[0, 36, 47], [0, 0, -1.5], 2],
    glass: [[-9, 28, 43], [0, .5, -1], 1],
    three: [[x - 4, 17, z + 24], [x - 4, 2.5, z - 3], .75],
    low: [[13, 24, 44], [0, 1, -1], 1],
  };
  const camera = { p1: "door", p2: "shelf", p3: "twin", p4: "twin", p5: "twin", p6: "road", q1: "town", q2: "sample", q3: "sample", q4: "sample",
    r1: "split", r2: "split", r3: "split", i0: "split", i1: "split", i2: "split", i3: "split", i4: "split", i5: "split", i6: "split",
    m1: "town", m2: "three", m3: "glass", m4: "glass", d1: "low", d2: "low", d3: "low", d4: "town", d5: "town" };

  const one = (run, w, extra) => ({ a: { run, w, pace: .4, ...extra }, share: 1 });
  const two = (a, b, share = .5) => ({ a: { pace: 1.8, ...a }, b: { pace: 1.8, ...b }, share });

  // k = how far through the line (0 to 1), s = seconds into it
  const scenes = {
    p1: (k, s, n) => one(runs.late, lerp(7.45, 7.52, k), { dusk: .85, pace: .07 / n }),
    p2: (k, s, n) => one(runs.late, lerp(7.52, 7.575, k), { dusk: .85, pace: .055 / n, linger: .3 }),
    p3: (k, s) => two({ run: runs.late, w: 7.575, pace: .02, linger: .3, dusk: lerp(.85, .5, ease(s)) }, { run: runs.heaped, w: 7.575, pace: .02, dusk: 0 }, 1 - .5 * ease(s / 1.4)),
    p4: () => ({ ...scenes.p3(1, 9), labels: ["Too little"] }),
    p5: () => ({ ...scenes.p3(1, 9), labels: ["Too little", "Too much"] }),
    p6: (k, s, n) => one(runs.late, lerp(6.4, 7.5, k), { dusk: .6, pace: 1.1 / n }),
    q1: (k, s, n) => one(runs.base, 1.4 * k, { pace: 1.4 / n }),
    q2: () => one(runs.late, EXAMPLE.week + .37, { pace: .02 }),
    q3: () => scenes.q2(), q4: () => scenes.q2(),
    r1: (k, s) => ({ ...two({ run: runs.base, w: 0 }, { run: runs.forecast, w: 0 }, 1 - .5 * ease(s / 1.6)) }),
    r2: () => ({ ...two({ run: runs.base, w: 0 }, { run: runs.forecast, w: 0 }), labels: ["Steady target", "Last week’s sales"] }),
    r3: () => scenes.r2(),
    i0: (k) => ({ ...two({ run: runs.base, w: weeks * k }, { run: runs.forecast, w: weeks * k }), labels: ["Steady target", "Last week’s sales"], count: true, bar: true }),
    i1: (k, s) => ({ ...two({ run: runs.base, w: weeks, settle: s * 1.8 }, { run: runs.forecast, w: weeks, settle: s * 1.8 }), labels: ["Steady target", "Last week’s sales"], count: true }),
    i2: () => scenes.i1(1, 9),
    i3: (k, s) => two({ run: runs.base, w: weeks * (1 - ease(s / 1.8)), settle: 9 * (1 - clamp(s)) }, { run: runs.late, w: 0, dusk: .7 * ease(s / 1.5) }),
    i4: (k) => ({ ...two({ run: runs.base, w: weeks * k }, { run: runs.late, w: weeks * k, dusk: .7 }), labels: ["On time", "A week late"], count: true, bar: true, hot: true }),
    i5: (k, s) => ({ ...two({ run: runs.base, w: weeks, settle: s * 1.8 }, { run: runs.late, w: weeks, settle: s * 1.8, dusk: .7 }), labels: ["On time", "A week late"], count: true, hot: true }),
    i6: () => ({ ...two({ run: runs.late, w: weeks, settle: 99, dusk: .7 }, { run: runs.planned, w: weeks, settle: 99, dusk: .35 }), labels: ["Late, no plan", "Late, planned for"], count: true, hotLeft: true }),
    m1: (k, s) => one(runs.late, weeks, { settle: 99, dusk: .5 }),
    m2: (k, s) => ({ ...one(runs.late, weeks, { settle: 99, dusk: .7, reveal: clamp(s / 2.4) }), glass: ease(s / 1.5) }),
    m3: () => ({ ...one(runs.everywhere, weeks, { settle: 99, dusk: .7 }), glass: 1 }),
    m4: () => ({ ...one(runs.late, weeks, { settle: 99, dusk: .7, reveal: 1 }), glass: 1 }),
    d1: (k, s, n) => ({ ...one(runs.planned, 2.2 * k, { pace: 2.2 / n }), glass: 1 - ease(s / 1.6) }),
    d2: (k, s, n) => one(runs.planned, 2.2 + 1.6 * k, { pace: 1.6 / n }),
    d3: (k, s, n) => one(runs.planned, 3.8 + 1.6 * k, { pace: 1.6 / n }),
    d4: (k, s, n) => one(runs.planned, 5.4 + 2.6 * k, { pace: 2.6 / n }),
    d5: (k, s, n) => one(runs.planned, 8 + 1.2 * k, { pace: 1.2 / n }),
  };

  function aim(cue, t) {
    const at = CUES.indexOf(cue);
    const to = POSE[camera[cue.id]];
    const from = at ? POSE[camera[CUES[at - 1].id]] : to;
    const k = ease((t - cue.start) / Math.min(2.6, cue.length * .8));
    const target = mix(from[1], to[1], k), eye = mix(from[0], to[0], k), back = fit(lerp(from[2], to[2], k));
    const drift = Math.sin(t * .16) * .035;
    const dx = (eye[0] - target[0]) * back, dy = (eye[1] - target[1]) * back, dz = (eye[2] - target[2]) * back;
    town.camera.position.set(target[0] + dx * Math.cos(drift) + dz * Math.sin(drift), target[1] + dy, target[2] + dz * Math.cos(drift) - dx * Math.sin(drift));
    town.camera.lookAt(...target);
    town.camera.updateMatrixWorld();
  }

  let board = null, subtitle = null;
  function show(id, text) {
    if (board !== id) { board = id; $("board").className = "board " + (id ?? ""); $("board").innerHTML = BOARDS[id] ?? ""; }
    if (subtitle !== text) { subtitle = text; $("caption").textContent = text ?? ""; }
  }
  function label(id, layer, part, text, count, hot) {
    const node = $(id);
    node.hidden = !text;
    if (!text) return;
    node.classList.toggle("hot", Boolean(hot));
    node.classList.toggle("plain", !count);
    node.querySelector("span").textContent = text;
    const number = node.querySelector("strong");
    number.hidden = node.querySelector("em").hidden = !count;
    if (count) { const value = String(layer.missedBy(part.w)); if (number.textContent !== value) number.textContent = value; }
  }

  return {
    draw(t, now) {
      const cue = cueAt(t);
      const s = clamp((t - cue.start) / cue.length) * cue.length;
      const scene = scenes[cue.id](s / cue.length, s, cue.length);
      const parts = [];
      [[A, scene.a, scene.share], [B, scene.b, 1 - scene.share]].forEach(([layer, part, share]) => {
        if (!part) return;
        layer.setRun(part.run);
        layer.update(part.w, part.pace, { time: now, settle: part.settle ?? 0, reveal: part.reveal ?? 0, linger: part.linger ?? 0 });
        parts.push({ layer, share, dusk: part.dusk ?? 0 });
      });
      town.setGlass(scene.glass ?? 0);
      aim(cue, t);
      town.draw(parts);

      const tall = town.height > town.width;
      const seam = $("seam"), edge = scene.share * 100 + "%";
      seam.style.left = tall ? "0" : edge; seam.style.top = tall ? edge : "0";
      seam.style.opacity = scene.b ? 1 : 0;
      const [left, right] = scene.labels ?? [];
      label("score-a", A, scene.a, left, scene.count, scene.hotLeft);
      label("score-b", B, scene.b, right, scene.count, scene.hot);
      show(BOARDS[cue.id] ? cue.id : null, cue.text);
      return { week: scene.bar ? scene.a.w : null, chapter: cue.chapter };
    },
    clear() {
      for (const id of ["score-a", "score-b"]) $(id).hidden = true;
      $("seam").style.opacity = 0;
      show(null, "");
      town.setGlass(0);
    },
  };
}

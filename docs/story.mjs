import { CALIBRATED, runScenario } from "./story-model.mjs";
import { CHAPTERS, LENGTH, chapterStart, createFilm, cueAt } from "./story-film.mjs";
import { Narrator } from "./story-voice.mjs";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const query = new URLSearchParams(location.search);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function fail(error) {
  console.error(error);
  stage.dataset.mode = "fallback";
  $("view").hidden = true; $("panel").hidden = true; $("fallback").hidden = false;
}

try { await start(); } catch (error) { fail(error); }

async function start() {
  const [{ Town, ease }, { OrbitControls }, data] = await Promise.all([
    import("./story-town.mjs"),
    import("three/addons/controls/OrbitControls.js"),
    fetch("story-data.json").then((r) => { if (!r.ok) throw new Error("Story data is missing."); return r.json(); }),
  ]);
  await Promise.race([document.fonts.load("700 70px 'Space Grotesk'"), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

  const town = new Town($("scene"), data);
  const view = $("view");
  const [A, B] = town.layers;
  const base = runScenario(data, { rule: "fixed", buffer: CALIBRATED.fixed, planned: 1, realized: 1 });
  const fixed = (realized, planned = 1, buffer = CALIBRATED.fixed) => runScenario(data, { rule: "fixed", buffer, planned, realized });
  const runs = { base, late: fixed(2), planned: fixed(2, 2), everywhere: fixed(2, 1, CALIBRATED.fixed + 2), heaped: fixed(1, 1, 24),
    forecast: runScenario(data, { rule: "forecast", buffer: CALIBRATED.forecast, planned: 1, realized: 1 }) };
  const weeks = base.count;
  const lerp = (a, b, k) => a + (b - a) * k;
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

  const fit = (backing) => {
    const aspect = town.width / town.height;
    const need = backing <= 1 || aspect < 1 ? 1.75 : 1.75 + (backing - 1) * 1.3;
    return 1 + Math.max(0, need / aspect - 1) * Math.min(1, backing);
  };
  let mode = "film", filmTime = 0, filmOn = false, started = false, spoken = null;
  let week = 0, settle = 0, running = true, focus = null, flight = null, current = base;

  function weekBar(w, show) {
    $("weekbar").hidden = !show;
    const text = `Week ${Math.min(weeks, Math.floor(w) + 1)} of ${weeks}`;
    if ($("week-label").textContent !== text) $("week-label").textContent = text;
    $("week-fill").style.transform = `scaleX(${w / weeks})`;
  }

  const film = createFilm({ town, runs, fit, $ });
  const voice = new Narrator();

  function advanceFilm(dt) {
    const cue = cueAt(filmTime);
    if (voice.on && cue.text && spoken !== cue.id) { spoken = cue.id; voice.say(cue.id, cue.text); }
    filmTime += dt;
    // Wait for the voice to finish its line before moving on.
    if (filmTime >= cue.end && voice.busy(cue.id)) filmTime = cue.end - .001;
    if (filmTime >= LENGTH) setMode("play");
  }
  function drawFilm(now) {
    const { week: shown, chapter } = film.draw(filmTime, now);
    weekBar(shown ?? 0, shown !== null);
    $("film-seek").value = filmTime;
    document.querySelectorAll("#chapters button").forEach((b, i) => b.setAttribute("aria-current", String(i === chapter)));
  }
  function drawIntro(now) {
    const turn = calm.matches ? 0 : Math.sin(now * .12) * .3, k = fit(1);
    A.setRun(runs.base);
    A.update(calm.matches ? 2 : now * .25 % weeks, .25, { time: now });
    town.camera.position.set(Math.sin(turn) * 52 * k, 30 * k, Math.cos(turn) * 52 * k);
    town.camera.lookAt(0, 2, -1);
    town.draw([{ layer: A, share: 1, dusk: .35 }]);
  }
  function seek(t, play = filmOn) {
    voice.stop(); spoken = null;
    filmTime = Math.min(LENGTH - .1, Math.max(0, t));
    setFilm(play);
  }
  function setSound(value) {
    voice.on = value && voice.available;
    if (!voice.on) voice.stop();
    spoken = null;
    const blocked = value && !voice.available;
    $("film-sound").textContent = blocked ? "No voice here" : voice.on ? "Sound on" : "Sound off";
    $("film-sound").setAttribute("aria-pressed", String(voice.on));
  }
  function begin(sound) {
    started = true;
    $("intro").hidden = true;
    $("film-controls").hidden = false;
    setSound(sound);
    seek(0, true);
  }

  // ---------- Your turn ----------
  const orbit = new OrbitControls(town.camera, $("scene"));
  Object.assign(orbit, { enabled: false, enableDamping: true, enableZoom: false, enablePan: false,
    minPolarAngle: .35, maxPolarAngle: 1.36, rotateSpeed: .6 });
  $("scene").style.touchAction = "pan-y";

  const home = { eye: [0, 33, 48], target: [0, 0, -1.5], backing: 1 };
  function fly(to, instant = calm.matches) {
    const k = fit(to.backing);
    const goal = { eye: to.target.map((v, i) => v + (to.eye[i] - v) * k), target: to.target };
    if (instant) { town.camera.position.set(...goal.eye); orbit.target.set(...goal.target); flight = null; return; }
    flight = { from: { eye: town.camera.position.toArray(), target: orbit.target.toArray() }, goal, k: 0 };
  }
  function shelfView(i) {
    const { x, z } = town.racks[i];
    return { eye: [x + 2.2, 4, z + 9], target: [x, 2.1, z], backing: .25 };
  }
  function visit(i) {
    focus = i;
    $("shelf").value = i ?? "";
    fly(i === null ? home : shelfView(i));
    drawShelf();
    if (i !== null && !calm.matches && week >= weeks) { week = 0; setRunning(true); }
  }

  function settings() {
    const isLate = document.querySelector("[name=late]:checked").value === "1";
    const rule = document.querySelector("[name=rule]:checked").value;
    const plan = $("plan");
    plan.disabled = !isLate;
    if (!isLate) plan.checked = false;
    return { rule, buffer: Number($("buffer").value), planned: plan.checked ? 2 : 1, realized: isLate ? 2 : 1 };
  }
  function apply() {
    current = runScenario(data, settings());
    A.setRun(current);
    const s = current.settings;
    $("buffer-value").textContent = `${s.buffer} ${s.buffer === 1 ? "week" : "weeks"}`;
    $("result-missed").textContent = current.missed;
    $("result-demand").textContent = current.demand;
    $("result-fill").textContent = (current.fillRate * 100).toFixed(1) + "%";
    $("meter-fill").style.width = current.fillRate * 100 + "%";
    const change = Math.round((current.stockValue / base.stockValue - 1) * 100);
    $("result-stock").textContent = change ? `${Math.abs(change)}% ${change > 0 ? "above" : "below"} the start` : "starting level";
    [...$("shelf").options].slice(1).forEach((option, i) => {
      const { shelf, missed } = current.shelves[i];
      option.textContent = `${shelf.store} / ${shelf.sku}${missed ? `, ${missed} missed` : ""}`;
    });
    drawShelf();
    week = calm.matches ? weeks : 0;
    setRunning(!calm.matches);
  }
  function drawShelf() {
    $("shelf-card").hidden = focus === null;
    if (focus === null) return;
    const { shelf, weeks: list, missed } = current.shelves[focus];
    const wanted = list.reduce((sum, w) => sum + w.demand, 0);
    $("shelf-title").textContent = missed ? `Missed ${missed} of ${wanted} sales` : `Filled all ${wanted} sales`;
    const top = Math.max(4, ...list.map((w) => w.demand));
    const u = 66 / top;
    $("shelf-chart").innerHTML = list.map((w, i) => {
      const x = 4 + i * 26;
      return `<rect x="${x}" y="${72 - w.served * u}" width="18" height="${w.served * u}" rx="2" fill="#3fae7a"/>`
        + `<rect x="${x}" y="${72 - w.demand * u}" width="18" height="${Math.max(0, w.missed * u - (w.served ? 1.5 : 0))}" rx="2" fill="#ff4d3d"/>`
        + `<text x="${x + 9}" y="87" font-size="11" text-anchor="middle" fill="#565a68">${i + 1}</text>`;
    }).join("") + `<line x1="0" x2="290" y1="72.5" y2="72.5" stroke="#ded3c0"/>`;
    $("shelf-chart").setAttribute("aria-label", `Sales each week at ${shelf.id}: ${list.map((w, i) => `week ${i + 1}, ${w.served} sold${w.missed ? ` and ${w.missed} missed` : ""}`).join("; ")}.`);
  }
  function setRunning(value) {
    running = value;
    $("run").textContent = running ? "Pause" : week >= weeks ? "Run again" : "Play";
  }

  function drawPlay(dt, now) {
    const pace = focus === null ? .75 : .4;
    if (running) {
      week = Math.min(weeks, week + dt * pace);
      if (week >= weeks) setRunning(false);
    }
    settle = week < weeks ? 0 : calm.matches ? 99 : settle + dt * pace;
    if (flight) {
      flight.k = Math.min(1, flight.k + dt / 1.4);
      const k = ease(flight.k);
      town.camera.position.set(...mix(flight.from.eye, flight.goal.eye, k));
      orbit.target.set(...mix(flight.from.target, flight.goal.target, k));
      if (flight.k === 1) flight = null;
    }
    orbit.enabled = !flight;
    orbit.update();
    A.update(week, pace, { settle, time: calm.matches ? 0 : now });
    town.draw([{ layer: A, share: 1, dusk: current.settings.realized === 2 ? .55 : 0 }]);
    weekBar(week, true);
  }

  function setMode(next) {
    mode = next;
    stage.dataset.mode = next;
    $("panel").hidden = next !== "play";
    $("film-controls").hidden = next !== "film" || !started;
    orbit.enabled = false;
    resize();
    if (next === "play") {
      voice.stop();
      $("intro").hidden = true;
      film.clear();
      focus = null; $("shelf").value = "";
      fly(home, true);
      apply();
    } else { $("tip").hidden = true; $("intro").hidden = started; seek(0, started); }
  }
  function setFilm(value) {
    filmOn = value;
    if (!value) { voice.stop(); spoken = null; }
    $("film-play").textContent = value ? "Pause" : "Play";
  }
  function resize() {
    if (!view.clientWidth || !view.clientHeight) return;
    if (town.width === view.clientWidth && town.height === view.clientHeight && town.drawnRatio === town.pixelRatio) return;
    town.drawnRatio = town.pixelRatio;
    town.resize(view.clientWidth, view.clientHeight);
  }

  data.shelves.forEach((shelf, i) => $("shelf").append(new Option(shelf.id, i)));
  $("film-play").onclick = () => setFilm(!filmOn);
  $("film-skip").onclick = () => setMode("play");
  $("film-seek").max = LENGTH;
  $("film-seek").oninput = (e) => seek(Number(e.target.value), false);
  $("film-sound").onclick = () => setSound(!voice.on);
  $("start-sound").onclick = () => begin(true);
  $("start-silent").onclick = () => begin(false);
  $("start-skip").onclick = () => setMode("play");
  CHAPTERS.forEach((name, i) => {
    const button = document.createElement("button");
    button.type = "button"; button.textContent = name;
    button.onclick = () => seek(chapterStart(i), true);
    $("chapters").append(button);
  });
  $("run").onclick = () => { if (!running && week >= weeks) week = 0; setRunning(!running); };
  $("replay").onclick = () => { scrollTo(0, 0); setMode("film"); };
  addEventListener("pagehide", () => voice.stop());
  $("leave").onclick = () => visit(null);
  $("shelf").onchange = (e) => visit(e.target.value === "" ? null : Number(e.target.value));
  $("plan").onchange = apply;
  $("buffer").oninput = apply;
  document.querySelectorAll("[name=late]").forEach((n) => { n.onchange = apply; });
  document.querySelectorAll("[name=rule]").forEach((n) => { n.onchange = () => { $("buffer").value = CALIBRATED[n.value]; apply(); }; });
  addEventListener("keydown", (e) => {
    if (e.code === "Escape" && mode === "play" && focus !== null) visit(null);
    if (e.target.closest?.("button,input,select,a")) return;
    if (e.code === "Space" && mode === "film" && started) { e.preventDefault(); setFilm(!filmOn); }
  });

  const point = (e) => {
    const r = view.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, e.clientX - r.left, e.clientY - r.top];
  };
  let down = null;
  $("scene").addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  $("scene").addEventListener("pointermove", (e) => {
    const [nx, ny, x, y] = point(e);
    const hit = mode === "play" && !flight && !e.buttons ? town.pick(nx, ny) : null;
    $("tip").hidden = hit === null;
    $("scene").style.cursor = hit === null ? "" : "pointer";
    if (hit !== null) {
      const { shelf, missed } = current.shelves[hit];
      $("tip").textContent = `${shelf.id}: ${missed ? `${missed} missed` : "none missed"}`;
      $("tip").style.left = x + "px"; $("tip").style.top = y + "px";
    }
  });
  $("scene").addEventListener("pointerleave", () => { $("tip").hidden = true; });
  $("scene").addEventListener("click", (e) => {
    if (mode !== "play" || flight || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const [nx, ny] = point(e);
    const hit = town.pick(nx, ny);
    if (hit !== null) visit(hit);
  });
  let lost;
  $("scene").addEventListener("webglcontextlost", (event) => { event.preventDefault(); lost = setTimeout(() => { speechSynthesis?.cancel(); fail(new Error("The 3D view stopped.")); }, 10000); });
  $("scene").addEventListener("webglcontextrestored", () => clearTimeout(lost));

  // On slower graphics chips, trade sharpness for smooth motion.
  let last = null, slow = 0, measured = 0;
  const stats = { count: 0, total: 0, worst: 0 };
  window.storyStats = stats;
  function frame(stamp) {
    const raw = last === null ? 0 : (stamp - last) / 1000;
    const dt = Math.min(.1, raw);
    last = stamp;
    if (raw && raw < 1) { stats.count += 1; stats.total += raw; stats.worst = Math.max(stats.worst, raw); }
    if (dt && town.pixelRatio > .85) {
      measured += 1;
      if (dt > 1 / 42) slow += 1;
      if (measured === 60) {
        if (slow > 30) { town.pixelRatio = Math.max(.85, town.pixelRatio * .8); resize(); }
        measured = slow = 0;
      }
    }
    if (mode === "film" && filmOn) advanceFilm(dt);
    if (mode === "film") { if (started) drawFilm(stamp / 1000); else drawIntro(stamp / 1000); } else drawPlay(dt, stamp / 1000);
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(view);
  document.addEventListener("visibilitychange", () => { last = null; if (document.hidden && mode === "film") setFilm(false); });
  setMode(calm.matches || query.get("view") === "play" ? "play" : "film");
  window.storySeek = (t) => seek(t, false);
  if (query.has("t")) { begin(false); seek(Number(query.get("t")), false); }
  requestAnimationFrame(frame);
}

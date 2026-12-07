import { advance, configure, createSimulation, defaults, incomingUnits, stepToNextEvent } from "./sim-model.mjs";
import { createScene } from "./sim-scene.mjs";

const byId = (id) => document.getElementById(id);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const controls = ["run", "step", "reset", "speed", "demand", "lead", "threshold"].map(byId);
const chart = byId("chart");
const chartContext = chart.getContext("2d");
const drawStore = createScene(byId("store"));
let state;
let playing = false;
let speed = 1;
let frame;
let lastFrame;
let lastEvent = -1;
let chartTick = -1;

function timeText(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return String(minutes).padStart(2, "0") + ":" + String(whole % 60).padStart(2, "0");
}

function setText(id, value) {
  const node = byId(id);
  const label = String(value);
  if (node.textContent !== label) node.textContent = label;
}

function drawChart() {
  const width = chart.clientWidth;
  if (!width) return;
  const height = Math.max(100, Math.round(width * 160 / 560));
  const scale = Math.min(2, devicePixelRatio);
  const deviceWidth = Math.round(width * scale);
  const deviceHeight = Math.round(height * scale);
  if (chart.width !== deviceWidth || chart.height !== deviceHeight) {
    chart.width = deviceWidth;
    chart.height = deviceHeight;
  }
  if (chart.style.height !== height + "px") chart.style.height = height + "px";
  const ctx = chartContext;
  ctx.setTransform(deviceWidth / width, 0, 0, deviceHeight / height, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const left = 25, right = width - 13, top = 10, bottom = height - 25;
  const ending = Math.max(30, Math.ceil(state.time / 5) * 5);
  const start = ending - 30;
  const x = (time) => left + ((time - start) / (ending - start)) * (right - left);
  const y = (count) => bottom - count / state.target * (bottom - top);
  ctx.font = "600 10px DM Sans, Segoe UI, sans-serif";
  ctx.fillStyle = "#52675c";
  ctx.textBaseline = "middle";
  for (const count of [state.target, Math.ceil(state.target / 2), 0]) {
    ctx.strokeStyle = "#e1e9e0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, y(count));
    ctx.lineTo(right, y(count));
    ctx.stroke();
    ctx.fillText(count, 3, y(count));
  }
  [start, start + 15, ending].forEach((seconds, i) => {
    ctx.textAlign = ["left", "center", "right"][i];
    ctx.fillText(seconds + "s", x(seconds), height - 10);
  });
  ctx.textAlign = "left";
  ctx.strokeStyle = "#a55c31";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(left, y(state.settings.threshold));
  ctx.lineTo(right, y(state.settings.threshold));
  ctx.stroke();
  ctx.setLineDash([]);

  const history = state.series;
  let count = history.findLast((point) => point.time <= start)?.onHand ?? history[0].onHand;
  const points = history.filter((point) => point.time > start);
  const line = new Path2D();
  line.moveTo(left, y(count));
  for (const point of points) {
    line.lineTo(x(point.time), y(count));
    count = point.onHand;
    line.lineTo(x(point.time), y(count));
  }
  line.lineTo(x(state.time), y(count));
  const fill = new Path2D(line);
  fill.lineTo(x(state.time), bottom);
  fill.lineTo(left, bottom);
  fill.closePath();
  ctx.fillStyle = "#b7d9c64d";
  ctx.fill(fill);
  ctx.strokeStyle = "#317159";
  ctx.lineWidth = 2;
  ctx.stroke(line);
  ctx.fillStyle = "#317159";
  ctx.beginPath();
  ctx.arc(x(state.time), y(state.onHand), 3.1, 0, Math.PI * 2);
  ctx.fill();
}

function renderActivity() {
  if (lastEvent === state.eventSequence) return;
  lastEvent = state.eventSequence;
  const recent = state.events.slice(-4).reverse();
  byId("events").replaceChildren(...recent.map((event) => {
    const item = document.createElement("li");
    const time = document.createElement("time");
    const text = document.createElement("span");
    item.dataset.kind = event.kind;
    time.textContent = timeText(event.time);
    text.textContent = event.text;
    item.append(time, text);
    return item;
  }));
  const newest = recent[0];
  byId("latest").dataset.kind = newest.kind;
  setText("latest-event", newest.text);
  setText("announcer", newest.text);
}

function renderOrder() {
  const next = state.orders[0];
  const delivery = state.delivery;
  const order = byId("order-state");
  const incoming = incomingUnits(state);
  if (delivery?.order.remaining) {
    order.dataset.state = "scheduled";
    setText("order-title", "Unloading at the dock");
    setText("order-detail", delivery.order.remaining + " units still to put on the shelf");
  } else if (next) {
    order.dataset.state = next.initial ? "scheduled" : "ordered";
    setText("order-title", next.initial ? "Opening delivery" : "Purchase order sent");
    const eta = Math.max(0, Math.ceil(next.due - state.time));
    setText("order-detail", incoming + " incoming · " + (eta ? "truck due in " + eta + "s" : "truck due at the dock"));
  } else {
    order.dataset.state = "scheduled";
    setText("order-title", "No open order");
    setText("order-detail", "Reorders when shelf + incoming reaches " + state.settings.threshold + " or less");
  }
}

function render(force = false) {
  drawStore(state, reduceMotion.matches);
  setText("on-hand", state.onHand);
  setText("incoming", incomingUnits(state));
  setText("sold", state.sold);
  setText("missed", state.missed);
  setText("clock", timeText(state.time));
  setText("threshold-readout", state.settings.threshold);
  setText("threshold-value", state.settings.threshold);
  setText("lead-value", state.settings.lead + "s");
  byId("on-hand-panel").dataset.state = state.onHand <= state.settings.threshold ? "low" : "normal";
  byId("stock-fill").style.transform = "scaleX(" + state.onHand / state.target + ")";
  byId("threshold-mark").style.left = state.settings.threshold / state.target * 100 + "%";
  renderOrder();
  const chartNeedsUpdate = force || lastEvent !== state.eventSequence || chartTick !== Math.floor(state.time * 4);
  renderActivity();
  if (chartNeedsUpdate) {
    chartTick = Math.floor(state.time * 4);
    drawChart();
  }
}

function tick(now) {
  if (!playing) return;
  if (lastFrame != null) advance(state, Math.min(.1, (now - lastFrame) / 1000) * speed);
  lastFrame = now;
  render();
  frame = requestAnimationFrame(tick);
}

function setPlaying(value) {
  playing = value;
  cancelAnimationFrame(frame);
  lastFrame = null;
  byId("run").setAttribute("aria-pressed", String(playing));
  byId("run-dot").dataset.active = String(playing);
  setText("run-label", playing ? "Pause" : state.time > 0 ? "Resume" : "Run simulation");
  setText("mode", playing ? "Running" : state.time ? "Paused" : "Ready");
  if (playing) frame = requestAnimationFrame(tick);
}

function bind(example) {
  byId("run").addEventListener("click", () => setPlaying(!playing));
  byId("step").addEventListener("click", () => {
    setPlaying(false);
    stepToNextEvent(state);
    setPlaying(false);
    render(true);
  });
  byId("reset").addEventListener("click", () => {
    state = createSimulation(example.orderUnits, state.settings);
    lastEvent = -1;
    setPlaying(false);
    render(true);
  });
  byId("speed").addEventListener("change", (event) => { speed = Number(event.target.value); });
  for (const setting of ["lead", "threshold", "demand"]) {
    byId(setting).addEventListener("input", (event) => {
      const value = setting === "demand" ? event.target.value : Number(event.target.value);
      configure(state, { [setting]: value });
      render(true);
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) setPlaying(false);
  });
  const observer = new ResizeObserver(() => render(true));
  observer.observe(byId("store"));
  observer.observe(chart);
  reduceMotion.addEventListener("change", () => render(true));
}

async function initialize() {
  const response = await fetch("demo-data.json");
  if (!response.ok) throw new Error("Could not load the published reorder example.");
  const example = await response.json();
  state = createSimulation(example.orderUnits, defaults);
  byId("threshold").max = example.orderUnits - 1;
  setText("target-copy", example.orderUnits);
  setText("example-id", example.store + " / " + example.sku);
  byId("example-id").hidden = false;
  setText("source-note", "The " + dateFormat.format(new Date(example.reviewDate + "T00:00:00Z"))
    + " reorder list proposed " + example.orderUnits + " units for this store and item. The shopper arrivals, reorder point, and delivery times here are simulation settings.");
  bind(example);
  controls.forEach((control) => { control.disabled = false; });
  render(true);
  if (new URLSearchParams(location.search).get("play") === "1" && !reduceMotion.matches && !document.hidden) setPlaying(true);
}

initialize().catch((error) => {
  byId("failure").hidden = false;
  console.error(error);
});

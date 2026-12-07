"use strict";

const byId = (id) => document.getElementById(id);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const chapterButtons = [...document.querySelectorAll("[data-step]")];
const panels = [...document.querySelectorAll("[data-panel]")];
const scenarioButtons = [...document.querySelectorAll("[data-scenario]")];
const measures = [...document.querySelectorAll("[data-policy]")];
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const calendarDate = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatDate = (iso) => calendarDate.format(new Date(`${iso}T00:00:00Z`));
const chapters = [
  {
    title: "Monday. The shelf is empty.",
    text: "One store recorded zero units on hand for this item. The buyer needs to set a reorder quantity before the next delivery.",
    duration: 5500,
  },
  {
    title: "Two rules, one sales history.",
    text: "Would last week’s sales give the buyer a better order target? We compared a changing target with a steady one and tested both on later weeks they hadn’t seen.",
    duration: 7000,
  },
  {
    title: "A week late makes a difference.",
    duration: 7500,
  },
];

let data;
let step = 0;
let scenarioIndex = 0;
let playing = false;
let timer;
let travel;
let historyAnimations = [];

function savings(policies) {
  return (1 - policies[0].value / policies[1].value) * 100;
}

function stageMotion(animate) {
  if (travel) travel.cancel();
  historyAnimations.forEach((animation) => animation.cancel());
  historyAnimations = [];

  if (step === 0) {
    const boxes = [...byId("shelf").children];
    boxes.forEach((box) => box.classList.remove("filled"));
    const fillShelf = () => boxes.forEach((box) => box.classList.add("filled"));
    if (animate && !reducedMotion.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (step === 0) fillShelf();
      }));
    } else {
      fillShelf();
    }
  }

  if (step === 1 && animate && !reducedMotion.matches) {
    for (const series of document.querySelectorAll(".target-history")) {
      Array.from(series.children).forEach((bar, i) => {
        historyAnimations.push(bar.animate([{ transform: "scaleY(.06)" }, { transform: "scaleY(1)" }], {
          delay: i * 65, duration: 420, fill: "backwards", easing: "cubic-bezier(.23, 1, .32, 1)",
        }));
      });
    }
  }

  if (step === 2) {
    const parcel = byId("package");
    const scenario = data.scenarios[scenarioIndex];
    const fraction = scenario.actualWeeks / 2;
    parcel.style.left = `${fraction * 100}%`;
    if (animate && !reducedMotion.matches) {
      const distance = byId("track").getBoundingClientRect().width * fraction;
      travel = parcel.animate([{ transform: `translateX(${-distance}px)` }, { transform: "translateX(0)" }], {
        duration: scenario.actualWeeks === 2 ? 1500 : 850,
        easing: "cubic-bezier(.23, 1, .32, 1)",
      });
    }
  }
}

function setScenario(index) {
  scenarioIndex = index;
  const scenario = data.scenarios[index];
  const [fixed, forecast] = scenario.policies;
  scenarioButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  measures.forEach((measure, i) => {
    const row = scenario.policies[i];
    measure.querySelector("[data-fill]").textContent = percent.format(row.fill);
    measure.querySelector(".fill").style.transform = `scaleX(${row.fill})`;
    measure.querySelector("[data-measures]").textContent =
      `${row.fulfilled} of ${row.demand} units · ${number.format(row.value)} CU on hand`;
  });

  const { plannedWeeks, actualWeeks } = scenario;
  const baseline = data.scenarios[0].policies[0];
  byId("scenario-plan").textContent = `Planned ${plannedWeeks} ${plannedWeeks === 1 ? "week" : "weeks"} · actual ${actualWeeks} ${actualWeeks === 1 ? "week" : "weeks"}`;
  byId("timeline-plan").textContent = `Expected in week ${plannedWeeks}`;
  byId("timeline-arrival").textContent = `Arrives in week ${actualWeeks}`;

  const [title, finding] = [
    ["The fixed rule edged ahead.", `It filled ${fixed.fulfilled - forecast.fulfilled} more units and held ${savings(scenario.policies).toFixed(1)}% less modeled inventory value. Both rules missed the 95% target.`],
    [`One late week meant ${baseline.fulfilled - fixed.fulfilled} fewer units filled.`, `Fixed-rule fill dropped from ${percent.format(baseline.fill)} to ${percent.format(fixed.fill)}. The extra week hurt both rules.`],
    ["Planning for the delay helped.", `Fixed-rule fill recovered to ${percent.format(fixed.fill)}. The forecast-based rule filled ${forecast.fulfilled - fixed.fulfilled} more unit, while carrying more inventory value.`],
  ][index];
  byId("scenario-title").textContent = title;
  byId("scenario-result").textContent = finding;

  if (step === 2) updateChapterCopy();
}

function updateChapterCopy() {
  const chapter = chapters[step];
  const base = percent.format(data.scenarios[0].policies[0].fill);
  const late = percent.format(data.scenarios[1].policies[0].fill);
  const planned = percent.format(data.scenarios[2].policies[0].fill);
  const deliveryTitles = ["The delivery arrives on time.", chapters[2].title, "The buyer plans for two weeks."];
  const deliveryText = [
    `The order arrives in week one as planned. The fixed rule fills ${base} of the units in the simulation.`,
    `Stock arrives in week two instead of week one. Fixed-rule fill drops from ${base} to ${late} in the simulation. Check delivery timing before changing the rule.`,
    `The buyer plans for stock to arrive in week two. This lifts fixed-rule fill back to ${planned} in the simulation.`,
  ];
  byId("scene-label").textContent = ["The problem", "What we tested", "What changed"][step];
  byId("scene-title").textContent = step === 2 ? deliveryTitles[scenarioIndex] : chapter.title;
  byId("scene-text").textContent = step === 2 ? deliveryText[scenarioIndex] : chapter.text;
}

function showStep(index, animate = true) {
  step = index;
  if (step === 2) setScenario(1);
  else updateChapterCopy();
  chapterButtons.forEach((button, i) => {
    if (i === step) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    panels[i].hidden = i !== step;
  });
  byId("progress").textContent = `Step ${step + 1} of ${chapters.length}`;
  byId("next").textContent = step === chapters.length - 1 ? "Compare results" : "Next step";
  stageMotion(animate);
}

function stop() {
  clearTimeout(timer);
  playing = false;
  byId("play").textContent = step === chapters.length - 1 ? "Replay story" : "Play walkthrough";
}

function schedule() {
  timer = setTimeout(() => {
    if (step === chapters.length - 1) {
      stop();
    } else {
      showStep(step + 1);
      schedule();
    }
  }, chapters[step].duration);
}

function start(index) {
  stop();
  showStep(index);
  playing = true;
  byId("play").textContent = "Pause walkthrough";
  schedule();
}

function orderPreview(orders) {
  const examples = [orders[0], orders[2], orders.find((row) => row.action === "Hold"),
    orders.find((row) => row.action === "Check missing balance"), orders.find((row) => row.action === "Check negative balance")];
  const body = byId("order-rows");
  for (const order of examples.filter(Boolean)) {
    const row = body.insertRow();
    const identity = row.insertCell();
    const store = document.createElement("strong");
    const sku = document.createElement("span");
    store.textContent = order.store;
    sku.textContent = order.sku;
    identity.append(store, sku);
    for (const value of [order.onHand, order.target, order.quantity]) {
      const cell = row.insertCell();
      cell.textContent = value === null ? "—" : value;
    }
    const action = document.createElement("span");
    action.className = `action ${order.quantity === null ? "check" : order.quantity === 0 ? "hold" : ""}`;
    action.textContent = order.action;
    row.insertCell().append(action);
  }

  const units = orders.reduce((sum, row) => sum + (row.quantity ?? 0), 0);
  const checks = orders.filter((row) => row.quantity === null).length;
  byId("order-summary").textContent = `The ${formatDate(data.reviewDate)} review proposed ${units} units and flagged ${checks} balances to check first.`;
  byId("stock-caption").textContent = `Recorded stock as of ${formatDate(data.stockDate)}. Assumes zero open purchase orders.`;
}

function renderHistory(histories) {
  const scale = Math.max(1, ...histories.flat().map((point) => point.target));
  document.querySelectorAll("[data-history]").forEach((series, i) => {
    const points = histories[i];
    series.setAttribute("aria-label", `Targets for the last six weeks, from oldest to newest. ${points.map((point) => point.target).join(", ")} units`);
    for (const { week, target } of points) {
      const bar = document.createElement("span");
      bar.style.height = `${target / scale * 100}%`;
      bar.title = `Week of ${formatDate(week)} · ${target} units`;
      series.append(bar);
    }
  });
}

function bindControls() {
  for (const control of [byId("start"), byId("play"), byId("next"), ...scenarioButtons]) control.disabled = false;
  byId("start").addEventListener("click", () => {
    start(0);
    byId("scene-title").focus({ preventScroll: true });
    byId("walkthrough").scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
  });
  byId("play").addEventListener("click", () => {
    if (playing) stop();
    else start(step === chapters.length - 1 ? 0 : step);
  });
  byId("next").addEventListener("click", () => {
    stop();
    if (step === chapters.length - 1) {
      byId("compare").scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
      scenarioButtons[scenarioIndex].focus({ preventScroll: true });
    } else showStep(step + 1);
  });
  chapterButtons.forEach((button, i) => button.addEventListener("click", () => {
    stop();
    showStep(i);
  }));
  scenarioButtons.forEach((button, i) => button.addEventListener("click", () => {
    stop();
    setScenario(i);
    if (step === 2) stageMotion(false);
  }));
  document.addEventListener("visibilitychange", () => { if (document.hidden && playing) stop(); });
  reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) stageMotion(false); });
}

async function initialize() {
  const response = await fetch("demo-data.json");
  if (!response.ok) throw new Error(`Data request failed (${response.status})`);
  data = await response.json();
  const [fixed, forecast] = data.scenarios[0].policies;
  byId("hero-fill").textContent = percent.format(fixed.fill);
  byId("hero-savings").textContent = `${savings(data.scenarios[0].policies).toFixed(1)}% less`;
  byId("hero-fixed-bar").style.transform = `scaleX(${fixed.fill})`;
  byId("hero-forecast-bar").style.transform = `scaleX(${forecast.fill})`;
  byId("scope").textContent = `2025–2026 sales and stock records · ${data.pairs} store–SKU pairs · ${data.weeks} test weeks`;
  byId("compare-scope").textContent = `Pick a delivery scenario. The chart compares both rules on the same ${data.weeks} weeks of sales.`;

  const example = data.orders.find((order) => `${order.store}/${order.sku}` === data.exampleSku);
  byId("sample-store").textContent = example.store;
  byId("sample-sku").textContent = `${example.sku} · ${formatDate(data.reviewDate)} review`;
  byId("sample-onhand").textContent = `${example.onHand} units on hand`;
  byId("sample-order").textContent = `${example.quantity} units proposed`;
  const shelf = byId("shelf");
  shelf.style.gridTemplateColumns = `repeat(${example.quantity}, minmax(0, 1fr))`;
  for (let i = 0; i < example.quantity; i += 1) {
    const box = document.createElement("span");
    box.style.setProperty("--pack-delay", `${i * 50}ms`);
    shelf.append(box);
  }

  setScenario(0);
  renderHistory(data.exampleTargets);
  orderPreview(data.orders);
  showStep(0, false);
  bindControls();
  if (new URLSearchParams(location.search).get("play") === "1") start(0);
}

initialize().catch((error) => {
  byId("data-error").hidden = false;
  console.error(error);
});

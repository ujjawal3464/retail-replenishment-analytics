// Browser port of replenishment/model.py. tests/test_story.mjs checks it against the published ledger.
export const CALIBRATED = Object.freeze({ fixed: 8, forecast: 1.75 });

// settings: rule "fixed" | "forecast", buffer in weeks (quarter steps), planned and realized lead in weeks
export function replayShelf(data, shelf, { rule, buffer, planned, realized }) {
  const training = shelf.sales.slice(0, data.validationStart).reduce((a, b) => a + b, 0);
  const n = data.validationStart;
  const quarters = Math.round(buffer * 4);
  const due = new Map();
  const weeks = [];
  let onHand = shelf.opening;
  let orders = [];
  for (let w = data.validationStart; w < data.weeks.length; w += 1) {
    const test = w >= data.testStart;
    const plan = test ? planned : 1;
    const lead = test ? realized : 1;
    const opening = onHand;
    const received = due.get(w) ?? 0;
    due.delete(w);
    onHand += received;
    let transit = 0;
    for (const units of due.values()) transit += units;
    // Whole-number arithmetic keeps the round-up exact.
    const target = rule === "fixed"
      ? Math.ceil(training * (4 * (plan + 1) + quarters) / (4 * n))
      : (plan + 1) * shelf.sales[w - 1] + Math.ceil(training * quarters / (4 * n));
    const ordered = Math.max(0, target - onHand - transit);
    due.set(w + lead, (due.get(w + lead) ?? 0) + ordered);
    if (ordered) orders.push({ placed: w - data.testStart, due: w + lead - data.testStart, units: ordered });
    const demand = shelf.sales[w];
    const served = Math.min(onHand, demand);
    onHand -= served;
    if (test) {
      weeks.push({ opening, received, target, ordered, demand, served, missed: demand - served, closing: onHand,
        value: (opening + received + onHand) / 2 * shelf.cost });
    }
  }
  orders = orders.filter((order) => order.due >= 0);
  return { shelf, weeks, orders, missed: weeks.reduce((sum, week) => sum + week.missed, 0) };
}

export function runScenario(data, settings) {
  const shelves = data.shelves.map((shelf) => replayShelf(data, shelf, settings));
  const count = data.weeks.length - data.testStart;
  let demand = 0, missed = 0, value = 0;
  for (const { weeks } of shelves) {
    for (const week of weeks) { demand += week.demand; missed += week.missed; value += week.value; }
  }
  return { settings, shelves, count, demand, missed, fillRate: 1 - missed / demand, stockValue: value / count };
}

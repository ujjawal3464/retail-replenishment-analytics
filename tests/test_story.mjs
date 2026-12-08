import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CALIBRATED, replayShelf, runScenario } from "../docs/story-model.mjs";
import { CUES, EXAMPLE } from "../docs/story-film.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const data = JSON.parse(read("../docs/story-data.json"));
const table = (path) => {
  const [head, ...rows] = read(path).trim().split(/\r?\n/).map((line) => line.split(","));
  return rows.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i]])));
};
const published = table("../results/policy_summary.csv");
const ledger = table("../results/inventory_replay.csv");
const ruleOf = { "Fixed target": "fixed", "Forecast-based target": "forecast" };

for (const row of published) {
  test(`3D story matches the published result: ${row.scenario}, ${row.policy}`, () => {
    const rule = ruleOf[row.policy];
    assert.equal(Number(row.buffer_weeks), CALIBRATED[rule]);
    const run = runScenario(data, { rule, buffer: CALIBRATED[rule],
      planned: Number(row.planned_lead_weeks), realized: Number(row.realized_lead_weeks) });
    assert.equal(run.demand, Number(row.demand_units));
    assert.equal(run.missed, Number(row.unfilled_units));
    assert.ok(Math.abs(run.stockValue - Number(row.avg_inventory_cu)) < .01);

    const expected = new Map(ledger.filter((r) => r.scenario === row.scenario && r.policy === row.policy)
      .map((r) => [r.week + r.sku, r]));
    let checked = 0;
    for (const { shelf, weeks } of run.shelves) {
      weeks.forEach((week, i) => {
        const r = expected.get(data.weeks[data.testStart + i] + shelf.id);
        for (const [mine, theirs] of [["opening", "opening_units"], ["received", "received_units"],
          ["target", "target_units"], ["ordered", "ordered_units"], ["served", "fulfilled_units"],
          ["missed", "unfilled_units"], ["closing", "closing_units"]]) {
          assert.equal(week[mine], Number(r[theirs]), `${shelf.id} week ${i} ${mine}`);
        }
        checked += 1;
      });
    }
    assert.equal(checked, 25 * 11);
  });
}

test("three of 25 shelves carry every missed unit in the film", () => {
  const settings = { rule: "fixed", buffer: CALIBRATED.fixed, planned: 1 };
  const misses = (realized) => Object.fromEntries(runScenario(data, { ...settings, realized }).shelves
    .filter((s) => s.missed).map((s) => [s.shelf.id, s.missed]));
  assert.deepEqual(misses(1), { "STR-1006/PROD-100805": 2, "STR-1044/PROD-100805": 6 });
  assert.deepEqual(misses(2), { "STR-1006/PROD-100805": 6, "STR-1044/PROD-100805": 10, "STR-1094/PROD-100804": 1 });
  assert.equal(new Set(data.shelves.map((s) => s.store)).size, 16);
});

test("every number the narrator says comes from the model", () => {
  const fixed = (realized, planned = 1, buffer = CALIBRATED.fixed) => runScenario(data, { rule: "fixed", buffer, planned, realized });
  const forecast = runScenario(data, { rule: "forecast", buffer: CALIBRATED.forecast, planned: 1, realized: 1 });
  const base = fixed(1), late = fixed(2), planned = fixed(2, 2), everywhere = fixed(2, 1, 10);
  const more = (a, b) => Math.round((a / b - 1) * 100);
  assert.deepEqual([base.missed, forecast.missed, late.missed, planned.missed, everywhere.missed], [8, 10, 17, 13, 9]);
  assert.equal(base.demand, 132);
  assert.equal(Math.round(base.fillRate * 100), 94);
  assert.equal(more(forecast.stockValue, base.stockValue), 5);
  assert.equal(more(everywhere.stockValue, late.stockValue), 17);

  // Two more weeks of stock, only on the shelves that ran out in the winter tuning weeks
  const winter = { ...data, weeks: data.weeks.slice(0, data.testStart), testStart: data.validationStart };
  const before = new Set(runScenario(winter, base.settings).shelves.filter((s) => s.missed).map((s) => s.shelf.id));
  assert.ok(late.shelves.filter((s) => s.missed).every((s) => !before.has(s.shelf.id)));
  let missed = 0, value = 0;
  for (const shelf of data.shelves) {
    const run = replayShelf(data, shelf, { ...late.settings, buffer: before.has(shelf.id) ? 10 : 8 });
    missed += run.missed;
    value += run.weeks.reduce((sum, w) => sum + w.value, 0) / late.count;
  }
  assert.equal(missed, 17);
  assert.equal(more(value, late.stockValue), 6);

  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const { shelf } of late.shelves.filter((s) => s.missed)) {
    const pace = mean(shelf.sales.slice(data.testStart)) / mean(shelf.sales.slice(0, data.validationStart));
    assert.ok(pace > 1.9 && pace < 4, shelf.id + " " + pace);
  }

  const week = late.shelves.find((s) => s.shelf.id === EXAMPLE.id).weeks[EXAMPLE.week];
  assert.deepEqual([week.target, week.opening + week.received, week.ordered], [EXAMPLE.target, EXAMPLE.shelf, EXAMPLE.order]);
  assert.equal(EXAMPLE.target - EXAMPLE.shelf - EXAMPLE.coming, EXAMPLE.order);
  assert.equal(new Set(CUES.map((cue) => cue.id)).size, CUES.length);
});

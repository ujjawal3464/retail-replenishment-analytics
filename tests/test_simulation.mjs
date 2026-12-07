import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, configure, createSimulation, incomingUnits } from "../docs/sim-model.mjs";

test("opening truck places physical units on the shelf in batches", () => {
  const state = createSimulation(8);
  advance(state, 1);
  assert.equal(state.onHand, 0);
  assert.equal(incomingUnits(state), 8);
  advance(state, 1.3);
  assert.equal(state.onHand, 2);
  assert.equal(incomingUnits(state), 6);
  advance(state, 3.35);
  assert.equal(state.onHand, 8);
  assert.equal(incomingUnits(state), 0);
});

test("shoppers trigger a reorder at the threshold and a second delivery replenishes stock", () => {
  const state = createSimulation(8);
  advance(state, 16);
  assert.equal(state.sold, 4);
  assert.equal(state.shoppers.filter((shopper) => shopper.outcome === "holding").length, 1);
  assert.equal(state.onHand, 3);
  assert.equal(incomingUnits(state), 5);
  assert.equal(state.orderSequence, 2);
  advance(state, 5);
  assert.equal(state.orderSequence, 2);
  advance(state, 5);
  assert.ok(state.received > 8);
  assert.ok(state.onHand > 0);
});

test("a longer wait and faster purchasing can produce missed sales without negative inventory", () => {
  const state = createSimulation(8);
  configure(state, { lead: 12, demand: "busy" });
  advance(state, 90);
  assert.ok(state.missed > 0);
  const held = state.shoppers.filter((shopper) => shopper.outcome === "holding").length;
  assert.equal(state.onHand + held, state.received - state.sold);
  assert.ok(state.series.every((point) => point.onHand >= 0 && point.onHand <= 8));
});

test("changing the delivery setting leaves already placed orders due as scheduled", () => {
  const state = createSimulation(8);
  advance(state, 16);
  const due = state.orders[0].due;
  configure(state, { lead: 12 });
  assert.equal(state.orders[0].due, due);
  assert.throws(() => configure(state, { threshold: 8 }), RangeError);
});

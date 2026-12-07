export const timing = Object.freeze({ truckParking: .65, firstDrop: 1.8, batch: 1.12, exit: .9,
  firstShopper: 4.7, pickup: 1.2, checkout: 2.18, visit: 2.95 });
export const demandIntervals = Object.freeze({ quiet: 3.75, steady: 2.45, busy: 1.2 });
export const defaults = Object.freeze({ threshold: 3, lead: 6, demand: "steady" });

export function createSimulation(target, settings = defaults) {
  const state = {
    time: 0, target, settings: { ...settings }, onHand: 0, sold: 0, missed: 0, received: 0,
    nextShopperAt: timing.firstShopper, shopperSequence: 0, orderSequence: 0,
    orders: [], shoppers: [], delivery: null, lastOrderAt: null,
    events: [], series: [{ time: 0, onHand: 0 }], eventSequence: 0,
  };
  enqueue(state, target, .38, true);
  return state;
}

export function incomingUnits(state) {
  return state.orders.reduce((total, order) => total + order.remaining, 0);
}

function log(state, kind, text) {
  state.events.push({ id: ++state.eventSequence, time: state.time, kind, text });
  if (state.events.length > 24) state.events.shift();
}

function updateStock(state, change) {
  state.onHand += change;
  state.series.push({ time: state.time, onHand: state.onHand });
  if (state.series.length > 180) state.series.shift();
}

function enqueue(state, quantity, due, initial = false) {
  const order = { id: ++state.orderSequence, quantity, remaining: quantity, due, initial };
  state.orders.push(order);
  state.orders.sort((first, second) => first.due - second.due);
  if (initial) {
    log(state, "truck", `Opening delivery scheduled · ${quantity} units`);
  } else {
    state.lastOrderAt = state.time;
    log(state, "order", `Reordered ${quantity} units · due in ${state.settings.lead}s`);
  }
}

function checkReorder(state) {
  const position = state.onHand + incomingUnits(state);
  if (position <= state.settings.threshold) {
    enqueue(state, state.target - position, state.time + state.settings.lead);
  }
}

export function configure(state, settings) {
  const { threshold, lead, demand } = { ...state.settings, ...settings };
  if (!Number.isInteger(threshold) || threshold < 1 || threshold >= state.target
      || !Number.isFinite(lead) || lead < 1 || !Object.hasOwn(demandIntervals, demand)) {
    throw new RangeError("Reorder point, delivery time, or demand is out of range.");
  }
  if (demand !== state.settings.demand && state.time >= timing.firstShopper) {
    state.nextShopperAt = state.time + demandIntervals[demand];
  }
  state.settings = { threshold, lead, demand };
  checkReorder(state);
}

function arrive(state) {
  const order = state.orders[0];
  state.delivery = {
    order, started: state.time, nextDrop: state.time + timing.firstDrop,
    parkedUntil: state.time + timing.firstDrop + (Math.ceil(order.quantity / 2) - 1) * timing.batch + .2,
  };
  log(state, "truck", `Truck at the dock · ${order.quantity} units to unload`);
}

function shelve(state) {
  const { order } = state.delivery;
  const count = Math.min(2, order.remaining);
  order.remaining -= count;
  state.received += count;
  updateStock(state, count);
  log(state, "stock", `Shelved ${count} ${count === 1 ? "unit" : "units"} · ${state.onHand} on hand`);
  state.delivery.nextDrop += timing.batch;
  if (!order.remaining) state.orders.splice(state.orders.indexOf(order), 1);
}

function enter(state) {
  const id = ++state.shopperSequence;
  state.shoppers.push({ id, started: state.time, pickAt: state.time + timing.pickup,
    checkoutAt: state.time + timing.checkout, leaveAt: state.time + timing.visit, outcome: null });
  state.nextShopperAt += demandIntervals[state.settings.demand];
}

function pick(state, shopper) {
  if (state.onHand > 0) {
    shopper.outcome = "holding";
    shopper.pickedFrom = state.onHand - 1;
    updateStock(state, -1);
    log(state, "buy", `Shopper takes 1 unit · ${state.onHand} left`);
  } else {
    shopper.outcome = "missed";
    state.missed += 1;
    log(state, "miss", "Empty shelf · shopper leaves without the item");
  }
  checkReorder(state);
}

function settlePurchase(state, shopper) {
  shopper.outcome = "bought";
  state.sold += 1;
  log(state, "buy", "Checkout · 1 unit purchased");
}

function nextEvent(state) {
  const events = [];
  const delivery = state.delivery;
  if (delivery) {
    if (delivery.order.remaining) events.push([delivery.nextDrop, () => shelve(state)]);
    else events.push([delivery.parkedUntil + timing.exit, () => { state.delivery = null; }]);
  } else if (state.orders.length) {
    events.push([Math.max(state.time, state.orders[0].due), () => arrive(state)]);
  }
  events.push([state.nextShopperAt, () => enter(state)]);
  for (const shopper of state.shoppers) {
    if (shopper.outcome === null) events.push([shopper.pickAt, () => pick(state, shopper)]);
    else if (shopper.outcome === "holding") events.push([shopper.checkoutAt, () => settlePurchase(state, shopper)]);
    else events.push([shopper.leaveAt, () => { state.shoppers.splice(state.shoppers.indexOf(shopper), 1); }]);
  }
  return events.reduce((first, event) => event[0] < first[0] ? event : first);
}

export function advance(state, seconds) {
  const until = state.time + seconds;
  let [time, run] = nextEvent(state);
  while (time <= until) {
    state.time = time;
    run();
    [time, run] = nextEvent(state);
  }
  state.time = until;
}

export function stepToNextEvent(state) {
  const [time] = nextEvent(state);
  advance(state, time - state.time + 1e-7);
}

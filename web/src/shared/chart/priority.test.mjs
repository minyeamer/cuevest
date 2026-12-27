import test from "node:test";
import assert from "node:assert/strict";
import { markerPriority } from "./priority.ts";
test("each overlapping day follows legend priority without dropping details", () => {
  const data = {
    trades: [{ buying: true }, { buying: false }],
    dates: [{ peer: true }, { peer: false }],
  };
  assert.equal(markerPriority(data, true, true), 0);
  assert.equal(data.trades.length, 2);
  data.trades.shift();
  assert.equal(markerPriority(data, true, true), 1);
  data.trades.shift();
  assert.equal(markerPriority(data, true, true), 2);
  data.dates.pop();
  assert.equal(markerPriority(data, true, true), 3);
  assert.equal(markerPriority(undefined, true, true), 4);
  assert.equal(markerPriority(undefined, false, true), 5);
  assert.equal(markerPriority(undefined, false, false), -1);
});

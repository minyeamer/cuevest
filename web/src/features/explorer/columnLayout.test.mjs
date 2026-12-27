import test from "node:test";
import assert from "node:assert/strict";
import { layout, move, validLayout } from "./columnLayout.ts";
test("mixed column ordering survives serialization and old preferences", () => {
  const p = {
    hidden: ["sector"],
    extra: [
      { name: "cap", source: "MA_GAP(20)", digits: 3, format: "percent" },
    ],
  };
  const original = layout(p);
  assert.equal(original.at(-1), "col:cap");
  const order = move(original, "col:cap", "cap");
  const saved = JSON.parse(JSON.stringify({ ...p, order }));
  assert.ok(validLayout(saved));
  assert.equal(layout(saved)[2], "col:cap");
  assert.equal(layout(saved)[3], "cap");
  assert.deepEqual(move(order, "col:cap", "chart"), original);
  assert.equal(saved.extra[0].digits, 3);
  assert.equal(
    validLayout({ ...p, extra: [{ name: "test", source: "unknown" }] }),
    false,
  );
});

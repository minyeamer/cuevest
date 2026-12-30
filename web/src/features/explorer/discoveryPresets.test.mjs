import test from "node:test";
import assert from "node:assert/strict";
import { discoveryPresets } from "./discoveryPresets.ts";
import { valid, satisfies } from "./screening.ts";
import { prepare } from "./indicators.ts";

test("discovery screens have distinct, restorable filters and a valid sorting rule", () => {
  const screens = Object.values(discoveryPresets).flat();
  const filters = new Set();
  for (const screen of screens) {
    const rules = JSON.parse(JSON.stringify(screen.rules));
    assert.ok(
      rules.length && rules.every((r) => valid(r) && !prepare(r).error),
      screen.name,
    );
    assert.ok(
      !satisfies(
        rules,
        rules.map(() => null),
        false,
      ),
      screen.name,
    );
    filters.add(JSON.stringify(rules));
  }
  assert.equal(filters.size, screens.length);
});

import test from "node:test";
import assert from "node:assert/strict";
import { chartWindow } from "./chartWindow.ts";
import {
  publicationTime,
  newsDay,
  recentDays,
} from "../../shared/news/story.ts";
test("historical stories have room for subsequent sessions", () => {
  const bars = Array.from({ length: 400 }, (_, i) => ({
    day: String(100 + i),
  }));
  const result = chartWindow(bars, 90, "200");
  assert.equal(result.bars.length, 90);
  assert.equal(result.bars[30].day, result.anchor);
  assert.equal(result.bars.at(-1).day, "259");
  assert.equal(chartWindow(bars, 0, "200").bars.length, 400);
  assert.equal(chartWindow(bars, 30, "498").bars.at(-1).day, "499");
});
test("resolve non-trading days but never attach future news to a previous close", () => {
  const bars = [{ day: "2025-03-07" }, { day: "2025-03-10" }];
  assert.equal(chartWindow(bars, 30, "2025-03-08").anchor, "2025-03-10");
  assert.equal(chartWindow(bars, 30, "2025-03-11").anchor, "");
  assert.equal(chartWindow(bars, 30, "2025-02-28").anchor, "");
  assert.equal(publicationTime("2025-03-11T02:00Z").et, "2025-03-10 22:00 ET");
  assert.equal(newsDay("2025-03-11T02:00Z"), "2025-03-10");
  assert.deepEqual(recentDays(7, new Date("2025-03-11T02:00Z")), {
    from: "2025-03-04",
    to: "2025-03-10",
  });
});

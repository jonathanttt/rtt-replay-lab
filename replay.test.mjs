import test from "node:test";
import assert from "node:assert/strict";
import { compare, replay, percentile } from "./replay.mjs";
import { scenarios as s } from "./scenarios.mjs";

const row = (w, policy, options) => compare(w, options).find((r) => r.policy === policy);
test("equal minima and means hide distinct tails", () => {
  const pair = s.persistent[0];
  assert.deepEqual(
    pair.map((xs) => percentile(xs, 0.95)),
    [6, 22],
  );
  for (const p of ["bestEver", "recentMin", "recentMean"]) {
    assert.equal(row(s.persistent, p).missPct, 5);
  }
});
test("null control and permutation symmetry", () => {
  for (const r of compare(s.control)) assert.equal(r.switchesPerRun, 0);
  for (const w of Object.values(s))
    assert.deepEqual(compare(w), compare(w.map(([a, b]) => [b, a])));
});
test("a changed future window does not change its own decision", () => {
  const choice = (w) => replay(w, "recentP95", { initial: 1 }).decisions[0].path;
  assert.equal(choice(s.persistent), choice(s.alternating));
  assert.equal(choice(s.persistent), 0);
});
test("p95 loses after reversals and at a tighter deadline", () => {
  assert.equal(row(s.persistent, "recentP95").missPct, 0);
  assert.equal(row(s.alternating, "recentP95").missPct, 10);
  assert.equal(row(s.persistent, "recentP95", { limit: 4 }).missPct, 50);
  assert.equal(row(s.persistent, "recentMiss", { limit: 4 }).missPct, 10);
});
test("one switch pause, no dropped observations", () => {
  const r = replay(s.persistent, "recentP95", { initial: 1, switchMs: 20 });
  assert.equal(r.samples.length, 300);
  assert.equal(r.samples.filter((v) => v > 10).length, 1);
});
test("reject malformed traces and configuration", () => {
  assert.throws(() =>
    compare([
      [[1], [2]],
      [[1], []],
    ]),
  );
  assert.throws(() => compare(s.control, { limit: NaN }));
});

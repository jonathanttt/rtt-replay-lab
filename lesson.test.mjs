import test from "node:test";
import assert from "node:assert/strict";
import { lesson } from "./lesson.mjs";
import { replay, strategies } from "./replay.mjs";
import { scenarios } from "./scenarios.mjs";

test("a 10 ms budget favors A, but a 4 ms budget favors B by missed deadlines", () => {
  const [normal] = lesson(scenarios.persistent);
  assert.deepEqual(normal.prior, [
    { mean: 4, p95: 6, misses: 0, total: 100 },
    { mean: 4, p95: 22, misses: 10, total: 100 },
  ]);
  assert.deepEqual([normal.t, normal.from, normal.path, normal.misses], [1, 1, 0, 0]);
  const [tight] = lesson(scenarios.persistent, { limit: 4 });
  assert.equal(tight.path, 0);
  assert.equal(tight.misses, 50);
  const [adaptive] = lesson(scenarios.persistent, { limit: 4, policy: "recentMiss" });
  assert.deepEqual(adaptive.scores, [0.5, 0.1]);
  assert.equal(adaptive.path, 1);
  assert.equal(adaptive.misses, 10);
});

test("a reversal can invalidate the prior window's choice", () => {
  const [first, second] = lesson(scenarios.alternating);
  assert.deepEqual(first.scores, [6, 22]);
  assert.deepEqual(first.actual.map((path) => path.p95), [22, 6]);
  assert.equal(first.misses, 10);
  assert.deepEqual(second.prior, first.actual);
  assert.deepEqual([second.from, second.path], [0, 1]);
});

test("frames keep raw probes separate from costs and preserve unequal window lengths", () => {
  const windows = [
    [[2], [12]],
    [[2, 4], [8, 8]],
    [[4, 6, 2], [6, 6, 6]],
  ];
  const original = structuredClone(windows);
  const [first, second] = lesson(windows, { switchMs: 3, limit: 4 });
  assert.deepEqual(first.charged, [5, 4]);
  assert.equal(first.actual[0].misses, 0);
  assert.equal(first.misses, 1);
  assert.deepEqual(second.charged, [4, 6, 2]);
  assert.equal(second.misses, 1);
  assert.deepEqual(windows, original);
});

test("every preset, policy and starting path reproduces the replay engine", () => {
  for (const windows of Object.values(scenarios)) {
    for (const policy of Object.keys(strategies)) {
      for (const initial of [0, 1]) {
        for (const limit of [4, 10]) {
          for (const switchMs of [0, 20]) {
            const options = { limit, switchMs, initial };
            const frames = lesson(windows, { policy, ...options });
            const expected = replay(windows, policy, options);
            assert.equal(frames.length, windows.length - 1);
            assert.deepEqual(frames.flatMap((f) => f.charged), expected.samples);
            for (const [i, frame] of frames.entries()) {
              const { from, prior, actual, total, charged, ...decision } = frame;
              assert.deepEqual(decision, expected.decisions[i]);
              assert.equal(from, i === 0 ? initial : frames[i - 1].path);
              assert.equal(total, charged.length);
              assert.equal(actual[frame.path].total, total);
              assert.equal(prior[from].total, windows[i][from].length);
              assert.equal(frame.misses, charged.filter((ms) => ms > limit).length);
            }
          }
        }
      }
    }
  }
});

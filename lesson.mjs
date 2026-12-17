import { percentile, replay } from "./replay.mjs";

function describe(pair, limit) {
  return pair.map((xs) => ({
    mean: xs.reduce((sum, ms) => sum + ms, 0) / xs.length,
    p95: percentile(xs, 0.95),
    misses: xs.filter((ms) => ms > limit).length,
    total: xs.length,
  }));
}

// Each frame explains a single replay decision. The warm-up window is prior
// evidence for the first frame. Only the chosen path pays a switching cost.
export function lesson(
  windows,
  { limit = 10, switchMs = 0, policy = "recentP95", initial = 1 } = {},
) {
  const { decisions, samples } = replay(windows, policy, { limit, switchMs, initial });
  let offset = 0;
  return decisions.map(({ t, path, switched, scores, misses }, index) => {
    const from = index === 0 ? initial : decisions[index - 1].path;
    const total = windows[t][path].length;
    const charged = samples.slice(offset, offset + total);
    offset += total;
    return {
      t, from, path, switched, scores,
      prior: describe(windows[t - 1], limit),
      actual: describe(windows[t], limit),
      misses, total, charged,
    };
  });
}

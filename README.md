# RTT Replay Lab

**Compute Lab 01 / 09** · [Open demo](https://jonathanttt.github.io/rtt-replay-lab/) · [All labs](https://github.com/jonathanttt/compute-lab-integration#lab-directory) · [02 Desktop lending →](https://github.com/jonathanttt/desktop-lending-guard)

How often does a good average hide a slow reply?

## Import a measured trace

Run `node capture.mjs probes.json` in [Multi-NIC Path Selector](https://github.com/jonathanttt/multi-nic-path-selector) for real UDP loopback exchanges with synthetic delay and missing replies. The capture CLI also accepts an explicit private LAN configuration. Select the exported file in this demo or the [integrated lab](https://jonathanttt.github.io/compute-lab-integration/). The browser reads the file locally. The raw CLI window format below remains separate.

This importer accepts 18–200 rows of `compute-lab.probes.v1` in up to 128 KiB. It compares Ethernet and Wi-Fi only. Six consecutive rounds form one window. Only complete windows count. The page reports excluded trailing rounds, per-path missing replies and how many zero readings were raised to 0.001 ms. The first window warms up the policies. A path with no valid replies in all complete windows could be absent or disconnected, so the comparison is rejected.

For this replay only, each missing reply becomes a **161 ms penalty** beyond both the capture timeout and the browser's 1–25 ms deadline range. It affects the next decision and counts as a miss when selected for scoring. No missing reply is silently dropped or attributed to a specific cause. With six observations the nearest-rank p95 equals the maximum, including penalties. Compare policy miss rates rather than interpreting these penalty-adjusted values as physical latency.

**[Open the interactive demo ↗](https://jonathanttt.github.io/rtt-replay-lab/)** · Runs locally in your browser using the same model as the CLI. No setup required.

Can the same minimum and average RTT hide a deadline problem? Run deterministic two-path experiments with Node.js 22. No dependencies, network traffic or installations.

```sh
node --test
node run.mjs
node run.mjs 4 20
node run.mjs 10 0 trace.json
```

Arguments are the strict deadline in milliseconds, a switch pause in milliseconds and an optional JSON file. A tiny valid file is `[[[2,6],[2,22]],[[3,5],[2,24]]]`. Each window contains two equal-length arrays of positive RTT samples in ms. Both paths are observable throughout. Missing data and timeouts require a separate model. Do not silently remove them from live traces.

## Experiment

The animated lesson starts on B. The two dots illustrate one round trip at each
path's previous-window p95, with time slowed to fit the screen. The dots are
illustrations of the statistic. On a missing reply, the dot disappears and the
importer applies a 161 ms penalty. The grid then shows the next batch in sample
order. Only the selected path incurs a switch pause. The other grid shows raw
probe values. Use pause, replay, skip or the batch arrows to inspect one decision
at a time. With reduced motion enabled the player opens on the result.

Try the 10 ms example, change to 4 ms, then select the miss-rate policy.
The top row offers five named scenarios with explanations. The reversal opens
at its final change. The lesson's deadline controls preserve the scenario and
batch. The advanced chart's example buttons restore the persistent scenario
and zero switch cost.
The chart below the lesson combines both starting paths.

A steady link has 50 samples at 2 ms and 50 at 6 ms. A spiky one has 90 at 2 ms and 10 at 22 ms. Both average 4 ms with a best of 2 ms. Their nearest-rank p95 values are 6 and 22 ms. The first window warms up the estimator. Before each new window, select a path from earlier probes. Stay on ties. Start once on each path, pool individual observations and report switches per run. A switch pause only charges the first observation on the new path. This is a sensitivity check with a fixed sample order.

| Scenario | Best so far | Last-window p95 | Last-window miss rate |
|---|---:|---:|---:|
| Identical paths | 0% | 0% | 0% |
| Persistent difference | 5% | 0% | 0% |
| Alternating winner | 5% | 10% | 10% |
| Rare 202 ms spike | 0.5% | 1% | 0% |

Cells give the fraction above 10 ms with no switch pause. Also compare fixed routing, recent minimum and recent mean. Try a 4 ms deadline. On the persistent case p95 now misses 50% while recent miss rate misses 10%. At 1% spikes even p99 can hide a problem.

## Boundaries

This isolates signal choice using synthetic RTT. It does not measure packet jitter directly, run an LLM, reproduce an entire scheduler or prove a deployment win. A stage transfer can involve payload serialization, queueing, retransmission and compute. A future test should record actual per-stage completion and inter-token latency with fixed model, context, load and concurrency. Compare with [C3](https://www.usenix.org/conference/nsdi15/technical-sessions/presentation/suresh) and [Tower Peak EWMA](https://docs.rs/tower/latest/src/tower/load/peak_ewma.rs.html) when request load is available.

Motivation came from reading [Mesh-LLM's peer RTT update](https://github.com/Mesh-LLM/mesh-llm/blob/a0337fbd0c5387b98a3f747047a51c03f90c838b/mesh/crates/mesh-llm-host-runtime/src/mesh/node.rs#L1251-L1278) and the [Skippy network estimate](https://github.com/Mesh-LLM/skippy/blob/0888ca19a3d8d6bcd11e85879ba5dbdbce8d3599/crates/skippy-coordinator/src/topology.rs#L656-L662). This implementation stands alone.

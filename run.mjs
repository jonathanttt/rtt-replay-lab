import { readFileSync } from "node:fs";
import { compare } from "./replay.mjs";
import { scenarios } from "./scenarios.mjs";

const [limit = "10", switchMs = "0", file] = process.argv.slice(2);
const inputs = file ? { custom: JSON.parse(readFileSync(file, "utf8")) } : scenarios;
const options = { limit: Number(limit), switchMs: Number(switchMs) };
const results = Object.fromEntries(
  Object.entries(inputs).map(([key, windows]) => [key, compare(windows, options)]),
);
console.log(JSON.stringify({ options, results }, null, 2));

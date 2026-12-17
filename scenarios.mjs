// Only a window's distribution matters for these policies without a switch pause.
// Keep the exact ordering visible so switch-cost experiments are reproducible.
const copies = (n, ms) => Array(n).fill(ms);
const steady = [...copies(50, 2), ...copies(50, 6)];
const spiky = [...copies(90, 2), ...copies(10, 22)];
const rare = [...copies(99, 2), 202];
const identical = [steady, steady];
const mixed = [steady, spiky];
const reversed = [spiky, steady];

export const scenarios = {
  control: [identical, identical, identical],
  persistent: [mixed, mixed, mixed, mixed],
  reversal: [identical, identical, mixed, mixed, reversed],
  alternating: [mixed, reversed, mixed, reversed, mixed],
  rare: [
    [steady, rare],
    [steady, rare],
    [steady, rare],
  ],
};

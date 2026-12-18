import { compare } from "./replay.mjs";
import { scenarios } from "./scenarios.mjs";
import { importProbes } from "./probes.mjs";
import { createPlayer } from "./player.mjs";

const lab = document.querySelector("#lab");
const labels = {
  fixed: "固定路徑", bestEver: "歷史最低", recentMin: "近期最低",
  recentMean: "近期平均", recentP95: "近期 p95", recentMiss: "近期超標率",
};
const descriptions = {
  persistent: "兩路平均都是 4 ms。A 有一半落在 6 ms，B 有一成升到 22 ms。",
  control: "兩路完全相同，用來檢查同分時是否偏向某一路。",
  reversal: "先讓兩路相同，再讓 B 出現尖峰，最後一窗換成 A 出現尖峰。",
  alternating: "A、B 每窗互換延遲分布。依上一窗做決策，可能每次都慢一步。",
  rare: "B 每 100 筆只有 1 筆高達 202 ms。p95 看不見這個尖峰。",
};
lab.innerHTML = `
<style>
  #lab .rr-chart { margin:18px 0 14px; font-variant-numeric:tabular-nums; }
  #lab .rr-line { display:grid;grid-template-columns:6em minmax(0,1fr) 5em;gap:12px;align-items:center;font-size:14px; }
  #lab .rr-line strong { text-align:right; font-family:var(--rr-mono); }
  #lab .rr-axis { display:flex; justify-content:space-between; color:var(--muted); font-size:12px; }
  #lab .rr-track { padding:13px 0;background:linear-gradient(to right,#2b3844 1px,transparent 1px) 0 0/25% 100%;border-right:1px solid #2b3844; }
  #lab .rr-fill { height:16px;background:var(--blue);border-radius:0 4px 4px 0;transition:width 160ms; }
  #lab .rr-fill[data-best=true] { background:var(--rr-ok); }
  #lab .rr-fill[data-zero=true] { width:0;border-left:3px solid var(--rr-ok); }
  #lab .rr-kpi { color:var(--rr-ok);font-family:var(--rr-mono);font-variant-numeric:tabular-nums; }
  #lab .rr-info { font-size:14px;line-height:1.7;margin:0; }
  #lab .rr-setting { display:grid;gap:8px; }
  #lab .rr-setting output { color:var(--ink);font-variant-numeric:tabular-nums; }
  #lab .rr-setting input { width:100%;accent-color:var(--accent);padding:0; }
  #lab .rr-actions { display:flex;gap:8px;flex-wrap:wrap; }
  #lab .rr-actions button { font-size:14px;flex:1;white-space:nowrap; }
  #lab .rr-grid { align-items:start; }
  #lab .rr-grid > * { min-width:0; }
  @media (max-width:560px) {
    #lab .rr-line { grid-template-columns:5.2em minmax(0,1fr) 4.5em;gap:5px;font-size:12px; }
    #lab .rr-axis { font-size:10px; }
    #lab .rr-axis span:nth-child(even) {display:none}
  }
  @media (prefers-reduced-motion:reduce) { #lab .rr-fill { transition:none; } }
</style>
<section id="rr-cases" aria-label="情境選擇">
  <div class="rr-case-bar"><strong>選情境</strong>
    <button data-example="persistent">B 偶爾變慢</button>
    <button data-example="reversal">最後一批反轉</button>
    <button data-example="alternating">輪流變慢</button>
    <button data-example="rare">百次慢一次</button>
    <button data-example="control">兩路都一樣</button>
    <button data-example="imported" hidden>匯入的紀錄</button>
  </div>
  <p id="rr-story"></p>
</section>
<section id="rr-player" aria-label="封包來回與路徑選擇"></section>
<details id="rr-analysis" open><summary>進階實驗　·　比較六種策略、改變網路或匯入資料</summary>
<div class="workspace rr-grid">
  <section class="panel">
    <div class="row">
      <div><div class="eyebrow" id="rr-source">合成 RTT · 雙路回放</div><h2>六種選路策略的超標率</h2></div>
      <div><div class="muted rr-info">最低超標率</div><div class="metric rr-kpi" id="rr-best"></div></div>
    </div>
    <p id="rr-description" class="muted rr-info"></p>
    <div class="rr-chart" aria-label="超標率長條圖，數值越小越好" role="group">
      <div class="rr-line" aria-hidden="true"><span>策略</span><div class="rr-axis"></div><strong>超標率 ↓</strong></div>
      <div id="rr-bars"></div>
    </div>
    <div class="tip" aria-live="polite" id="rr-result"></div>
    <p class="muted rr-info" style="margin-top:14px" id="rr-note"></p>
  </section>
  <aside class="panel stack">
    <h2>調整條件</h2>
    <label class="rr-setting">回放情境
      <select id="rr-scenario">
        <option value="persistent">穩定分布與反覆尖峰</option>
        <option value="reversal">尾端延遲反轉</option>
        <option value="alternating">逐窗交替</option>
        <option value="rare">1% 極端尖峰</option>
        <option value="control">相同路徑對照組</option>
        <option value="imported" id="rr-imported" disabled>本機匯入</option>
      </select>
    </label>
    <label class="rr-setting">匯入第 4 個實驗的 probes.json
      <input type="file" accept=".json" id="rr-upload" style="min-width:0">
    </label>
    <small id="rr-report" role="status">檔案由瀏覽器讀取，不上傳。只比較 Ethernet 和 Wi-Fi。</small>
    <a href="https://jonathanttt.github.io/compute-lab-integration/">整合實驗 ↗</a>
    <label class="rr-setting"><span class="row">Deadline <output id="rr-limit-val" for="rr-limit"></output></span>
      <input type="range" id="rr-limit" min="1" max="25" value="10" step="1">
    </label>
    <label class="rr-setting"><span class="row">切路成本 <output id="rr-cost-val" for="rr-cost"></output></span>
      <input type="range" id="rr-cost" min="0" max="50" value="0" step="1">
    </label>
    <p class="muted rr-info">只有切路後的第一筆 RTT 會加上成本。嚴格超過 Deadline 才算超標。</p>
    <h3>試試排名反轉</h3>
    <p class="rr-info">比較同一批穩定與尖峰資料，觀察近期 p95 和固定路徑的差距。</p>
    <div class="rr-actions"><button type="button" data-limit="4">4 ms</button><button type="button" data-limit="10">10 ms</button></div>
    <small class="muted">範例會重設情境與切路成本。</small>
  </aside>
</div></details>`;

const byId = id => lab.querySelector("#rr-" + id);
const scenario = byId("scenario"), deadline = byId("limit"), cost = byId("cost");
const rows = new Map();
for (const [key, name] of Object.entries(labels)) {
  const row = document.createElement("div");
  row.className = "rr-line";
  row.innerHTML = '<span></span><div class="rr-track" aria-hidden="true"><div class="rr-fill"></div></div><strong></strong>';
  row.firstElementChild.textContent = name;
  byId("bars").append(row);
  rows.set(key, row);
}

const player = createPlayer(byId("player"), limit => {
  deadline.value = limit;
  render();
});
const explanations = {
  persistent:"一台電腦可以走 A 或 B 連到同一台伺服器。兩路平均都要 4 ms。A 最慢 6 ms，B 每 100 筆有 10 筆要等 22 ms。試著把期限從 10 ms 改到 4 ms。",
  reversal:"前兩批兩路相同，第 3、4 批 B 偶爾變慢，第 5 批卻換成 A 變慢。先看第 4 批怎麼決定第 5 批，再回上一批比較。",
  alternating:"第 1 批 B 比較容易突然變慢，第 2 批換成 A，第 3 批又換回 B。按下一批，看根據上一批選路會不會每次都慢一步。",
  rare:"B 有 99 筆只要 2 ms，唯一慢的那筆卻要 202 ms。第 95 筆仍然很快。試著比較「看 p95」和「看超標率」。",
  control:"A、B 每批的 100 筆完全一樣，兩路各有一半要 2 ms、一半要 6 ms。看看系統遇到同分時，會不會白白換路。",
  imported:"用你匯入的有線和 Wi-Fi 探測值，每 6 輪一批。缺少回覆的探測記為 161 ms 罰分。"
};
const examples=lab.querySelectorAll("[data-example]");
for (const button of examples) button.onclick=()=>{
  scenario.value=button.dataset.example;
  render();
};
let imported;
function render() {
  const trace = scenario.value === "imported" ? imported : null;
  const windows = trace ? trace.windows : scenarios[scenario.value];
  const limit = deadline.valueAsNumber, switchMs = cost.valueAsNumber;
  const stats = compare(windows, { limit, switchMs });
  byId("story").textContent=explanations[scenario.value];
  for (const b of examples) {
    b.hidden=b.dataset.example==="imported" && !imported;
    b.setAttribute("aria-pressed",String(b.dataset.example===scenario.value));
  }
  player.configure(windows, { limit, switchMs, source: trace?.source ?? scenario.value });
  const minimum = Math.min(...stats.map(x => x.missPct));
  const maximum = Math.max(...stats.map(x => x.missPct));
  const scale = [1, 5, 10, 20, 40, 60, 80, 100].find(x => x >= maximum);
  byId("limit-val").textContent = limit + " ms";
  byId("cost-val").textContent = switchMs + " ms";
  byId("best").textContent = minimum + "%";
  byId("source").textContent = trace ? (trace.source==="lan"?"LAN 探測":"回環 UDP · 注入延遲") : "合成 RTT · 雙路回放";
  byId("description").textContent = trace
    ? "完整窗採用 "+trace.used+" 輪。A Ethernet 未回覆 "+trace.missing[0]+" 次，B Wi-Fi 未回覆 "+trace.missing[1]+" 次。末尾不足一窗略過 "+trace.tail+" 輪。未回覆以 161 ms 罰分計入超標，這不是實測 RTT。"+trace.zero+" 筆零值以 0.001 ms 處理。中繼不參與比較。"
    : descriptions[scenario.value];
  lab.querySelector(".rr-axis").replaceChildren(...[0, 1, 2, 3, 4].map(i => {
    const tick = document.createElement("span");
    tick.textContent = i * scale / 4 + "%";
    return tick;
  }));
  for (const { policy, missPct } of stats) {
    const row = rows.get(policy);
    const bar = row.querySelector(".rr-fill");
    bar.style.width = 100 * missPct / scale + "%";
    bar.dataset.best = missPct === minimum;
    bar.dataset.zero = missPct === 0;
    row.lastElementChild.textContent = missPct + "%";
    row.lastElementChild.classList.toggle("rr-kpi", missPct === minimum);
  }
  const p95 = stats.find(x => x.policy === "recentP95");
  const fixed = stats.find(x => x.policy === "fixed");
  const delta = Number((p95.missPct - fixed.missPct).toFixed(3));
  const gap = delta ? (delta < 0 ? "低 " : "高 ") + Math.abs(delta) + " 個百分點" : "相同";
  const insight = scenario.value === "persistent" && limit >= 2 && limit < 6
    ? "A 的 6 ms 樣本也會超標，較低的 p95 並不保證較少超標。"
    : scenario.value === "persistent" && limit >= 6 && limit < 22
      ? "A 的 6 ms 都在期限內，B 的 22 ms 尖峰仍會超標。"
      : "近期 p95 策略平均每次回放切路 " + p95.switchesPerRun + " 次。";
  byId("result").textContent = "近期 p95 與固定路徑相比，超標率" + gap + "。" + insight;
  const width = windows[0][0].length;
  byId("note").textContent = "每窗 " + width + " 筆。首窗暖機，依前窗資料選下一窗，同分留在原路。分別從 A、B 起跑，合併 " +
    (windows.length - 1) * 2 * width + " 筆評分。圖軸自動縮放。未執行模型推論。" +
    (trace ? "六筆的 p95 等於最大值，含逾時罰分。" : "");
}

byId("upload").onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.disabled=true;
  try {
    if(file.size>128*1024)throw Error("檔案超過 128 KiB。");
    imported=importProbes(JSON.parse(await file.text()));
    byId("imported").disabled=false;
    scenario.value="imported";
    byId("report").textContent="已匯入 "+imported.windows.length+" 個完整窗，僅在本頁使用。";
  } catch(error){
    imported=null;
    byId("imported").disabled=true;
    scenario.value="persistent";
    byId("report").textContent=(error instanceof SyntaxError?"JSON 格式錯誤。":error.message)+" 已切回合成情境。";
  } finally {
    e.target.value="";
    e.target.disabled=false;
    render();
  }
};

for (const field of [scenario, deadline, cost]) field.addEventListener("input", render);
for (const button of lab.querySelectorAll("[data-limit]")) {
  button.addEventListener("click", () => {
    scenario.value = "persistent";
    cost.value = "0";
    deadline.value = button.dataset.limit;
    render();
  });
}
render();

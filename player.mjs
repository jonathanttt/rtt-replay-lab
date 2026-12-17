import { lesson } from "./lesson.mjs";

const pathName = i => i === 0 ? "A" : "B";
const ms = x => Number(x.toFixed(3)) + " ms";
const percent = x => Number((x * 100).toFixed(1)) + "%";
const monitor = '<rect x="3" y="5" width="26" height="17" rx="3"/><path d="M16 22v5m-7 0h14"/>';
const server = '<rect x="4" y="4" width="24" height="10" rx="3"/><rect x="4" y="18" width="24" height="10" rx="3"/><path d="M9 9h1m-1 14h1M16 9h7m-7 14h7"/>';
function endpoint(icon, label) {
  return `<div class="rr-end"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${icon}</svg>${label}</div>`;
}
function track(id) {
  return `<div class="rr-lane" data-lane="${id}">
    <div class="rr-lane-label"><b>路徑 ${id}</b><span></span><strong></strong></div>
    <div class="rr-wire"><div class="rr-packet"></div></div>
  </div>`;
}
function result(id) {
  return `<div class="rr-outcome" data-outcome="${id}">
    <div class="row"><b>${id} <small></small></b><strong></strong></div>
    <div class="rr-cells" aria-hidden="true"></div>
  </div>`;
}

export function createPlayer(root, setExample) {
  root.innerHTML = `
  <div class="rr-stage">
    <div class="row rr-top">
      <div class="rr-phase"><span>1　看上一批</span><span>2　選路</span><span>3　驗證下一批</span></div>
      <div class="rr-caption"></div>
    </div>
    <div class="rr-network">
      ${endpoint(monitor,"你的電腦")}
      <div>${track("A")}${track("B")}</div>
      ${endpoint(server,"伺服器")}
    </div>
    <div class="rr-say" role="status"></div>
    <div class="rr-rail"><div></div></div>
    <div class="row rr-transports">
      <div><button id="rr-play"></button><button id="rr-again">↻ 重播</button><button id="rr-skip">看結果</button></div>
      <div><button id="rr-prev" aria-label="上一批">‹</button><span id="rr-batch"></span><button id="rr-next" aria-label="下一批">›</button></div>
    </div>
  </div>
  <div class="rr-lesson panel">
    <div class="rr-choices">
      <div><h2>多久算超時？</h2>
        <div class="rr-group" role="group" aria-label="期限範例"><button data-demo="10">10 ms</button><button data-demo="4">4 ms</button></div>
      </div>
      <div><h2>依什麼選路？</h2>
        <div class="rr-group" role="group" aria-label="選路策略"><button data-rule="recentP95">看 p95</button><button data-rule="recentMiss">看超標率</button></div>
      </div>
    </div>
    <div class="rr-score">
      <div class="row"><h2>下一批有幾筆超時？</h2><small class="rr-key">綠色準時　橘色超時</small></div>
      ${result("A")}${result("B")}
    </div>
    <div class="rr-takeaway" aria-live="polite"></div>
  </div>
  <div class="rr-help"></div>`;
  const find = selector => root.querySelector(selector);
  const all = selector => Array.from(root.querySelectorAll(selector));
  const lanes = all(".rr-lane"), cards = all(".rr-outcome"), steps = all(".rr-phase span");
  const play = find("#rr-play"), prev = find("#rr-prev"), next = find("#rr-next");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let windows, options, frames, index = 0, policy = "recentP95", positions;
  let elapsed = 0, running = false, lastTime, raf, step;
  const chooseAt = 3600, verifyAt = 5600, finish = 8000;

  function prepare() {
    stop();
    frames = lesson(windows, { ...options, policy, initial: 1 });
    const f = frames[index], { source, limit, switchMs } = options;
    const imported = source === "lan" || source === "loopback";
    const origin = source === "lan" ? "LAN 回放" : source === "loopback" ? "回環回放" : "合成資料";
    find(".rr-caption").textContent = origin + " · 放慢示意 · 期限 " + ms(limit);
    find("#rr-batch").textContent = "第 " + f.t + " → " + (f.t + 1) + " 批";
    prev.disabled = !index;
    next.disabled = index === frames.length - 1;
    all("[data-rule]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.rule === policy)));
    all("[data-demo]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.demo === limit)));
    const rank = Math.ceil(f.prior[0].total * 0.95);
    find(".rr-help").textContent = "每條路各測 " + f.prior[0].total + " 次，由快到慢排，第 " + rank +
      " 筆就是 p95。動畫用這個時間示範一次來回。這趟從 B 起跑，下方統計合併從 A、B 起跑的兩趟。" +
      (imported ? " A 代表有線，B 代表 Wi-Fi。未回覆以 161 ms 計分。" : "") +
      (switchMs ? " 切路時第一筆多等 " + ms(switchMs) + "。" : "");
    positions = cards.map((card,i) => {
      const xs = i === f.path ? f.charged : windows[f.t][i];
      const grid = card.querySelector(".rr-cells");
      grid.replaceChildren();
      const counts = [0];
      for(const value of xs) {
        const dot = document.createElement("i");
        dot.className = value > limit ? "rr-late" : "";
        grid.append(dot);
        counts.push(counts.at(-1) + Number(value > limit));
      }
      return counts;
    });
    lanes.forEach((lane,i)=>{
      const info = f.prior[i];
      lane.querySelector("span").textContent = "平均 " + ms(info.mean) + "　超時 " + info.misses + "/" + info.total;
      lane.querySelector("strong").textContent = "p95　" + (imported && info.p95 === 161 ? "未回覆" : ms(info.p95));
    });
    elapsed = reduced.matches ? finish : 0;
    step = -1;
    paint();
    if(elapsed < finish) start();
  }

  function decision(f) {
    const [a,b] = f.scores;
    const what = policy === "recentP95" ? "p95" : "超標率";
    const unit = policy === "recentP95" ? ms : percent;
    const why = a === b ? "兩條路的" + what + "相同，留在原路。" :
      pathName(f.path) + " 的" + what + "較低（" + unit(f.scores[f.path]) + " < " + unit(f.scores[1 - f.path]) + "）。";
    return (f.switched ? "從 " + pathName(f.from) + " 切到 " : "繼續走 ") + pathName(f.path) + "。" + why +
      (f.switched && options.switchMs ? "第一筆加 " + ms(options.switchMs) + "。" : "");
  }
  function takeaway(f) {
    const alternative = 1 - f.path;
    const other = f.actual[alternative].misses;
    const intro = "選了 " + pathName(f.path) + "，" + f.total + " 筆裡有 " + f.misses + " 筆超時。";
    if (options.source === "persistent" && !options.switchMs) {
      if(options.limit === 10) return intro + "兩路平均都要 4 ms，但 B 有 10 筆要等 22 ms。試把期限改成 4 ms。";
      if(options.limit === 4) return intro + "A 有一半要 6 ms，B 有九成只要 2 ms。" +
        (policy === "recentP95" ? "試按「看超標率」，讓系統直接比較有幾筆來不及。" : "這次走 B，比走 A 少 40 筆超時。");
    }
    if(f.switched && options.switchMs) return intro + "已計入第一筆切路成本，另一條路顯示原始探測值。";
    if(options.source === "control")return intro + "兩路分數相同，所以保留原路，不用多花時間換路。";
    if(options.source === "rare" && options.limit >= 6)return intro + "B 的第 95 筆只要 2 ms，第 100 筆卻要 202 ms。只看 p95 會漏掉那一次超時。";
    return intro + "同期 " + pathName(alternative) + " 的原始探測有 " + other + " 筆超時。" +
      (other < f.misses ? "上一批的優勢沒能延續到這一批。" : "只用上一批資料做選擇。");
  }

  function paint() {
    const f = frames[index];
    const phase = elapsed < chooseAt ? 0 : elapsed < verifyAt ? 1 : 2;
    const done = elapsed >= finish;
    const count = Math.max(0, Math.min(f.total, Math.floor(f.total * (elapsed - verifyAt) / (finish - verifyAt))));
    const max = Math.max(...f.prior.map(x => x.p95));
    const time = elapsed * max / (chooseAt - 400);
    if (step !== phase) {
      step = phase;
      steps.forEach((s,i)=>s.classList.toggle("rr-active",i === phase));
      find(".rr-say").textContent = phase === 0 ?
        "小圓點送到伺服器再回來，代表一次來回。觀察 A、B 哪一個先回到左邊。" : decision(f);
      find(".rr-takeaway").textContent = phase === 0 ? "先看兩條路上一批的成績。這時還不知道下一批會有多快。" :
        phase === 1 ? "已決定下一批要走哪條路。兩條路仍會同時探測，方便比較。" :
        "每格代表一筆。只有超過 " + ms(options.limit) + " 才算超時。";
      lanes.forEach((lane,i) => lane.classList.toggle("rr-focus", phase > 0 && i === f.path));
      cards.forEach((card,i) => {
        card.classList.toggle("rr-chosen",phase > 0 && i === f.path);
        card.querySelector("small").textContent = phase === 0 ? "等待選路" : i === f.path ? "選用" : "對照";
      });
    }
    lanes.forEach((lane,i)=>{
      const d = f.prior[i].p95;
      const lost = (options.source === "lan" || options.source === "loopback") && d === 161;
      const fraction = Math.min(1,time / d);
      const dot = lane.querySelector(".rr-packet");
      dot.style.left = 100 * (lost ? Math.min(2*fraction,1) : 1 - Math.abs(1 - 2 * fraction)) + "%";
      dot.style.opacity = lost && fraction >= 0.5 ? 0 : 1;
      dot.classList.toggle("rr-expired", time > options.limit && d > options.limit);
    });
    cards.forEach((card,i)=>{
      card.querySelector("strong").textContent = count ? positions[i][count] + " / " + count : "— / " + f.total;
      card.querySelector(".rr-cells").style.setProperty("--reveal",(count / f.total * 100) + "%");
    });
    find(".rr-rail div").style.width = (100 * elapsed / finish) + "%";
    find("#rr-skip").disabled = done;
    if(done) find(".rr-takeaway").textContent = takeaway(f);
  }
  function stop(){
    running = false;
    cancelAnimationFrame(raf);
    play.textContent = elapsed >= finish ? "▶ 再播一次" : "▶ 繼續";
  }
  function tick(now) {
    if (!root.isConnected) { stop(); return; }
    if (lastTime != null) elapsed = Math.min(finish, elapsed + Math.min(100,now - lastTime));
    lastTime = now;
    paint();
    if (elapsed >= finish) stop();
    else raf = requestAnimationFrame(tick);
  }
  function start() {
    if (elapsed >= finish) { elapsed = 0; step = -1; }
    running = true;
    play.textContent = "Ⅱ 暫停";
    lastTime = null;
    raf = requestAnimationFrame(tick);
  }
  function restart(){
    stop(); elapsed = 0; step = -1; paint(); start();
  }
  function skip(){
    elapsed = finish; stop(); paint();
  }
  play.onclick = () => running ? stop() : start();
  find("#rr-again").onclick = restart;
  find("#rr-skip").onclick = skip;
  prev.onclick = () => { if (index > 0) { index--; prepare(); } };
  next.onclick = () => { if (index < frames.length - 1) { index++; prepare(); } };
  for(const button of all("[data-demo]"))button.onclick=()=>setExample(button.dataset.demo);
  for(const button of all("[data-rule]"))button.onclick=()=>{
    policy = button.dataset.rule; prepare();
  };
  return {
    configure(data, settings) {
      const changed = data !== windows;
      windows = data; options = settings;
      if(changed) index = settings.source === "reversal" ? data.length-2 : 0;
      prepare();
    }
  };
}

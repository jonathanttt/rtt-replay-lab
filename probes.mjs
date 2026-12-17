// The replay core expects positive samples. Deadlines in the UI are 1..25 ms.
// Keep each timeout as a missed deadline without calling it a measured RTT.
export function importProbes(raw) {
  const fail = message => { throw Error(message); };
  const {schema, source, probes} = raw ?? {};
  if(schema!=="compute-lab.probes.v1" || !["loopback","lan"].includes(source) ||
     !Array.isArray(probes) || probes.length<18 || probes.length>200)
    fail("請選擇第 4 個實驗匯出的 18–200 輪 JSON。");
  const names=["ethernet","wifi","relay"];
  for(const row of probes) for(const id of names) {
    const v=row?.[id];
    if(v!==null && (!Number.isFinite(v) || v<0 || v>160))
      fail("每輪需要三個固定欄位，值為 0–160 ms 或 null。");
  }
  const windows=[], missing=[0,0];
  const used=probes.length-probes.length%6;
  let zero=0;
  for(let i=0;i<used;i+=6){
    windows.push(names.slice(0,2).map((id,k)=>probes.slice(i,i+6).map(row=>{
      const ms=row[id];
      if(ms===null){missing[k]++;return 161;}
      if(ms===0){zero++;return 0.001;}
      return ms;
    })));
  }
  const tail=probes.length-used;
  if(missing.includes(used))
    fail("完整窗內的 Ethernet 或 Wi-Fi 未配置或全失聯，無法比較。末尾未滿一窗 " + tail + " 輪。");
  return {windows,missing,zero,tail,used,source};
}

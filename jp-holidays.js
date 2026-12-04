/*
 * 国民の祝日（HALO 本体 index.html・HALO Lite lite.html で共通。2026-12-04 に index.html から切り出し）
 *
 * jpNationalHolidays(年) → Map（'YYYY-MM-DD' → 祝日名）。振替休日・国民の休日も入る。
 * 会社の休日（Kintone 231 の getHolidays）とは別。画面では、会社の休日は背景をピンクに、
 * 国民の祝日（会社は出勤の日もある）は背景は白のまま数字を赤くして祝日名を出す。
 */
function jpNationalHolidays(y){
  const pad2=n=>String(n).padStart(2,'0');
  const ymd=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
  const nM=(m,n)=>{return 1+(8-new Date(y,m-1,1).getDay())%7+(n-1)*7};
  const se=Math.floor(20.8431+.242194*(y-1980))-Math.floor((y-1980)/4);
  const ae=Math.floor(23.2488+.242194*(y-1980))-Math.floor((y-1980)/4);
  const entries=[
    [`${y}-01-01`,'元日'],[`${y}-01-${pad2(nM(1,2))}`,'成人の日'],[`${y}-02-11`,'建国記念の日'],[`${y}-02-23`,'天皇誕生日'],
    [`${y}-03-${pad2(se)}`,'春分の日'],[`${y}-04-29`,'昭和の日'],[`${y}-05-03`,'憲法記念日'],[`${y}-05-04`,'みどりの日'],
    [`${y}-05-05`,'こどもの日'],[`${y}-07-${pad2(nM(7,3))}`,'海の日'],[`${y}-08-11`,'山の日'],[`${y}-09-${pad2(nM(9,3))}`,'敬老の日'],
    [`${y}-09-${pad2(ae)}`,'秋分の日'],[`${y}-10-${pad2(nM(10,2))}`,'スポーツの日'],[`${y}-11-03`,'文化の日'],[`${y}-11-23`,'勤労感謝の日']
  ];
  const m=new Map(entries);
  entries.forEach(([d])=>{if(new Date(d+'T00:00:00').getDay()===0){let n=new Date(d+'T00:00:00');do{n.setDate(n.getDate()+1)}while(m.has(ymd(n)));m.set(ymd(n),'振替休日')}});
  const sorted=[...m.keys()].sort();for(let i=0;i<sorted.length-1;i++){const a=new Date(sorted[i]+'T00:00:00'),b=new Date(sorted[i+1]+'T00:00:00');if((b-a)/864e5===2){const mid=new Date(a);mid.setDate(a.getDate()+1);m.set(ymd(mid),'国民の休日')}}
  return m;
}

// 狭い画面のカレンダーのマスに出す短い祝日名（「成人の日」→「成人」など）
function shortHolName(n){return n.replace(/記念の日$|感謝の日$|誕生日$|記念日$|の休日$|休日$|の日$/,'')}

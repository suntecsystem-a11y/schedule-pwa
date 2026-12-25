/* HALO「開発管理」タブの画面（2026-11-26）
 * 開発の状況（かんばん）・設計書・設計図のビフォー／アフター比較を、開発に関わる人だけが見る。
 * このファイルは公開リポジトリに置くので、中身（一覧・設計書・設計図）は入れない。
 * 中身は Worker（devmanage.js：getDevManage・getDevDoc・getUiImage）が本人確認をしてから返す。
 * index.html の renderDevStatusTab から DevManage.render() を呼ぶ。かんばんのカードは、ドラッグ＆ドロップで次の箱にだけ動かせる（承認つき。2026-12-15）。
 */
(function () {
  'use strict';
  const WHO = { '81': '永野', '90': '畑村', '91': '出海', '100': '日野', '1002': '江波' };
  const whoName = (w) => WHO[w] || (w ? String(w) : '担当なし');
  // 流れ（2026-11-26 永野さん・江波さんの整理。2026-12-15 永野さんが列の名前を動詞に直し、レビューを1列にまとめた）：受付 → 優先順位を決める → 機能とUIを設計する → 構築する → レビューを行う（機能・UI） → 本番テストを行う → 部分リリース → 全体リリース → 定着。
  // 段階は開発状況の各項目の stage で決める（無いときだけ、古い「状態」から仮に決める）。確認者・承認者は決まるまで画面に出さない。
  // 保留は印（hold）で表し、列にしない。mark は「作成中」「本番に出す前」などの一言の印。
  const STAGES = [
    { k: 'inbox', t: '状況調査', c: '#6b7280', bg: '#eceff3' },
    { k: 'study', t: '期日設定', c: '#a16207', bg: '#fef3c7' },
    { k: 'design', t: '設計', c: '#2f6fed', bg: '#e8f0ff' },
    { k: 'build', t: '構築', c: '#0e7490', bg: '#cffafe' },
    { k: 'review', t: 'レビュー', c: '#7c4dcc', bg: '#efe8fb' },
    { k: 'prod', t: '本番テスト', c: '#c2410c', bg: '#ffedd5' },
    { k: 'partial', t: '部分リリース', c: '#0f8b8d', bg: '#dff4f4' },
    { k: 'all', t: '全体リリース', c: '#15803d', bg: '#dcfce7' },
    { k: 'settle', t: '定着確認', c: '#0369a1', bg: '#e0f2fe' },
  ];
  const FLOW = STAGES.map((x) => x.k);
  // 完了（定着を確認したあと）は、かんばんの列には出さず、「完了分」のボタンで見る（2026-12-15 永野さん）。開発状況の stage に 'done' と書く
  const DONE = { k: 'done', t: '完了', c: '#475569', bg: '#e2e8f0' };
  // システム名はタスク管理の施策と合わせる（worker の devflow-def.js の SYSTEMS と同じ並び）
  const SYSTEMS = ['HALO', 'kintone', 'Smile', 'Teams・M365', 'KING OF TIME', '社内環境'];
  const BOTSU = { k: 'botsu', t: '没', c: '#9a3b3b', bg: '#fde8e8' }; // 状況調査で不要になったもの（開発管理アプリのときだけ）
  const stageDef = (k) => (k === 'done' ? DONE : k === 'botsu' ? BOTSU : STAGES.find((x) => x.k === k) || { k, t: String(k).replace(/[&<>"']/g, ''), c: '#6b7280', bg: '#eceff3' });
  const oldStage = (s) => (s === 'dev' ? 'design' : (s === 'idea' || s === 'hold') ? 'inbox' : s === 'ready' ? 'review' : s === 'check' ? 'partial' : 'all');
  // 機能レビューとUIレビューは1つの列「レビューを行う（機能・UI）」にまとめた（2026-12-15 永野さん）。データの stage（frev／urev）は変えず、カードに「機能」「UI」の印を出す
  const stageOf = (i) => (i.stage === 'done' || i.stage === 'botsu' ? i.stage : i.stage === 'frev' || i.stage === 'urev' ? 'review' : FLOW.includes(i.stage) ? i.stage : oldStage(i.state));
  // 各箱の「やること（動詞）・判断材料・次へ進む条件・承認する人」は、開発状況 JSON の flow が正本（2026-12-15 永野さん）
  const flowOf = (k) => { const f = st.data && st.data.status && st.data.status.flow; return (f && f.stages && f.stages[k]) || null; };
  const apLine = (k) => { if (isApp()) { const a = needOf(k); return a.length ? '承認：' + a.map(nm).join('・') : ''; } const f = flowOf(k); return f && (f.approver || []).length ? '承認：' + f.approver.map((x) => x.replace(/（.*$/, '')).join('・') : ''; };
  const ulx = (a) => (a && a.length ? '<ul>' + a.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<div class="dm-mute">（まだ決めていない）</div>');
  const revKind = (i) => (i.stage === 'urev' ? 'UI' : i.stage === 'frev' || (!i.stage && i.state === 'ready') ? '機能' : '');
  const st = { sel2: null, data: null, loading: false, error: '', view: 'board', sub: 'list', sort: 'stage', busy: false, open: null, who: '', sys: '', showBotsu: false, doneAll: false, doc: -1, docs: {}, ui: null, uiLoading: false, tasks: {}, todos: null, todoErr: '', todoAll: false, dview: 'files', dcat: 'sys', dp: 0, sel: 'doc', op: { files: true, pages: false, net: false } };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = (d) => (d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : '');
  const box = () => document.getElementById('tab-devstatus');

  function css() {
    if (document.getElementById('dm-css')) return;
    const e = document.createElement('style');
    e.id = 'dm-css';
    e.textContent = [
      '.dm{--dmb:var(--border,#e3e6ec);--dms:var(--surface,#fff);--dmt:var(--text,#1f2430);--dmt2:var(--text2,#6b7280);--dmp:var(--primary,#2f6fed)}',
      '.dm-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:4px 0 12px}.dm-head h2{font-size:1.15em;margin:0}.dm-upd{color:var(--dmt2);font-size:.85em}.dm-sp{flex:1}',
      '.dm-vb{border:0;background:none;padding:6px 14px;font-size:.95em;cursor:pointer;color:var(--dmt2);border-radius:8px}.dm-vb.on{background:var(--dmp);color:#fff;font-weight:700}',
      '.dm-chip{border:1px solid var(--dmb);background:var(--dms);color:var(--dmt2);border-radius:14px;padding:2px 11px;font-size:.82em;cursor:pointer}.dm-chip.on{background:var(--dmt);border-color:var(--dmt);color:var(--dms)}',
      '.dm-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center}.dm-lb{font-size:.82em;color:var(--dmt2)}',
      '.dm-strip{display:flex;gap:18px;flex-wrap:wrap;background:var(--dms);border:1px solid var(--dmb);border-radius:10px;padding:7px 12px;margin-bottom:10px;font-size:.82em;color:var(--dmt2)}.dm-strip b{color:var(--dmt);font-weight:600}',
      '.dm-yw{display:flex;gap:12px;align-items:flex-start}.dm-rail{display:flex;flex-direction:column;gap:6px;width:88px;flex:none}',
      '.dm-rb{border:1px solid var(--dmb);background:var(--dms);border-radius:10px;padding:9px 6px;cursor:pointer;color:var(--dmt);text-align:center}.dm-rb span{display:block;font-size:.78em;color:var(--dmt2)}.dm-rb.on{background:var(--dmt);border-color:var(--dmt);color:var(--dms)}.dm-rb.on span{opacity:.75}',
      '.dm-steps{display:flex;gap:4px;flex-wrap:wrap}.dm-st{flex:1;min-width:70px;text-align:center;font-size:11px;padding:5px 4px;border-radius:6px;background:#eceff3;color:#6b7280}.dm-st.on{background:var(--c);color:#fff;font-weight:700}.dm-st.past{background:#fff;color:var(--c);border:1px solid var(--c)}',
      '.dm-cols{flex:1;min-width:0;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(150px,1fr);gap:8px;align-items:stretch;overflow:auto;max-height:calc(100vh - 150px);padding-bottom:8px}',
      '.dm-cols .dm-col{border-top:0;padding-top:0}.dm-cols .dm-col>.dm-ch{position:sticky;top:0;z-index:2;background:var(--dms);border-top:4px solid var(--c);border-radius:12px 12px 8px 8px;box-shadow:0 2px 4px rgba(0,0,0,.08);margin:0 -8px 6px;padding:8px 14px}', // 段階の見出しを固定（2026-12-25 永野さん）
      '.dm-done{margin-top:14px;padding:12px;border-radius:12px;background:rgba(127,127,127,.10)}.dm-done h3{margin:0 0 8px;font-size:1em}.dm-done small{margin-left:8px;color:var(--dmt2)}.dm-dg{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}.dm-chk{cursor:pointer}.dm-ap{font-size:.74em;color:var(--dmt2);margin:-2px 2px 6px}.dm-sf h4{margin:14px 0 4px}.dm-sf ul{margin:0;padding-left:1.2em}' +
      '.dm-col{background:rgba(127,127,127,.10);border-radius:12px;padding:8px;border-top:4px solid var(--c);min-height:100px}',
      '.dm-ch{display:flex;justify-content:space-between;align-items:center;padding:4px 6px 8px;font-size:.9em}.dm-ch i{font-style:normal;background:var(--dms);border-radius:10px;padding:0 8px;font-size:.85em;color:var(--dmt2)}',
      '.dm-card{overflow-wrap:anywhere;background:var(--dms);border:1px solid var(--dmb);border-radius:8px;padding:8px 10px;margin-bottom:8px;cursor:pointer}.dm-card:hover{border-color:var(--dmp)}',
      '.dm-card .t{font-weight:700;font-size:.9em;line-height:1.4;margin-bottom:4px}',
      '.dm-meta{display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:.78em;color:var(--dmt2)}.dm-area{border:1px solid var(--dmb);border-radius:6px;padding:0 6px}',
      '.dm-tag{border-radius:6px;padding:0 6px;font-weight:700}',
      '.dm-card[draggable=true]{cursor:grab}.dm-card.drag{opacity:.45}.dm-col.ok{outline:2px dashed var(--c);outline-offset:-3px;background:rgba(80,160,255,.12)}.dm-col.ng{opacity:.55}',
      '.dm-wait{margin:4px 0;padding:4px 6px;border-radius:6px;background:#fff3d6;color:#8a5200;font-size:.8em;font-weight:700;line-height:1.4}.dm-wait .b{display:flex;gap:4px;margin-top:4px}.dm-wait button{border:1px solid #c98a1a;background:#fff;color:#8a5200;border-radius:10px;padding:0 8px;font-size:.95em;cursor:pointer}',
      '.dm-dz{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:9999;padding:14px 28px;border:3px dashed #2e8b57;border-radius:14px;background:#e9f8ef;color:#1f6b41;font-weight:700}.dm-dz.ok{background:#c9efd8}',
      '.dm-mw{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35)}.dm-mb{background:var(--dms,#fff);color:var(--dmt,#222);border-radius:12px;padding:18px 20px;max-width:420px;width:calc(100% - 32px);box-shadow:0 8px 30px rgba(0,0,0,.3)}.dm-mb p{margin:0 0 10px;line-height:1.6}.dm-mb textarea{width:100%;box-sizing:border-box;min-height:64px;margin-bottom:8px}.dm-mb .r{display:flex;gap:8px;justify-content:flex-end}.dm-mb button{border:1px solid var(--dmb);border-radius:8px;padding:6px 14px;cursor:pointer;background:var(--dms);color:inherit}.dm-mb button.p{background:#2563eb;border-color:#2563eb;color:#fff}',
      '.dm-nx{margin-top:6px;background:var(--bg2);border-radius:8px;padding:5px 9px;font-size:.82em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.dm-nx b{color:var(--c);margin-right:6px}',
      '.dm-c2{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:.8em;margin-top:5px}.dm-cbtn.s{margin-top:0;width:auto;padding:1px 8px;font-size:.78em;font-weight:700;flex:none}',
      '.dm-cbtn{margin-top:8px;width:100%;border:1px solid var(--dmb);background:rgba(47,111,237,.08);color:var(--dmp);border-radius:8px;padding:5px 8px;font-size:.8em;cursor:pointer}',
      '.dm-more{font-size:.85em;color:var(--dmp);cursor:pointer;padding:2px 6px}.dm-empty{color:var(--dmt2);padding:14px;text-align:center;font-size:.85em}',
      '.dm-ov{position:fixed;inset:0;background:rgba(20,24,35,.4);z-index:3000}',
      '.dm-to{border:1px solid var(--dml,#ddd);border-radius:8px;margin:0 0 6px;padding:6px 8px;max-height:150px;overflow:auto}.dm-to legend{font-size:.85em}.dm-to label{display:inline-block;margin:2px 12px 2px 0;white-space:nowrap}',
      '.dm-rel{border:1px solid var(--dml,#ddd);border-radius:10px;padding:8px;margin:0 0 8px}',
      '.dm-draft{border:1px solid #d9a200;background:rgba(217,162,0,.12);border-radius:10px;padding:8px 10px;margin:6px 0;font-size:.9em}.dm-draft textarea{width:100%}',
      '.dm-gw{font-weight:700;font-size:.9em;margin:12px 0 2px}.dm-gme{font-weight:700}.dm-gnone{font-size:.82em;padding:4px 0}',
      '.dm-find{border:1px solid var(--dml,#ddd);border-radius:10px;padding:8px;margin:0 0 8px}',
      '.dm-rq{display:grid;grid-template-columns:20px minmax(0,1fr);gap:6px;padding:9px 0;border-bottom:1px solid var(--dml,#ddd);counter-increment:dmr}.dm-rows{counter-reset:dmr}.dm-rows .dm-rno::before{content:counter(dmr)}.dm-rno{opacity:.6}.dm-rt{font-weight:600;line-height:1.5}.dm-rn{margin:3px 0 0;padding-left:18px;line-height:1.6}.dm-rc{margin-top:4px;line-height:1.6}.dm-rc .dm-tag{margin-right:6px}.dm-rl{display:block;font-size:.85em;margin-bottom:5px}.dm-rl input,.dm-rl textarea{display:block;width:100%;box-sizing:border-box;font-size:1.1em}.dm-rdel{border:0;background:none;color:inherit;opacity:.6;font-size:.8em;cursor:pointer;padding:0}',
      '#dm-ba{position:fixed;top:0;left:0;bottom:0;right:min(460px,100%);z-index:3002;background:var(--dms);color:var(--dmt);padding:14px;display:flex;flex-direction:column;overflow:auto}.dm-bah{display:flex;justify-content:space-between;gap:8px;align-items:center}.dm-bag{flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:8px;min-height:320px}.dm-bas{display:flex;flex-direction:column;min-height:0}.dm-bas iframe{flex:1;width:100%;border:1px solid var(--dml,#ddd);border-radius:8px;background:#fff}@media(max-width:900px){#dm-ba{right:0}.dm-bag{grid-template-columns:1fr;grid-auto-rows:minmax(360px,auto)}}',
      '.dm-dr{position:fixed;top:0;right:0;bottom:0;width:min(460px,100%);background:var(--dms);color:var(--dmt);z-index:3001;overflow-y:auto;padding:16px 18px;box-shadow:-4px 0 18px rgba(0,0,0,.2)}.dm-dr h2{font-size:1.1em;margin:0 0 6px;line-height:1.4}.dm-dr .x{float:right;border:0;background:none;font-size:22px;cursor:pointer;color:var(--dmt2)}.dm-dr h4{font-size:.8em;color:var(--dmt2);margin:16px 0 6px}',
      '.dm-bx{border:1px solid var(--dmb);border-radius:10px;padding:9px 12px;font-size:.9em}',
      '.dm-dg{font-size:.82em;color:var(--dmt2);font-weight:700;margin:14px 0 6px}.dm-dc{background:var(--dms);border:1px solid var(--dmb);border-radius:10px;padding:10px 14px;margin-bottom:8px;cursor:pointer;display:flex;gap:10px;align-items:center}.dm-dc:hover{border-color:var(--dmp)}.dm-dc .t{font-weight:700}.dm-dc .d{font-size:.82em;color:var(--dmt2)}.dm-dc .v{margin-left:auto;font-size:.78em;color:var(--dmt2);white-space:nowrap}',
      '.dm-doc{background:var(--dms);border:1px solid var(--dmb);border-radius:12px;padding:6px 22px 18px;line-height:1.75}.dm-doc h1{font-size:1.3em}.dm-doc h2{font-size:1.1em;border-bottom:1px solid var(--dmb);padding-bottom:4px;margin-top:24px}.dm-doc h3{font-size:1em}.dm-doc table{border-collapse:collapse;font-size:.85em;margin:8px 0;display:block;overflow-x:auto}.dm-doc td,.dm-doc th{border:1px solid var(--dmb);padding:3px 8px}.dm-doc th{background:rgba(127,127,127,.12)}.dm-doc pre{background:rgba(127,127,127,.12);padding:10px;border-radius:8px;overflow-x:auto;font-size:.85em;line-height:1.4}.dm-doc code{background:rgba(127,127,127,.12);padding:0 4px;border-radius:4px}.dm-doc blockquote{margin:6px 0;padding:2px 12px;border-left:3px solid var(--dmb);color:var(--dmt2)}.dm-fig{margin:12px 0}.dm-fr,.dm-fa{display:flex;gap:8px}.dm-fb{box-sizing:border-box;min-width:0;border:1px solid #2e4a3b;background:#f4efe4;color:#222;border-radius:6px;padding:8px 10px;font-size:.85em;line-height:1.5;overflow-wrap:anywhere}.dm-fb.gr{background:#dce6dd}.dm-fb.wh{background:#fff}.dm-fb b{display:block}.dm-fa{margin:3px 0;font-size:.8em;color:var(--dmt2);text-align:center}.dm-fa>div{min-width:0}.dm-fa .m{color:#8fa894;font-weight:700}',
      '.dm-fr+.dm-fr{margin-top:6px}.dm-fb.bl{background:#dde8f4;border-color:#4a6c92}.dm-fb.ds{border-style:dashed}.dm-tg{font-style:normal;font-weight:400;font-size:.8em;background:#fff3d6;color:#8a5200;border-radius:5px;padding:0 5px;margin-left:5px}',
      '.dm-ly{margin:14px 0}.dm-lg{display:grid;gap:8px;align-items:stretch}.dm-lys{display:grid;gap:6px;align-content:start;min-width:0}.dm-lband{border:1px solid #cfd6d1;border-radius:10px;padding:8px;background:#f6f4ee;font-size:.8em;color:#222}.dm-lband h4{margin:0 0 6px;text-align:center;font-size:.95em}.dm-lchip{background:#fff;border:1px solid #e1ddd0;border-radius:6px;padding:5px 7px;margin-bottom:5px;line-height:1.45;overflow-wrap:anywhere}.dm-lchip b{display:block}',
      '.dm-lyr{border:1px solid #cfd6d1;border-radius:10px;padding:8px 10px;color:#222}.dm-lyr.gr{background:#dce6dd;border-color:#9db5a2}.dm-lyr.bl{background:#dde8f4;border-color:#9bb6d6}.dm-lyr.gy{background:#f4efe4}.dm-lyr h3{margin:0 0 6px;font-size:.9em}.dm-lyr h3 small{font-weight:400;margin-left:8px;color:#555}.dm-lr{display:grid;gap:6px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));margin-bottom:6px}',
      '.dm-lbx{background:#fff;border:1px solid #9aa7a0;border-radius:6px;padding:6px 8px;font-size:.85em;line-height:1.45;color:#222;overflow-wrap:anywhere}.dm-lbx.ds{border-style:dashed}.dm-lbx b{display:block}.dm-lbx span{color:#555}.dm-lar{text-align:center;font-size:.78em;color:#6b7a70;line-height:1.2}.dm-llg{font-size:.78em;color:var(--dmt2);margin-top:6px}@media(max-width:720px){.dm-lg{grid-template-columns:1fr!important}}',
      '.dm-wy{font-size:.86em;opacity:.8;margin:1px 0 1px 4px}.dm-wy b{display:inline-block;min-width:7.5em;margin-right:6px;font-weight:600}' +
      '.dm-shh{margin:20px 0 0;padding-top:10px;border-top:2px solid var(--dmb);font-weight:700;font-size:.95em}.dm-kv{display:flex;gap:8px;font-size:.88em;margin:4px 0}.dm-kv b{flex:none;width:8.4em;color:var(--dmt2);font-weight:600}.dm-mute{color:var(--dmt2)}.dm-pb{font-weight:600}',
      '.dm-tb{width:100%;border-collapse:collapse;font-size:.8em}.dm-tb th,.dm-tb td{border:1px solid var(--dmb);padding:3px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.dm-tb th{background:var(--bg2,#f3f4f6);white-space:nowrap}.dm-tb td:nth-child(-n+2){white-space:nowrap}',
      '.dm-ut{display:flex;gap:4px;border-bottom:1px solid var(--dmb);margin:0 0 12px}.dm-utb{border:0;background:none;color:var(--dmt2);font:inherit;font-weight:700;font-size:.95em;padding:8px 16px 9px;margin-bottom:-1px;border-bottom:3px solid transparent;cursor:pointer}.dm-utb:hover{color:var(--dmt)}.dm-utb.on{color:#2f6fed;border-bottom-color:#2f6fed}.dm-utb small{margin-left:8px;font-weight:600;font-size:.8em;color:var(--dmt2)}.dm-sec{border-top:1px solid var(--dmb);padding:2px 0}.dm-sec:first-child{border-top:0}.dm-sh{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:0;background:none;color:var(--dmt);font:inherit;font-weight:800;font-size:.95em;padding:8px 8px;border-radius:8px;cursor:pointer}.dm-sh:hover{background:rgba(127,127,127,.12)}.dm-sh b{font-size:.7em;color:var(--dmt2);width:1em}.dm-sh small{margin-left:auto;font-weight:600;color:var(--dmt2);font-size:.8em}.dm-sec.cur>.dm-sh{color:#2f6fed}.dm-sb{padding:0 0 6px 6px}.dm-svg{overflow-x:auto;border:1px solid var(--dmb);border-radius:6px;background:#fff;margin:8px 0}.dm-svg svg{display:block;min-width:1200px}.dm-tb.dm-tr{table-layout:fixed}.dm-tb.dm-tr th:nth-child(1){width:11em}.dm-tb.dm-tr th:nth-child(3){width:16em}.dm-tb.dm-tr td{white-space:normal;overflow-wrap:anywhere}.dm-tb.dm-tr td:nth-child(3){font-size:.92em;color:var(--dmt2)}',
      '.dm-tk{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;font-size:.86em;padding:5px 0;border-bottom:1px solid var(--dmb)}.dm-tk:last-of-type{border-bottom:0}.dm-tkt{font-weight:600}',
      '.dm-pop{position:fixed;inset:2vh 2vw;background:var(--bg,#f6f7f9);color:var(--dmt);border-radius:14px;z-index:3001;display:flex;flex-direction:column;padding:12px 14px;overflow:auto;box-shadow:0 8px 40px rgba(0,0,0,.3)}.dm-ph{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}',
      '.dm-cmp{display:grid;grid-template-columns:170px 1fr 1fr;gap:10px;align-items:start}.dm-mn{display:flex;flex-direction:column;gap:5px}.dm-mi{border:1px solid var(--dmb);background:var(--dms);border-radius:10px;padding:8px 10px;font-size:.85em;cursor:pointer;text-align:left;color:var(--dmt)}.dm-mi.on{background:var(--dmt);border-color:var(--dmt);color:var(--dms)}.dm-mi i{font-style:normal;margin-left:6px;font-size:.7em;background:#fff3d6;color:#8a5200;border-radius:6px;padding:0 5px}',
      '.dm-pop.dm-side{inset:0 min(460px,100%) 0 0;border-radius:0;z-index:3002}.dm-side .dm-cmp{grid-template-columns:1fr 1fr}.dm-side .dm-mn{grid-column:1/-1;flex-direction:row;flex-wrap:wrap;align-items:center}.dm-side .dm-cp iframe{height:calc(96vh - 250px)}@media(max-width:900px){.dm-pop.dm-side{inset:0}}',
      '#dm-gp{position:fixed;top:0;left:0;bottom:0;right:min(460px,100%);z-index:3002;background:var(--bg,#f6f7f9);color:var(--dmt);overflow:auto;padding:14px 18px;box-shadow:0 8px 40px rgba(0,0,0,.2)}@media(max-width:900px){#dm-gp{right:0}}#dm-gp .dm-gr{grid-template-columns:minmax(0,38%) minmax(0,1fr);padding:8px 0}#dm-gp .dm-gl{font-size:.95em;align-items:center}#dm-gp .dm-gl>span{white-space:normal}#dm-gp .dm-gt,#dm-gp .dm-gs{height:24px}#dm-gp .dm-gb{top:6px;height:12px}#dm-gp .dm-gd{height:24px}',
      '.dm-cp{position:relative}.dm-cl{font-weight:700;font-size:.85em;border-left:4px solid var(--c);padding-left:8px;margin-bottom:4px}.dm-cp iframe{width:100%;height:calc(96vh - 215px);min-height:380px;border:1px solid var(--dmb);border-radius:10px;background:#fff}',
      '.dm-ovn{display:none;position:absolute;left:0;right:0;bottom:0;top:26px;background:#f1efe9;border:1px dashed #b9b4a6;border-radius:10px;align-items:center;justify-content:center;text-align:center;color:#6b7280;line-height:1.8}.dm-ovn.on{display:flex}',
      '.dm-spec{width:100%;border-collapse:separate;border-spacing:0;font-size:.85em;background:var(--dms);border:1px solid var(--dmb);border-radius:10px;overflow:hidden}.dm-spec th,.dm-spec td{padding:7px 10px;border-bottom:1px solid var(--dmb);vertical-align:top;text-align:left}.dm-spec thead th{background:rgba(127,127,127,.12);text-align:center}.dm-spec thead th.l{text-align:left}.dm-spec td.c{text-align:center}.dm-spec .gb{border-left:2px solid var(--dmb)}.dm-spec .y{color:#1f8a5b;font-weight:700}.dm-spec .n{color:#a0a6b0}.dm-spec .df{background:#fff3d6;color:#222}.dm-spec .nt{display:block;font-size:.78em;color:var(--dmt2);font-weight:400}.dm-spec tr.dim{opacity:.35}.dm-spec details summary{cursor:pointer}.dm-spec details>div{margin-top:4px;color:var(--dmt2);font-size:.9em}.dm-sph{font-weight:700;margin:16px 0 6px}.dm-spn{font-size:.82em;color:var(--dmt2);margin-bottom:6px}',
      '.dm-dsg{display:grid;grid-template-columns:270px 1fr;gap:14px;align-items:start}.dm-dnav{background:var(--dms);border:1px solid var(--dmb);border-radius:12px;padding:8px;position:sticky;top:8px;max-height:calc(100vh - 24px);overflow:auto}',
      '.dm-dnav .sy{font-weight:700;font-size:.88em;padding:6px 8px 2px}.dm-dnav .sy.emp{color:var(--dmt2);font-weight:600}.dm-dnav .tb{font-size:.76em;color:var(--dmt2);padding:4px 8px 0 14px}.dm-dnav .em{font-size:.78em;color:var(--dmt2);padding:0 8px 4px 14px}',
      '.dm-da{display:flex;justify-content:space-between;gap:6px;width:100%;text-align:left;border:0;background:none;color:var(--dmt);font:inherit;font-size:.86em;padding:4px 8px 4px 14px;border-radius:8px;cursor:pointer}.dm-da:hover{background:rgba(127,127,127,.12)}.dm-da.on{background:rgba(47,111,237,.14);font-weight:700}.dm-da small{color:var(--dmt2);font-size:.8em;white-space:nowrap}.dm-dd{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--dmb)}.dm-dd.w{background:#3aa655}',
      '.dm-dpg{background:var(--dms);border:1px solid var(--dmb);border-radius:12px;padding:14px 20px 24px;min-width:0}.dm-dpg h2{font-size:1.25em;margin:2px 0 4px}.dm-crm{font-size:.8em;color:var(--dmt2)}.dm-doc p{margin:10px 0}.dm-doc h1{margin:16px 0 10px}.dm-doc h2{margin-bottom:10px}.dm-doc h3{margin:18px 0 6px}.dm-doc h4{margin:14px 0 4px}.dm-doc blockquote{margin:10px 0}.dm-doc ul,.dm-doc ol{margin:6px 0;padding-left:1.6em}.dm-doc li{margin:2px 0}.dm-dsec ul{margin:4px 0;padding-left:1.6em}.dm-dsec li{margin:2px 0}.dm-dsec{border-top:1px solid var(--dmb);margin-top:16px;padding-top:8px}.dm-dsec h3{margin:0 0 6px;font-size:.98em}.dm-dsec h3 span{display:inline-block;width:21px;height:21px;line-height:21px;text-align:center;border-radius:50%;background:var(--dmt);color:var(--dms);font-size:.8em;margin-right:8px}',
      '.dm-ck{display:inline-block;border-radius:10px;padding:0 8px;font-size:.78em;font-weight:700;background:#fff3d6;color:#8a5200;white-space:nowrap}.dm-dfl{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:8px 0}.dm-dnd{border:1px solid var(--dmb);border-radius:10px;padding:5px 10px;font-size:.85em;background:rgba(127,127,127,.1)}.dm-dnd.m{background:rgba(47,111,237,.14)}',
      '.dm-dba{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dm-dsh{border:1px dashed var(--dmb);border-radius:10px;min-height:96px;display:flex;align-items:center;justify-content:center;text-align:center;padding:8px;font-size:.82em;color:var(--dmt2)}',
      '.dm-sub{display:flex;gap:4px;margin-bottom:10px;border-bottom:1px solid var(--dmb);padding-bottom:6px}',
      '.dm-gr{display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr);gap:8px;align-items:center;padding:3px 0;border-bottom:1px solid var(--dmb)}.dm-gl{display:flex;justify-content:space-between;gap:6px;min-width:0;font-size:.86em}.dm-gl>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dm-gl small{white-space:nowrap}.dm-gt{position:relative;height:18px}.dm-gs{position:relative;height:18px;font-size:.75em;color:var(--dmt2)}.dm-gs span{position:absolute;top:0;white-space:nowrap}.dm-gb{position:absolute;top:4px;height:10px;border-radius:4px;background:var(--dmp);max-width:100%}.dm-gb.other{opacity:.4}.dm-gb.late{background:var(--red,#c0392b)}.dm-gd{position:absolute;top:0;height:18px;width:2px;background:var(--red,#c0392b)}.dm-gn{position:absolute;left:0;font-size:.78em}.dm-gh{margin:10px 0 2px}',
      '.dm-lw{flex:1;min-width:0;max-width:100%;align-self:stretch;overflow-x:auto}.dm-list{width:100%;min-width:640px;border-collapse:collapse;background:var(--dms);border:1px solid var(--dmb);font-size:.88em}.dm-list th,.dm-list td{padding:8px 10px;border-bottom:1px solid var(--dmb);text-align:left;white-space:nowrap}.dm-list td.t{white-space:normal;font-weight:700;min-width:12em}.dm-list tbody tr{cursor:pointer}.dm-list tbody tr:hover{background:rgba(127,127,127,.1)}.dm-sort{border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;padding:0}.late{color:var(--red,#c0392b);font-weight:700}',
      '.dm-f{margin-bottom:8px}.dm-f>span{display:block;font-size:.82em;font-weight:700;color:var(--dmt2);margin-bottom:2px}.dm-f textarea,.dm-f input[type=date],.dm-f>select,.dm-mb .dm-f textarea{width:100%;box-sizing:border-box;font:inherit;font-size:.95em;border:1px solid var(--dmb);border-radius:8px;padding:6px 8px;background:var(--dms);color:inherit;min-height:0;margin:0}.dm-f textarea{resize:vertical}.dm-v{white-space:pre-wrap;overflow-wrap:anywhere}.dm-f>span select{font:inherit;font-weight:400;margin-left:6px}',
      '.dm-act{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.dm-btn{border:1px solid var(--dmb);background:var(--dms);color:inherit;border-radius:8px;padding:6px 14px;cursor:pointer;font:inherit;font-size:.9em}.dm-btn.p{background:#2563eb;border-color:#2563eb;color:#fff}.dm-btn:disabled{opacity:.45;cursor:default}',
      '.dm-ckl{display:flex;gap:8px;align-items:flex-start;padding:3px 0}.dm-ckl small{color:var(--dmt2);margin-left:6px}.dm-fold{margin-top:10px;border-top:1px solid var(--dmb);padding-top:6px}.dm-fold>summary{cursor:pointer;font-weight:700;font-size:.9em}.dm-f .dm-fold{border:0;margin:2px 0;padding:0}.dm-f .dm-fold>summary{font-weight:400;font-size:.8em;color:var(--dmp)}',
      '.dm-mb.wide{max-width:560px;max-height:90vh;overflow-y:auto}.dm-pick{display:flex;flex-direction:column;gap:4px;max-height:50vh;overflow-y:auto;margin-bottom:8px}.dm-pick button{text-align:left}',
      '@media(max-width:900px){.dm-dsg{grid-template-columns:1fr}.dm-dnav{position:static;max-height:none}.dm-dba{grid-template-columns:1fr}.dm-yw{flex-direction:column}.dm-rail{flex-direction:row;width:auto;flex-wrap:wrap}.dm-rb{flex:1}.dm-cmp{grid-template-columns:1fr}.dm-mn{flex-direction:row;flex-wrap:wrap}}',
    ].join('\n');
    document.head.appendChild(e);
  }

  // ===== 読み込み =====
  function render(reload) {
    const b = box(); if (!b) return;
    css();
    if (reload && !st.loading) { st.data = null; st.error = ''; st.docs = {}; st.ui = null; st.tasks = {}; st.todos = null; st.todoErr = ''; }
    if (!st.data && !st.error && !st.loading) {
      st.loading = true;
      b.innerHTML = '<div class="dm" style="padding:24px;color:var(--text2)">読み込んでいます…</div>';
      api('getDevManage', {}, '', { quiet: true }).then((r) => { st.data = r || {}; badge(); }).catch((e) => { st.error = (e && e.message) || '読み込めませんでした'; })
        .finally(() => { st.loading = false; draw(); });
      return;
    }
    draw();
  }
  const isApp = () => !!(st.data && st.data.mode === 'app');
  const DEF = () => (st.data && st.data.def) || null;
  const actOf = (a) => ((st.data && st.data.acts) || {})[a] || null;
  // 一覧（開発状況.json）と開発管理アプリのカードを、同じ形にそろえる
  function items() {
    if (isApp()) {
      return (st.data.cards || []).map((c, n) => { const lg = c.legacy || {}, born = ((c.log || []).find((x) => x.by === 'migrate') || {}).at || '';
        const moves = (c.log || []).filter((x) => x.kind === 'move'), same = !!c.legacy && !moves.some((x) => String(x.at) > born); // same：移してから段階を動かしていない
        return { id: n, cid: c.id, crev: c.rev, card: c, title: c.title, sys: c.system || 'HALO', area: c.area, stage: c.stage, rev: same && !moves.length ? revKind({ stage: lg.stage, state: lg.state }) : '', mark: (same && lg.mark) || '', hold: c.judge === '保留' || (same && !c.judge && lg.state === 'hold'), chk: same && lg.state === 'check',
        date: (c.stageAt || lg.date || '').slice(0, 10), who: c.who, where: (c.legacy && c.legacy.where) || '', next: (c.legacy && c.legacy.next) || '', desc: (c.legacy && c.legacy.desc) || '', act: c.activityId || '', pri: c.pri,
        sh: (c.legacy && c.legacy.sheet) || null, due: c.due, since: c.stageAt || '', pend: c.pending ? { to: c.pending.to, by: c.pending.by, at: c.pending.at, need: c.pending.need, ok: c.pending.ok.map((x) => x.by) } : null }; });
    }
    const s = st.data && st.data.status, moved = (st.data && st.data.movedAt) || {};
    return ((s && s.items) || []).map((i, n) => ({ id: n, title: i.title, sys: 'HALO', area: i.area, stage: stageOf(i), rev: revKind(i), mark: i.mark || '', hold: i.state === 'hold', chk: i.state === 'check', date: i.date, who: i.who, where: i.where, next: i.next, desc: i.desc || '', act: i.activityId ? String(i.activityId) : '', pri: (i.sheet && i.sheet.priority) || '', sh: i.sheet || null, due: '', since: moved[i.title] || '', pend: i.pending || null }));
  }
  const dueOf = (i) => i.due || ((actOf(i.act) || {}).end) || '';
  const todayJst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const isLate = (i) => !!dueOf(i) && dueOf(i) < todayJst() && i.stage !== 'done' && i.stage !== 'botsu';
  const stayDays = (i) => (i.since ? Math.max(0, Math.floor((Date.now() - Date.parse(i.since)) / 86400000)) : null);
  const filtered = () => items().filter((i) => (!st.who || i.who === st.who) && (!st.sys || i.sys === st.sys));

  // ===== TODO（タスク管理 945 の種別 Todo。状況調査の前に見せる。2026-12-24 永野さん） =====
  // 出すのは鍵なし・未完了だけ。中身の追加・直しはタスク管理の TODO タブで行う
  const TODO_STAGE = { k: 'todo', t: 'ToDo', c: '#475569', bg: '#e2e8f0' }, TODO_MAX = 10;
  let todoBusy = false;
  function loadTodos() {
    if (st.todos || st.todoErr || todoBusy) return;
    todoBusy = true;
    const data = st.data;
    api('getTasks', { scope: 'all' }, '', { quiet: true })
      .then((r) => { if (data === st.data) st.todos = ((r && r.todos) || []).filter((x) => !x.priv && x.st !== '完了'); })
      .catch((e) => { if (data === st.data) st.todoErr = (e && e.message) || 'ToDoを読み込めませんでした'; })
      .finally(() => { todoBusy = false; draw(); });
  }
  const bare = (w) => String(w || '').replace(/さん$|[\s　]/g, '');
  // TODOには分野が無いので、分野で絞ったときは出さない
  const todoList = () => ((st.todos || []).filter((x) => !st.who || bare(x.who).startsWith(bare(whoName(st.who)))));
  const todoNote = () => (st.todoErr ? st.todoErr : st.todos ? 'なし' : '読み込んでいます…');
  function todoCard(x) {
    return '<div class="dm-card dm-todo" tabindex="0" data-t="' + esc(x.id) + '"' + (isApp() ? ' draggable="true" ondragstart="DevManage.tstart(event,this.dataset.t)" ondragend="DevManage.dend()"' : '') + ' onclick="DevManage.todoShow(this.dataset.t)" onkeydown="if(event.key===\'Enter\')DevManage.todoShow(this.dataset.t)"><div>' + esc(x.title) + '</div><div class="dm-mute">' + esc(x.who || '担当なし') + (x.tag ? '・' + esc(x.tag) : '') + '</div>' + (isApp() ? '<button class="dm-btn dm-botsu" data-t="' + esc(x.id) + '" onclick="event.stopPropagation();DevManage.todoBotsu(this.dataset.t)" onkeydown="event.stopPropagation()">没にする</button>' : '') + '</div>';
  }
  function todoColumn() {
    const l = todoList(), show = st.todoAll ? l : l.slice(0, TODO_MAX);
    return '<div class="dm-col" data-k="todo" style="--c:' + TODO_STAGE.c + '"><div class="dm-ch"><b>ToDo</b><i>' + l.length + '</i></div><div class="dm-ap">タスク管理（鍵なし）</div>'
      + (show.map(todoCard).join('') || '<div class="dm-empty">' + esc(todoNote()) + '</div>')
      + (l.length > TODO_MAX ? '<div class="dm-more" onclick="DevManage.todoMore()">' + (st.todoAll ? '閉じる' : 'ほか ' + (l.length - TODO_MAX) + '件を見る') + '</div>' : '') + '</div>';
  }
  // リストでは、状況調査の前（いちばん上）に並べる
  function todoRows() {
    const l = todoList(), show = st.todoAll ? l : l.slice(0, TODO_MAX);
    return show.map((x) => '<tr tabindex="0" data-t="' + esc(x.id) + '" onclick="DevManage.todoShow(this.dataset.t)" onkeydown="if(event.key===\'Enter\')DevManage.todoShow(this.dataset.t)"><td class="t">' + esc(x.title) + '</td><td><span class="dm-tag" style="background:' + TODO_STAGE.bg + ';color:' + TODO_STAGE.c + '">ToDo</span></td><td>' + esc(x.who || '—') + '</td><td>—</td><td>—</td><td>—</td></tr>').join('')
      + (l.length > TODO_MAX ? '<tr onclick="DevManage.todoMore()"><td colspan="7" class="dm-mute">' + (st.todoAll ? 'ToDoを閉じる' : 'ほかのToDo ' + (l.length - TODO_MAX) + '件を見る') + '</td></tr>' : '')
      + (!st.todos || st.todoErr ? '<tr><td colspan="7" class="dm-mute">ToDo：' + esc(todoNote()) + '</td></tr>' : '');
  }
  function todoMore() { st.todoAll = !st.todoAll; draw(); }
  // 押すと、タスク管理で登録した内容を読み直して出す
  let todoSeq = 0;
  async function todoShow(id) {
    const x = (st.todos || []).find((t) => String(t.id) === String(id)); if (!x) return;
    const seq = ++todoSeq;
    const head = '<p><b>' + esc(x.title) + '</b></p><p class="dm-mute">担当：' + esc(x.who || '担当なし') + (x.tag ? '　タグ：' + esc(x.tag) : '') + '</p>';
    const foot = (more) => '<div class="r"><button onclick="DevManage.closeModal()">閉じる</button>' + more + '</div>';
    const w = modal(head + '<p class="dm-mute">読み込んでいます…</p>' + foot(''));
    let body;
    try {
      const d = await api('getTaskRecord', { id: String(x.id) }, '', { quiet: true });
      const links = (d.docLinks || []).filter((l) => /^https?:\/\//i.test(l.u));
      body = field('内容', '<div class="dm-v">' + (d.detail ? esc(d.detail) : '<span class="dm-mute">登録されていません</span>') + '</div>')
        + ((d.co || []).length ? field('共同担当', '<div class="dm-v">' + esc(d.co.join('、')) + '</div>') : '')
        + ((d.rel || []).length ? field('社内関係者', '<div class="dm-v">' + esc(d.rel.join('、')) + '</div>') : '')
        + (links.length ? field('資料', links.map((l) => '<div><a href="' + esc(l.u) + '" target="_blank" rel="noopener">' + esc(l.t || l.u) + '</a></div>').join('')) : '');
    } catch (e) { body = '<p class="dm-wait">' + esc((e && e.message) || '読み込めませんでした') + '</p>'; }
    if (seq !== todoSeq || !w.isConnected) return; // 読み込む間に閉じた・別の TODO を開いた
    const act = isApp() ? '<button data-t="' + esc(x.id) + '" onclick="DevManage.todoBotsu(this.dataset.t)">没にする</button><button data-t="' + esc(x.id) + '" onclick="DevManage.closeModal();DevManage.todoOpen(this.dataset.t)">状況調査へ回す</button>' : '';
    w.querySelector('.dm-mb').innerHTML = head + body + (isApp() ? '' : '<p class="dm-mute">「没にする」と「状況調査へ回す」は、開発管理アプリを作った後に使えます。</p>') + foot(act);
    w.querySelector('.dm-mb').classList.add('wide');
  }
  const TODO_BOTSU_REASONS = ['対応済み', '重複している', '必要なくなった', '今はやらない', 'システムでは扱わない'];
  function todoBotsu(id) {
    const x = (st.todos || []).find((t) => String(t.id) === String(id)); if (!x) return;
    const btn = (r) => '<button data-t="' + esc(x.id) + '" data-r="' + r + '" onclick="DevManage.todoBotsuGo(this.dataset.t,this.dataset.r)">' + r + '</button>';
    modal('<p><b>没にする</b>　' + esc(x.title) + '</p><p class="dm-mute">理由を1つ押すと、没になります。</p><div class="dm-act">' + TODO_BOTSU_REASONS.map(btn).join('') + '<button onclick="DevManage.todoBotsuOther()">その他（書いて入力）</button></div>'
      + '<div id="dm-t-other" hidden>' + field('理由', '<textarea id="dm-t-why" rows="3"></textarea>') + '<div class="r"><button data-t="' + esc(x.id) + '" onclick="DevManage.todoBotsuGo(this.dataset.t)">この理由で没にする</button></div></div>'
      + '<p class="dm-mute">ToDoは完了になり、列から消えます。没にしたものは、右上の「没」ボタンで見られます。</p><div class="r"><button onclick="DevManage.closeModal()">やめる</button></div>');
  }
  function todoBotsuOther() { const e = document.getElementById('dm-t-other'); if (e) { e.hidden = false; document.getElementById('dm-t-why').focus(); } }
  async function todoBotsuGo(id, preset) {
    if (st.busy) return;
    const e = document.getElementById('dm-t-why'), reason = preset || (e ? e.value.trim() : '');
    if (!reason) { alert('没にする理由を入力してください'); return; }
    st.busy = true;
    const btns = [...document.querySelectorAll('#dm-mw button')]; btns.forEach((b) => { b.disabled = true; });
    try {
      await api('devTodoBotsu', { todoId: id, reason }, '', { quiet: true });
      closeModal(); todoGone(id);
      if (typeof window.onDevTodoSent === 'function') window.onDevTodoSent(id);
      st.data = await api('getDevManage', {}, '', { quiet: true }); badge(); draw();
    } catch (err) { alert((err && err.message) || '失敗しました'); }
    finally { st.busy = false; btns.forEach((b) => { b.disabled = false; }); }
  }
  const todoGone = (id) => { if (st.todos) st.todos = st.todos.filter((t) => String(t.id) !== String(id)); };
  // TODO は「状況調査」の列にだけ落とせる。落とすと①〜⑤の確認の窓が開く
  let dragTodo = null;
  function tstart(ev, id) {
    dragTodo = id; dragId = null;
    ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', String(id)); } catch (e) { /* noop */ }
    ev.currentTarget.classList.add('drag');
    document.querySelectorAll('.dm-col').forEach((c) => c.classList.add(c.dataset.k === 'inbox' ? 'ok0' : 'ng'));
  }

  // ===== 描画 =====
  function draw() {
    const b = box(); if (!b || st.loading) return;
    if (st.error) { b.innerHTML = '<div class="dm" style="padding:24px"><div style="color:var(--red,#c0392b)">' + esc(st.error) + '</div><p><button class="dm-chip" onclick="DevManage.render(true)">読み直す</button></p></div>'; return; }
    const D = st.data || {}, S = D.status;
    let h = '<div class="dm"><div class="dm-head"><h2>🛠 開発管理</h2><span class="dm-upd">' + (!isApp() && S && S.updated ? '一覧の更新 ' + esc(S.updated) : '') + '</span>'
      + [['board', 'プロセス'], ['docs', '設計書']].map((a) => '<button class="dm-vb ' + (st.view === a[0] ? 'on' : '') + '" onclick="DevManage.view(\'' + a[0] + '\')">' + a[1] + '</button>').join('')
      + '<span class="dm-sp"></span>' + (st.view === 'board' && isApp() ? '<button class="dm-chip" onclick="DevManage.todoOpen()">＋ ToDoから回す</button>' : '') + (st.view === 'board' ? '<button class="dm-chip ' + (st.showDone ? 'on' : '') + '" onclick="DevManage.doneToggle()">✓ 完了分（' + items().filter((x) => x.stage === 'done').length + '件）</button>' : '') + (st.view === 'board' && isApp() ? '<button class="dm-chip ' + (st.showBotsu ? 'on' : '') + '" onclick="DevManage.botsuToggle()">没（' + items().filter((x) => x.stage === 'botsu').length + '件）</button>' : '') + '<button class="dm-chip" onclick="DevManage.render(true)">読み直す</button></div>';
    if (st.view === 'docs') { b.innerHTML = h + docsView() + '</div>'; return; }
    loadTodos();
    h += '<div class="dm-sub">' + [['list', 'リスト'], ['kanban', 'かんばん']].map((a) => '<button class="dm-vb ' + (st.sub === a[0] ? 'on' : '') + '" onclick="DevManage.sub(\'' + a[0] + '\')">' + a[1] + '</button>').join('') + '</div>';
    if (D.cardsError) h += '<div class="dm-wait">' + esc(D.cardsError) + '</div>';
    const wk = D.worker || {};
    h += '<div class="dm-strip"><span>本番 Worker の最後のデプロイ：<b>' + (wk.deployedAt ? esc(String(wk.deployedAt).slice(0, 16).replace('T', ' ')) : 'わかりません') + '</b></span>'
      + ((S && S.release) || []).map((r) => '<span>' + esc(r.label) + '：<b>' + esc(r.value) + '</b>' + (r.date ? ' ' + md(r.date) : '') + '</span>').join('') + '</div>';
    if (!S) { b.innerHTML = h + '<div class="dm-empty">一覧がまだ置かれていません（schedule-dev の worker で node scripts/devstatus-put.mjs --prod）</div></div>'; return; }
    const all = items(), base = all.filter((i) => !st.sys || i.sys === st.sys);
    h += '<div class="dm-chips"><span class="dm-lb">システム</span>' + ['', ...SYSTEMS].map((a) => '<button class="dm-chip ' + (st.sys === a ? 'on' : '') + '" data-a="' + esc(a) + '" onclick="DevManage.system(this.dataset.a)">' + (a ? esc(a) : 'すべて') + '</button>').join('') + '</div>';
    const whos = [...new Set(all.map((i) => i.who).filter(Boolean))];
    const cnt = (w) => (w === '' ? base.length : base.filter((i) => i.who === w).length);
    const mine = pendingForMe(all);
    if (mine.length) h += '<div class="dm-wait" style="font-size:.9em;padding:8px 10px;margin-bottom:8px">あなたの承認待ちが ' + mine.length + ' 件あります：' + mine.map((x) => esc(x.title)).join('、') + '（カードの「承認」「差し戻す」を押してください）</div>';
    h += '<div class="dm-yw"><div class="dm-rail"><div class="dm-lb">担当者</div>' + ['', ...whos].map((w) => '<button class="dm-rb ' + (st.who === w ? 'on' : '') + '" data-w="' + esc(w) + '" onclick="DevManage.who(this.dataset.w)">' + (w ? esc(whoName(w)) : '全員') + '<span>' + cnt(w) + '件</span></button>').join('') + '</div>';
    const list = filtered();
    const dl = list.filter((i) => i.stage === 'done');
    const doneBox = st.showDone ? '<div class="dm-done"><h3>✓ 完了したもの（定着を確認したあと）<small>' + dl.length + '件</small></h3>' + (dl.length ? '<div class="dm-dg">' + dl.map((i) => card(i, DONE)).join('') + '</div>' : '<div class="dm-mute">まだありません。定着を確認すると、ここに入ります。</div>') + '</div>' : '';
    const bl = list.filter((i) => i.stage === 'botsu');
    const botsuBox = st.showBotsu && isApp() ? '<div class="dm-done"><h3>没にしたもの<small>' + bl.length + '件</small></h3>' + (bl.length ? '<div class="dm-dg">' + bl.map((i) => card(i, BOTSU)).join('') + '</div>' : '<div class="dm-mute">ありません</div>') + '</div>' : '';
    if (st.sub === 'list') { b.innerHTML = h + listView(list) + '</div>' + botsuBox + doneBox + '</div>'; return; }
    h += '<div class="dm-cols">' + todoColumn();
    h += STAGES.map((s) => {
      // 列の中は、期限の早い順（期限なしは一番下）。2026-12-24 優先度をやめた
      const l = list.filter((i) => i.stage === s.k).sort((a, c) => (dueOf(a) || '9999').localeCompare(dueOf(c) || '9999')); let show = l, more = '';
      if (s.k === 'all' && l.length > 5) {   // 全体リリースは件数が多いので、新しい5件だけ出して、残りは開く
        const sorted = l.slice().sort((a, c) => (c.date || '').localeCompare(a.date || ''));
        show = st.doneAll ? sorted : sorted.slice(0, 5);
        more = '<div class="dm-more" onclick="DevManage.doneAll()">' + (st.doneAll ? '閉じる' : '古いもの ' + (l.length - 5) + '件を見る') + '</div>';
      }
      return '<div class="dm-col" data-k="' + s.k + '" ondragover="DevManage.over(event,this)" ondragleave="DevManage.leave(this)" ondrop="DevManage.drop(event,\'' + s.k + '\')" style="--c:' + s.c + '"><div class="dm-ch dm-chk" title="押すと、この箱の条件と承認する人が出ます" onclick="DevManage.stage(\'' + s.k + '\')"><b>' + s.t + '</b><i>' + l.length + '</i></div>' + (apLine(s.k) ? '<div class="dm-ap">' + esc(apLine(s.k)) + '</div>' : '') + (show.map((i) => card(i, s)).join('') || '<div class="dm-empty">なし</div>') + more + '</div>';
    }).join('');
    b.innerHTML = h + '</div></div>' + botsuBox + doneBox + '</div>';
  }
  // リスト（一覧が大元）。件名・段階・担当・期限・承認待ち・停滞日数
  function listView(list) {
    const order = FLOW.concat(['botsu', 'done']);
    const by = { stage: (a, c) => order.indexOf(a.stage) - order.indexOf(c.stage) || (dueOf(a) || '9999').localeCompare(dueOf(c) || '9999'),
      due: (a, c) => (dueOf(a) || '9999').localeCompare(dueOf(c) || '9999') };
    const l = list.filter((i) => i.stage !== 'done' && i.stage !== 'botsu').sort(by[st.sort]);
    const th = (t, k) => '<th>' + (k ? '<button class="dm-sort ' + (st.sort === k ? 'on' : '') + '" onclick="DevManage.sort(\'' + k + '\')">' + t + (st.sort === k ? ' ▲' : '') + '</button>' : t) + '</th>';
    const rows = l.map((i) => { const s = stageDef(i.stage), d = dueOf(i), n = stayDays(i);
      const wait = i.pend ? i.pend.need.filter((x) => !i.pend.ok.includes(x)).map(nm).join('・') : '';
      return '<tr tabindex="0" onclick="DevManage.open(' + i.id + ')" onkeydown="if(event.key===\'Enter\')DevManage.open(' + i.id + ')"><td class="t">' + esc(i.title) + (i.hold ? ' <span class="dm-tag" style="background:#fde8e8;color:#9a3b3b">保留</span>' : '') + '</td>'
        + '<td><span class="dm-tag" style="background:' + s.bg + ';color:' + s.c + '">' + s.t + '</span></td><td>' + esc(i.who ? whoName(i.who) : '—') + '</td>'
        + '<td class="' + (isLate(i) ? 'late' : '') + '">' + (d ? md(d) + (isLate(i) ? ' 超過' : '') : '<span class="dm-mute">未定</span>') + '</td>'
        + '<td>' + (wait ? esc(wait) : '—') + '</td><td>' + (n === null ? '—' : n + '日') + '</td></tr>'; }).join('');
    return '<div class="dm-lw"><table class="dm-list"><thead><tr>' + th('件名') + th('段階', 'stage') + th('担当') + th('期限', 'due') + th('承認待ち') + th('停滞') + '</tr></thead><tbody>'
      + todoRows() + (rows || '<tr><td colspan="7" class="dm-empty">開発のカードはありません</td></tr>') + '</tbody></table></div>';
  }
  const tags = (i) => (i.rev ? '<span class="dm-tag" style="background:#efe8fb;color:#5b2fa6">' + i.rev + 'レビュー中</span>' : '') + (i.hold ? '<span class="dm-tag" style="background:#fde8e8;color:#9a3b3b">保留</span>' : '')
    + (i.mark ? '<span class="dm-tag" style="background:#fff3d6;color:#8a5200">' + esc(i.mark) + '</span>' : '')
    + (i.chk ? '<span class="dm-tag" style="background:#fff3d6;color:#8a5200">確認待ち</span>' : '');
  // ===== ドラッグ＆ドロップで動かす（次の箱にだけ。承認つき。2026-12-15 永野さん）=====
  // 動かせる先。Worker の STAGE_NEXT と同じ（判定は Worker でもする）
  const NEXT = { botsu: [], inbox: ['study'], study: ['design'], design: ['build'], build: ['review'], review: ['prod'], prod: ['partial', 'all'], partial: ['all'], all: ['settle'], settle: ['done'] };
  const me = () => String((st.data && st.data.me) || '');
  const nm = (id) => ((st.data && st.data.names) || {})[id] || ('社員番号' + id);
  const stName = (k) => (stageDef(k) || { t: k }).t;
  const defStage = (k) => { const d = DEF(); return d && d.stages.find((x) => x.k === k); };
  const needOf = (k) => { if (isApp()) return ((defStage(k) || {}).approvers || []); const f = flowOf(k); return (f && f.approveIds) ? f.approveIds.map(String) : []; };
  function pendingForMe(all) { return all.filter((x) => x.pend && x.pend.need.includes(me()) && !x.pend.ok.includes(me())); }
  // カードの「承認待ち」の表示（誰の承認が残っているか。自分が承認者なら、ボタンも出す）
  function waitHtml(i) {
    const p = i.pend; if (!p) return '';
    const left = p.need.filter((x) => !p.ok.includes(x)), mineLeft = left.includes(me());
    return '<div class="dm-wait">⏳ 承認待ち：' + esc(left.map(nm).join('・')) + '（→ ' + esc(stName(p.to)) + 'へ）' + (p.ok.length ? '<br>承認済み：' + esc(p.ok.map(nm).join('・')) : '')
      + '<div class="b">' + (mineLeft ? '<button onclick="event.stopPropagation();DevManage.decide(' + i.id + ',\'approve\')">承認</button><button onclick="event.stopPropagation();DevManage.decide(' + i.id + ',\'reject\')">差し戻す</button>' : '')
      + (p.by === me() ? '<button onclick="event.stopPropagation();DevManage.cancel(' + i.id + ')">取り下げ</button>' : '') + '</div></div>';
  }
  let dragId = null;
  function dstart(ev, id) {
    const i = items()[id]; if (!i) return; dragId = id;
    ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', String(id)); } catch (e) { /* noop */ }
    ev.currentTarget.classList.add('drag');
    const ok = NEXT[i.stage] || [];
    document.querySelectorAll('.dm-col').forEach((c) => c.classList.add(ok.includes(c.dataset.k) ? 'ok0' : 'ng'));
    if (ok.includes('done')) { const z = document.createElement('div'); z.id = 'dm-dz'; z.className = 'dm-dz'; z.textContent = '✓ ここに落とすと「完了」にします'; z.ondragover = (e) => { e.preventDefault(); z.classList.add('ok'); }; z.ondragleave = () => z.classList.remove('ok'); z.ondrop = (e) => { e.preventDefault(); dend(); ask(id, 'done'); }; document.body.appendChild(z); }
  }
  function dend() { dragId = null; dragTodo = null; document.querySelectorAll('.dm-col').forEach((c) => c.classList.remove('ok', 'ok0', 'ng')); document.querySelectorAll('.dm-card.drag').forEach((c) => c.classList.remove('drag')); const z = document.getElementById('dm-dz'); if (z) z.remove(); }
  function over(ev, col) { if (dragTodo != null) { if (col.dataset.k === 'inbox') { ev.preventDefault(); col.classList.add('ok'); } return; } if (dragId == null) return; const i = items()[dragId]; if (i && (NEXT[i.stage] || []).includes(col.dataset.k)) { ev.preventDefault(); col.classList.add('ok'); } }
  function leave(col) { col.classList.remove('ok'); }
  function drop(ev, k) {
    ev.preventDefault(); const id = dragId, todo = dragTodo; dend(); if (todo != null) { if (k === 'inbox') todoOpen(todo); return; } if (id == null) return;
    const i = items()[id]; if (!i || !(NEXT[i.stage] || []).includes(k)) return;
    ask(id, k);
  }
  function modal(html) { closeModal(); const w = document.createElement('div'); w.id = 'dm-mw'; w.className = 'dm dm-mw'; w.innerHTML = '<div class="dm-mb">' + html + '</div>'; document.body.appendChild(w); return w; }
  function closeModal() { const w = document.getElementById('dm-mw'); if (w) w.remove(); }
  // 動かした確認。承認が要る箱なら「承認を送りますか？」
  function ask(id, to) {
    const i = items()[id]; if (!i) return;
    if (isApp()) {
      const miss = (i.card.checklist || []).filter((x) => !x.ok);
      if (miss.length) { modal('<p>完了条件がそろっていません。<br>' + miss.map((x) => '・' + esc(x.t)).join('<br>') + '</p><div class="r"><button onclick="DevManage.closeModal()">閉じる</button></div>'); return; }
    } const need = needOf(i.stage).filter((x) => x !== me());
    const msg = need.length
      ? '「' + esc(i.title) + '」を、<b>' + esc(stName(i.stage)) + '</b> から <b>' + esc(stName(to)) + '</b> へ動かします。<br><b>' + esc(need.map(nm).join('・')) + '</b> に承認を送りますか？<br><span class="dm-mute">承認がそろうまで、カードは今の箱に残り、「承認待ち」と出ます。</span>'
      : '「' + esc(i.title) + '」を、<b>' + esc(stName(i.stage)) + '</b> から <b>' + esc(stName(to)) + '</b> へ動かしますか？<br><span class="dm-mute">' + (needOf(i.stage).length ? 'この箱の承認者はあなただけのため、すぐ動きます。' : 'この箱は承認が要らないため、すぐ動きます。') + '</span>';
    modal('<p>' + msg + '</p><div class="r"><button onclick="DevManage.closeModal()">やめる</button><button class="p" onclick="DevManage.send(' + id + ',\'' + to + '\')">' + (need.length ? '承認を送る' : '動かす') + '</button></div>');
  }
  function after(p, okMsg) {
    return p.then((r) => { st.busy = false; closeModal(); closeItem(); st.data = null; render(); return r; })
      .catch((e) => { st.busy = false; closeModal(); closeItem(); alert((e && e.message) || '失敗しました'); st.data = null; render(); });
  }
  const cardApi = (i, o) => api('devCard', Object.assign({ cardId: i.cid, rev: i.crev }, o), '', { quiet: true });
  function send(id, to) { const i = items()[id]; if (!i || st.busy) return; st.busy = true; const b = document.querySelector('#dm-mw .p'); if (b) { b.disabled = true; b.textContent = '送っています…'; } after(isApp() ? cardApi(i, { op: 'request', to }) : api('requestDevMove', { title: i.title, to }, '', { quiet: true })); }
  function decide(id, d) {
    const i = items()[id]; if (!i || !i.pend) return;
    if (d === 'approve') { modal('<p>「' + esc(i.title) + '」を、<b>' + esc(stName(i.pend.to)) + '</b> へ進めることを承認しますか？</p><div class="r"><button onclick="DevManage.closeModal()">やめる</button><button class="p" onclick="DevManage.decide2(' + id + ',\'approve\')">承認する</button></div>'); return; }
    modal('<p>「' + esc(i.title) + '」を差し戻します。理由を入力してください（依頼した人に残ります）。</p><textarea id="dm-why" placeholder="例：次へ進む条件の「○○」がまだです"></textarea><div class="r"><button onclick="DevManage.closeModal()">やめる</button><button class="p" onclick="DevManage.decide2(' + id + ',\'reject\')">差し戻す</button></div>');
  }
  function decide2(id, d) {
    const i = items()[id]; if (!i) return; const t = document.getElementById('dm-why'); const note = t ? t.value.trim() : '';
    if (d === 'reject' && !note) { alert('差し戻す理由を入力してください'); return; }
    if (st.busy) return; st.busy = true; // 連打しても1回だけ送る
    after(isApp() ? cardApi(i, { op: 'decide', decision: d, note }) : api('decideDevMove', { title: i.title, decision: d, note }, '', { quiet: true }));
  }
  function cancel(id) { const i = items()[id]; if (!i) return; modal('<p>「' + esc(i.title) + '」の承認依頼を取り下げますか？（元の箱のままです）</p><div class="r"><button onclick="DevManage.closeModal()">やめる</button><button class="p" onclick="DevManage.cancel2(' + id + ')">取り下げる</button></div>'); }
  function cancel2(id) { const i = items()[id]; if (!i) return; if (st.busy) return; st.busy = true; after(isApp() ? cardApi(i, { op: 'cancel' }) : api('cancelDevMove', { title: i.title }, '', { quiet: true })); }

  // 一覧のカードの表面は簡易版：題名・担当・開始日→期日・B/A。そのほかは詳細に出す（2026-11-26 永野さん）
  // 開始日・期日は、連動した945の活動の「開始日」「終了日」（Worker の acts）。未連動・未入力は「—」
  function card(i, s) {
    const a = ((st.data && st.data.acts) || {})[i.act];
    const dt = i.due ? '期限 ' + md(i.due) : a && (a.start || a.end) ? (a.start ? md(a.start) : '—') + ' → ' + (a.end ? md(a.end) : '—') : '日付なし';
    const canDrag = !i.pend && ((NEXT[i.stage] || []).length > 0);
    return '<div class="dm-card" ' + (canDrag ? 'draggable="true" ondragstart="DevManage.dstart(event,' + i.id + ')" ondragend="DevManage.dend()" ' : '') + 'style="--c:' + s.c + ';--bg2:' + s.bg + '" onclick="DevManage.open(' + i.id + ')"><div class="t">' + esc(i.title) + '</div>'
      + waitHtml(i)
      + (i.rev ? '<div class="dm-c2"><span class="dm-tag" style="background:#efe8fb;color:#5b2fa6">' + i.rev + 'レビュー中</span></div>' : '')
      + '<div class="dm-c2"><span></span><span>' + (i.who ? esc(whoName(i.who)) : '') + '</span></div>'
      + '<div class="dm-c2"><span class="dm-mute">' + esc(dt) + '</span><button class="dm-cbtn s" title="ビフォー／アフターを比べる" onclick="event.stopPropagation();DevManage.compare(' + i.id + ')">B/A</button></div></div>';
  }
  function flowHtml(i) {
    const idx = i.stage === 'done' ? FLOW.length : FLOW.indexOf(i.stage);
    return FLOW.map((x, n) => { const t = STAGES.find((y) => y.k === x);
      const cls = x === i.stage ? 'on' : (idx >= 0 && n < idx ? 'past' : '');
      return '<div class="dm-st ' + cls + '" style="--c:' + t.c + '">' + t.t + '</div>'; }).join('');
  }
  // ===== 開発カード：上から 承認待ち → ①〜⑤ → この段階の入力 → チェックシート → 折りたたみ（2026-12-23） =====
  const FIVE = [['now', '① 現状・現象'], ['problem', '② 問題提起'], ['cause', '③ 原因'], ['ideal', '④ 理想'], ['need', '⑤ 必要なこと']];
  const todoText = {
    five: FIVE,
    parse(detail) {
      const heads = [['source', '出どころ'], ...FIVE], buf = { rest: [] }; let cur = 'rest';
      String(detail || '').split(/\r?\n/).forEach((l) => { const h = heads.find(([, t]) => l.trim() === '【' + t + '】'); if (h) { cur = h[0]; buf[cur] = []; } else buf[cur].push(l); });
      const join = (k) => (buf[k] || []).join('\n').trim();
      return { rest: join('rest'), source: join('source'), five: Object.fromEntries(FIVE.map(([k]) => [k, join(k)])) };
    },
    compose(o) {
      const parts = String(o.rest || '').trim() ? [String(o.rest).trim()] : [];
      [['source', '出どころ'], ...FIVE].forEach(([k, t]) => { const v = String((k === 'source' ? o.source : (o.five || {})[k]) || '').trim(); if (v) parts.push('【' + t + '】\n' + v); });
      return parts.join('\n\n');
    },
  };
  // メニューの「承認待ちの件数」（index.html の devPendingSet）に、読んだ一覧の件数を伝える
  const badge = () => { if (typeof window.devPendingSet === 'function') window.devPendingSet(pendingForMe(items()).length); };
  const fold = (t, body, id) => '<details class="dm-fold"' + (id ? ' data-f="' + id + '"' : '') + '><summary>' + t + '</summary>' + body + '</details>';
  const at = (s) => (s ? new Date(s).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const ta = (k, v, label) => '<textarea data-k="' + k + '" data-o="' + esc(v || '') + '" rows="2" aria-label="' + esc(label) + '">' + esc(v || '') + '</textarea>';
  const sel = (k, v, opts, label) => '<select data-k="' + k + '" data-o="' + esc(v || '') + '" aria-label="' + esc(label) + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === (v || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  const dateIn = (k, v, label) => '<input type="date" data-k="' + k + '" data-o="' + esc(v || '') + '" value="' + esc(v || '') + '" aria-label="' + esc(label) + '">';
  const field = (label, ctl) => '<div class="dm-f"><span>' + label + '</span>' + ctl + '</div>';
  const ro = (v) => '<div class="dm-v">' + (v ? esc(v) : '<span class="dm-mute">未記入</span>') + '</div>';

  // ===== 必要要件（1件ずつ）。保存の形は読める文章：■ 要件／・補足／確かめ方：… =====
  function reqParse(v) {
    const text = String(v || '').replace(/\r/g, ''); if (!text.trim()) return [];
    const rows = [];
    if (/^■ /m.test(text)) {
      text.split('\n').forEach((l) => {
        if (l.startsWith('■ ')) rows.push({ t: l.slice(2), note: '', ck: '' });
        else if (!rows.length || !l.trim()) return;
        else if (l.startsWith('確かめ方：')) rows[rows.length - 1].ck = l.slice(5);
        else rows[rows.length - 1].note += (rows[rows.length - 1].note ? '\n' : '') + l.replace(/^・/, '');
      });
      return rows;
    }
    // 前の書き方「1. 要件｜確かめ方」。番号の無い行だけなら、そのまま1件にする
    const lines = text.split('\n').filter((l) => l.trim() && !/^【.*】$/.test(l.trim()));
    if (!lines.some((l) => /^\d+[.．]/.test(l))) return [{ t: lines[0] || '', note: lines.slice(1).join('\n'), ck: '' }];
    lines.forEach((l) => { const [a, b] = l.replace(/^\d+[.．]\s*/, '').split('｜'); rows.push({ t: a || '', note: '', ck: b || '' }); });
    return rows;
  }
  const reqText = (rows) => rows.filter((r) => (r.t + r.note + r.ck).trim()).map((r) => '■ ' + (r.t.trim() || '（要件を書く）')
    + r.note.split('\n').filter((l) => l.trim()).map((l) => '\n・' + l.trim()).join('') + (r.ck.trim() ? '\n確かめ方：' + r.ck.trim().replace(/\n/g, ' ') : '')).join('\n\n');
  const reqBody = (r) => '<div class="dm-rt">' + esc(r.t) + '</div>' + (r.note.trim() ? '<ul class="dm-rn">' + r.note.split('\n').filter((l) => l.trim()).map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul>' : '')
    + (r.ck.trim() ? '<div class="dm-rc"><span class="dm-tag">確かめ方</span>' + esc(r.ck) + '</div>' : '');
  function reqView(v) {
    const rows = reqParse(v);
    return rows.length ? '<div class="dm-mute">' + rows.length + '件</div>' + rows.map((r, n) => '<div class="dm-rq"><span class="dm-rno">' + (n + 1) + '</span><div>' + reqBody(r) + '</div></div>').join('') : ro('');
  }
  function reqRow(r) {
    const f = (c, label, v, rows) => '<label class="dm-rl">' + label + (rows ? '<textarea data-r="' + c + '" rows="' + rows + '" oninput="DevManage.reqSync(this)">' + esc(v) + '</textarea>' : '<input type="text" data-r="' + c + '" value="' + esc(v) + '" oninput="DevManage.reqSync(this)">') + '</label>';
    return '<div class="dm-rq"><span class="dm-rno"></span><div>' + f('t', '要件', r.t) + f('note', '補足（1行に1つ）', r.note, Math.max(2, r.note.split('\n').length)) + f('ck', '確かめ方', r.ck, 2)
      + '<button type="button" class="dm-rdel" onclick="DevManage.reqDel(this)">この要件を削除</button></div></div>';
  }
  const reqEdit = (raw) => '<div class="dm-req"><textarea hidden data-k="inputs.d_req" data-o="' + esc(raw || '') + '">' + esc(raw || '') + '</textarea><div class="dm-rows">'
    + reqParse(raw).map(reqRow).join('') + '</div><button type="button" class="dm-btn" onclick="DevManage.reqAdd(this)">＋ 要件を足す</button></div>';
  function reqWrite(box) {
    const g = (row, c) => row.querySelector('[data-r="' + c + '"]').value;
    box.querySelector('textarea[hidden]').value = reqText([...box.querySelectorAll('.dm-rows .dm-rq')].map((r) => ({ t: g(r, 't'), note: g(r, 'note'), ck: g(r, 'ck') })));
  }
  const reqSync = (el) => reqWrite(el.closest('.dm-req'));
  function reqAdd(btn) { const box = btn.closest('.dm-req'); box.querySelector('.dm-rows').insertAdjacentHTML('beforeend', reqRow({ t: '', note: '', ck: '' })); box.querySelector('.dm-rows .dm-rq:last-child input').focus(); }
  function reqDel(btn) { const box = btn.closest('.dm-req'); if (!confirm('この要件を削除しますか？（保存を押すまで反映されません）')) return; btn.closest('.dm-rq').remove(); reqWrite(box); }
  // 本番テスト：同じ行に合否を付ける（保存の形は「合格｜要件」の行）
  const passMap = (v) => Object.fromEntries(String(v || '').split('\n').filter((l) => l.includes('｜')).map((l) => [l.slice(l.indexOf('｜') + 1), l.slice(0, l.indexOf('｜'))]));
  function passEdit(dreq, raw, locked) {
    const rows = reqParse(dreq), m = passMap(raw);
    if (!rows.length) return ro('');
    return '<div class="dm-pass">' + (locked ? '' : '<textarea hidden data-k="inputs.p_req" data-o="' + esc(raw || '') + '">' + esc(raw || '') + '</textarea>')
      + rows.map((r, n) => '<div class="dm-rq"><span class="dm-rno">' + (n + 1) + '</span><div>' + reqBody(r) + (locked ? '<div class="dm-rc">結果：' + esc(m[r.t] || '未実施') + '</div>'
        : '<select data-t="' + esc(r.t) + '" aria-label="結果" onchange="DevManage.passSync(this)">' + ['未実施', '合格', '不合格'].map((o) => '<option' + ((m[r.t] || '未実施') === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>') + '</div></div>').join('') + '</div>';
  }
  function passSync(el) {
    const box = el.closest('.dm-pass');
    box.querySelector('textarea[hidden]').value = [...box.querySelectorAll('select[data-t]')].filter((s) => s.value !== '未実施').map((s) => s.value + '｜' + s.dataset.t).join('\n');
  }

  // ===== ビフォー／アフター（カードは右に出したまま、左の広い場所に開く） =====
  const hasScreens = () => { const d = defStage('design'); return !!(d && d.inputs.some((x) => x.k === 'd_screens')); };
  const screens = (c) => { try { const a = JSON.parse((c.inputs || {}).d_screens || '[]'); return Array.isArray(a) ? a.filter((x) => x && (x.before || x.after)) : []; } catch (e) { return []; } };
  function baButton(c) {
    if (!hasScreens() || (!['design', 'build', 'review'].includes(c.stage) && !screens(c).length)) return '';
    // もともとの比較画面（設計図）を開く。このカードだけの画面の案があるときは、別のボタンで出す（2026-12-24）
    return '<div class="dm-act"><button class="dm-btn" onclick="DevManage.baCompare()">ビフォー／アフターを見る</button>' + (screens(c).length ? '<button class="dm-btn" onclick="DevManage.ba()">このカードの画面の案（' + screens(c).length + '）</button>' : '') + '</div>';
  }
  // 中の HTML はスクリプトも外への読み込みもできない枠で出す
  const baDoc = (h) => '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>body{font-family:sans-serif;font-size:14px;margin:12px;color:#222;background:#fff}*{box-sizing:border-box}</style>' + h;
  function baDraw() {
    const old = document.getElementById('dm-ba'); if (old) old.remove();
    const i = openCard(), root = document.getElementById('dm-drw'); if (!i || !root || st.ba !== i.cid) return;
    const list = screens(i.card), n = Math.min(st.baN || 0, Math.max(list.length - 1, 0)), x = list[n];
    const el = document.createElement('div'); el.id = 'dm-ba'; el.className = 'dm';
    const side = (t, h) => '<div class="dm-bas"><div class="dm-mute">' + t + '</div>' + (h ? '<iframe sandbox="" title="' + t + '" srcdoc="' + esc(baDoc(h)) + '"></iframe>' : '<div class="dm-bx dm-mute">ありません</div>') + '</div>';
    el.innerHTML = '<div class="dm-bah"><b>' + esc(i.title) + '　ビフォー／アフター</b><button class="dm-btn" onclick="DevManage.ba()">閉じる</button></div>'
      + (list.length > 1 ? '<div class="dm-act">' + list.map((s, k) => '<button class="dm-btn' + (k === n ? ' p' : '') + '" onclick="DevManage.baTab(' + k + ')">' + esc(s.name || ('画面' + (k + 1))) + '</button>').join('') + '</div>' : '')
      + (x ? '<div class="dm-bag">' + side('ビフォー（今の画面）', x.before) + side('アフター（案）', x.after) + '</div>' : '<div class="dm-bx dm-mute">まだ画面の案がありません。話しながら作って、ここに入れます。</div>');
    root.appendChild(el); fitBeside();
  }
  function baToggle() { const i = openCard(); if (!i) return; closePop(); st.gp = null; gpDraw(); st.ba = st.ba === i.cid ? null : i.cid; st.baN = 0; baDraw(); }
  function baCompare() { const i = openCard(); if (!i) return; st.ba = null; st.gp = null; baDraw(); gpDraw(); openCompare(i.id, true); }
  function baTab(n) { st.baN = n; baDraw(); }
  // ガント（左に開く。右のカードはそのまま操作できる）
  function gpDraw() {
    const old = document.getElementById('dm-gp'); if (old) old.remove();
    const i = openCard(), root = document.getElementById('dm-drw'); if (!i || !root || st.gp !== i.cid) return;
    const el = document.createElement('div'); el.id = 'dm-gp'; el.className = 'dm';
    el.innerHTML = '<div class="dm-bah"><b>' + esc(i.title) + '　ガント</b><button class="dm-btn" onclick="DevManage.gp()">閉じる</button></div><div id="dm-gantt">' + ganttBox(i) + '</div>';
    root.appendChild(el); fitBeside();
  }
  function gpToggle() { const i = openCard(); if (!i) return; closePop(); st.ba = null; baDraw(); st.gp = st.gp === i.cid ? null : i.cid; gpDraw(); loadTasks(i); }

  function fiveBlock(i) {
    if (!isApp()) {
      const s = i.sh || {}, v = { now: s.now, problem: s.problem };
      return '<h4>①〜⑤</h4><div class="dm-bx">' + FIVE.map(([k, t]) => field(t, ro(v[k]))).join('') + '</div>';
    }
    const c = i.card, locked = !!c.pending || c.stage === 'done' || c.stage === 'botsu', inbox = c.stage === 'inbox';
    return '<h4>①〜⑤' + (inbox ? '（調べて直す）' : '（調査後の内容）') + '</h4><div class="dm-bx">' + field('システム', locked ? ro(c.system || 'HALO') : sel('system', c.system || 'HALO', SYSTEMS.map((x) => [x, x]), 'システム')) + FIVE.map(([k, t]) => {
      const before = (c.todoFive || {})[k] || '', changed = before && before !== c.five[k];
      const mark = (changed ? fold('変更あり：最初の内容を見る', ro(before)) : '');
      const edit = !locked && (inbox || (c.legacy && !c.five[k]));
      const sure = inbox && !locked ? sel('sure.' + k, c.sure[k], [['', '区分を選ぶ'], ['確認済み', '確認済み'], ['仮説', '仮説']], t + 'の区分') : (c.sure[k] ? '<span class="dm-tag" style="background:#eceff3;color:#4b5563">' + esc(c.sure[k]) + '</span>' : '');
      return '<div class="dm-f"><span>' + t + ' ' + sure + '</span>' + (edit ? ta('five.' + k, c.five[k], t) : ro(c.five[k])) + mark + '</div>';
    }).join('') + '</div>';
  }

  // 部分リリース（段階ごとに行を足せる）。保存の形は [{date, dept:[], role:[], etc}] の JSON
  function relParse(v) {
    try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.map((r) => ({ date: String(r.date || ''), dept: r.dept || [], role: r.role || [], etc: String(r.etc || ''), ok: r.ok || [] })) : []; } catch (e) { return []; }
  }
  const relWho = (r) => r.dept.concat(r.role, r.etc ? [r.etc] : []).join('、');
  const relTag = (v) => { const a = relParse(v); if (!a.length) return ''; const r = a[0];
    return '<span class="dm-tag" style="background:#e8eefc;color:#1d3f8f">部分リリース ' + (r.date ? md(r.date) : '期日未定') + (relWho(r) ? '（' + esc(relWho(r)) + '）' : '') + (a.length > 1 ? ' ほか' + (a.length - 1) + '件' : '') + '</span>'; };
  const relMarks = (r) => (r.dept.length ? '<div class="dm-mute">承認：' + r.dept.map((d) => (r.ok.includes(d) ? '✓ ' : '□ ') + esc(d)).join('　') + '</div>' : '');
  const relView = (v, full) => { const a = relParse(v); return a.length ? a.map((r, n) => '<div class="dm-v">' + (full ? '' : (n + 1) + '回目　') + (r.date ? md(r.date) : '期日未定') + '　' + esc(relWho(r) || '対象未定') + relMarks(r) + '</div>').join('') : '<div class="dm-v"><span class="dm-mute">' + (full ? '未記入' : 'なし（最初から全体リリース）') + '</span></div>'; };
  // 部門ごとの「承認を得た」
  const okBox = (depts, ok) => depts.map((d) => '<label><input type="checkbox" data-to="ok" value="' + esc(d) + '"' + (ok.includes(d) ? ' checked' : '') + ' onchange="DevManage.relSync(this)"> ' + esc(d) + 'の承認を得た</label>').join('');
  function relRow(r, full) {
    const org = (st.data && st.data.org) || { depts: [], roles: [] };
    const group = (kind, label, all, on) => { const list = all.concat(on.filter((x) => !all.includes(x)));
      return '<fieldset class="dm-to"><legend>' + label + '（複数選べます）</legend>' + (list.length ? list.map((x) => '<label><input type="checkbox" data-to="' + kind + '" value="' + esc(x) + '"' + (on.includes(x) ? ' checked' : '') + ' onchange="DevManage.relSync(this)"> ' + esc(x) + '</label>').join('') : '<span class="dm-mute">一覧を読めませんでした</span>') + '</fieldset>'; };
    return '<div class="dm-rel"><label class="dm-rl">期日<input type="date" data-to="date" value="' + esc(r.date) + '" onchange="DevManage.relSync(this)"></label>' + group('dept', full ? '対象部門' : '部門', org.depts, r.dept)
      + (full ? '' : group('role', '役職', org.roles, r.role) + '<label class="dm-rl">そのほか（人の名前など）<input type="text" data-to="etc" value="' + esc(r.etc) + '" oninput="DevManage.relSync(this)"></label>')
      + '<div class="dm-to dm-okbox">' + okBox(r.dept, r.ok) + '</div>'
      + (full ? '' : '<button type="button" class="dm-rdel" onclick="DevManage.relDel(this)">この部分リリースを削除</button>') + '</div>';
  }
  const relBlank = () => ({ date: '', dept: [], role: [], etc: '', ok: [] });
  const relRowsHtml = (raw, full) => (full ? [relParse(raw)[0] || relBlank()] : relParse(raw)).map((r) => relRow(r, full)).join('');
  const relEdit = (raw, k) => { const full = k === 'all_rel';
    return '<div class="dm-rels"' + (full ? ' data-full="1"' : '') + '><textarea hidden data-k="inputs.' + k + '" data-o="' + esc(raw || '') + '">' + esc(raw || '') + '</textarea><div class="dm-relrows">' + relRowsHtml(raw, full) + '</div>'
      + (full ? '' : '<button type="button" class="dm-btn" onclick="DevManage.relAdd(this)">＋ 部分リリースを足す</button>') + '</div>'; };
  function relWrite(box) {
    const rows = [...box.querySelectorAll('.dm-rel')].map((e) => { const on = (k) => [...e.querySelectorAll('input[data-to="' + k + '"]:checked')].map((x) => x.value);
      const etc = e.querySelector('input[data-to="etc"]'), dept = on('dept');
      return { date: e.querySelector('input[data-to="date"]').value, dept, role: on('role'), etc: etc ? etc.value.trim() : '', ok: on('ok').filter((x) => dept.includes(x)) }; })
      .filter((r) => r.date || r.dept.length || r.role.length || r.etc);
    box.querySelector('textarea[hidden]').value = rows.length ? JSON.stringify(rows) : '';
  }
  function relSync(el) {
    if (el.dataset.to === 'dept') { // 部門を選び直したら、承認の欄も合わせる（付けたチェックは残す）
      const row = el.closest('.dm-rel'), on = (k) => [...row.querySelectorAll('input[data-to="' + k + '"]:checked')].map((x) => x.value);
      row.querySelector('.dm-okbox').innerHTML = okBox(on('dept'), on('ok'));
    }
    relWrite(el.closest('.dm-rels'));
  }
  function relAdd(el) { el.closest('.dm-rels').querySelector('.dm-relrows').insertAdjacentHTML('beforeend', relRow(relBlank())); }
  function relDel(el) {
    const box = el.closest('.dm-rels'); if (!confirm('この部分リリースを削除しますか？')) return;
    el.closest('.dm-rel').remove(); relWrite(box);
  }
  // レビューの指摘（1件ずつ）と、本番テストでの改善の確認
  const jsonOr = (v, d) => { try { return JSON.parse(v) || d; } catch (e) { return d; } };
  const findParse = (v) => { const a = jsonOr(v || '[]', []); return Array.isArray(a) ? a.map((r) => ({ id: String(r.id || ''), text: String(r.text || ''), by: String(r.by || ''), fix: String(r.fix || '') })) : []; };
  const findSnap = (r) => r.text + '｜' + r.fix;
  const findHead = (r, n) => '<div class="dm-v"><b>' + (n + 1) + '.</b> ' + esc(r.text) + '</div>' + (r.by ? '<div class="dm-mute">指摘した人：' + esc(r.by) + '</div>' : '') + '<div class="dm-v">対応：' + (r.fix ? esc(r.fix) : '<span class="dm-mute">未記入</span>') + '</div>';
  const findView = (v) => { const a = findParse(v); return a.length ? a.map((r, n) => '<div class="dm-rel">' + findHead(r, n) + '</div>').join('') : '<div class="dm-v"><span class="dm-mute">指摘はありません</span></div>'; };
  function findRow(r) {
    return '<div class="dm-find" data-id="' + esc(r.id) + '"><label class="dm-rl">指摘の内容<textarea rows="2" data-fd="text" oninput="DevManage.findSync(this)">' + esc(r.text) + '</textarea></label>'
      + '<label class="dm-rl">指摘した人<input type="text" data-fd="by" value="' + esc(r.by) + '" oninput="DevManage.findSync(this)"></label>'
      + '<label class="dm-rl">対応した内容<textarea rows="2" data-fd="fix" oninput="DevManage.findSync(this)">' + esc(r.fix) + '</textarea></label>'
      + '<button type="button" class="dm-rdel" onclick="DevManage.findDel(this)">この指摘を削除</button></div>';
  }
  const findEdit = (raw) => '<div class="dm-finds"><textarea hidden data-k="inputs.r_find" data-o="' + esc(raw || '') + '">' + esc(raw || '') + '</textarea><div class="dm-findrows">' + findParse(raw).map(findRow).join('') + '</div>'
    + '<button type="button" class="dm-btn" onclick="DevManage.findAdd(this)">＋ 指摘を足す</button></div>';
  function findWrite(box) {
    const rows = [...box.querySelectorAll('.dm-find')].map((e) => { const g = (k) => e.querySelector('[data-fd="' + k + '"]').value; return { id: e.dataset.id, text: g('text'), by: g('by'), fix: g('fix') }; })
      .filter((r) => r.text.trim() || r.by.trim() || r.fix.trim());
    box.querySelector('textarea[hidden]').value = rows.length ? JSON.stringify(rows) : '';
  }
  const findSync = (el) => findWrite(el.closest('.dm-finds'));
  function findAdd(el) { el.closest('.dm-finds').querySelector('.dm-findrows').insertAdjacentHTML('beforeend', findRow({ id: Math.random().toString(36).slice(2, 10), text: '', by: '', fix: '' })); }
  function findDel(el) {
    const box = el.closest('.dm-finds'); if (!confirm('この指摘を削除しますか？')) return;
    el.closest('.dm-find').remove(); findWrite(box);
  }
  function findCheck(list, raw, locked) {
    const a = findParse(list), o = jsonOr(raw || '{}', {});
    if (!a.length) return '<div class="dm-v"><span class="dm-mute">レビューの指摘はありません</span></div>';
    const rows = a.map((r, n) => { const x = o[r.id], cur = x && x.s === findSnap(r) ? x.r : '';
      const opts = [['', '未確認'], ['ok', '改善した'], ['ng', '改善していない']];
      return '<div class="dm-rel">' + findHead(r, n) + (locked ? '<b>' + (opts.find((y) => y[0] === cur) || opts[0])[1] + '</b>'
        : '<select data-id="' + esc(r.id) + '" data-s="' + esc(findSnap(r)) + '" aria-label="指摘' + (n + 1) + 'の確認" onchange="DevManage.markSync(this)">' + opts.map((y) => '<option value="' + y[0] + '"' + (y[0] === cur ? ' selected' : '') + '>' + y[1] + '</option>').join('') + '</select>') + '</div>'; }).join('');
    return '<div class="dm-marks">' + (locked ? '' : '<textarea hidden data-k="inputs.p_find" data-o="' + esc(raw || '') + '">' + esc(raw || '') + '</textarea>') + rows + '</div>';
  }
  function markSync(el) {
    const box = el.closest('.dm-marks'), t = box.querySelector('textarea[hidden]'), o = jsonOr(t.value || '{}', {});
    if (el.value) o[el.dataset.id] = { r: el.value, s: el.dataset.s }; else delete o[el.dataset.id];
    t.value = Object.keys(o).length ? JSON.stringify(o) : '';
  }
  function inputCtl(c, x, locked) {
    const v = c.inputs[x.k];
    if (x.k === 'd_req') return field(x.t, locked ? reqView(v) : reqEdit(v));
    if (x.k === 'r_find') return '<div class="dm-f"><span>' + x.t + '</span>' + (locked ? findView(v) : findEdit(v)) + '</div>';
    if (x.k === 'p_find') return '<div class="dm-f"><span>' + x.t + '</span>' + findCheck(c.inputs.r_find, v, locked) + '</div>';
    if (x.k === 'p_req') return field(x.t, passEdit(c.inputs.d_req, v, locked));
    const isRel = x.k === 'rels' || x.k === 'all_rel';
    if (locked) return field(x.t, isRel ? relView(v, x.k === 'all_rel') : ro(v));
    if (isRel) return '<div class="dm-f"><span>' + x.t + '</span>' + relEdit(v, x.k) + '</div>';
    return field(x.t, x.k === 'd_checkDate' ? dateIn('inputs.' + x.k, v, x.t) : ta('inputs.' + x.k, v, x.t));
  }
  function stageBlock(i) {
    const c = i.card, d = defStage(c.stage); if (!d) return c.stage === 'botsu' ? '<h4>没の理由</h4><div class="dm-bx">' + ro(c.reason) + '</div>' : '';
    const locked = !!c.pending;
    let h = '';
    const who = () => field('担当', locked ? ro(c.who ? whoName(c.who) : '') : sel('who', c.who, [['', '選ぶ']].concat(Object.entries((st.data && st.data.names) || {}).concat(c.who && !(st.data.names || {})[c.who] ? [[c.who, '社員番号' + c.who]] : [])), '担当'));
    if (c.stage === 'inbox') {
      h += field('出どころ', locked ? ro(c.source) : ta('source', c.source, '出どころ'))
        + field('判定', locked ? ro(c.judge) : sel('judge', c.judge === '没' ? '' : c.judge, [['', '選ぶ'], ['進める', '進める'], ['保留', '保留']], '判定'))
        + field('再確認する日（保留のとき）', locked ? ro(c.recheck) : dateIn('recheck', c.recheck, '再確認する日')) + who();
    }
    if (c.stage === 'study') {
      h += who() + field('期限', locked ? ro(c.due) : dateIn('due', c.due, '期限'));
    }
    h += d.inputs.filter((x) => x.k !== 'd_screens').map((x) => inputCtl(c, x, locked)).join('');
    return '<h4>この段階の入力</h4><div class="dm-bx">' + h + (locked ? '' : '<div class="dm-act"><button class="dm-btn" onclick="DevManage.save()">保存</button></div>') + '</div>';
  }

  function checkBlock(i) {
    const c = i.card, list = c.checklist || []; if (!list.length) return '';
    const ok = list.filter((x) => x.ok).length, all = ok === list.length;
    let h = '<h4>チェックシート ' + ok + '／' + list.length + '</h4><div class="dm-bx">' + list.map((x) => '<label class="dm-ckl"><input type="checkbox"' + (x.ok ? ' checked' : '') + (x.auto || c.pending ? ' disabled' : '') + ' onchange="DevManage.check(\'' + x.k + '\',this.checked)"><span>' + esc(x.t)
      + (x.auto ? ' <small>自動</small>' : x.ok ? ' <small>' + esc(nm(x.by)) + ' ' + at(x.at) + '</small>' : '') + '</span></label>').join('');
    if (!c.pending) {
      h += '<div class="dm-act">' + (NEXT[c.stage] || []).map((k) => '<button class="dm-btn p"' + (all ? '' : ' disabled') + ' onclick="DevManage.req(\'' + k + '\')">' + (needOf(c.stage).some((x) => x !== me()) ? '承認を依頼' : '次へ進める') + '（→ ' + esc(stName(k)) + '）</button>').join('') + '</div>'
        + (all ? '' : '<div class="dm-mute">すべてにチェックが付くと押せます。入力は「保存」を押すと反映されます。</div>');
    }
    return h + '</div>';
  }

  const LOG_T = { create: '作成', save: '入力を保存', check: 'チェック', uncheck: 'チェックを外した', request: '承認を依頼', approve: '承認', reject: '差し戻し', cancel: '依頼を取り下げ', move: '段階を移動' };
  function logBlock(i) {
    const log = isApp() ? i.card.log : ((st.data && st.data.moveLog) || []).filter((x) => x.title === i.title);
    const rows = log.slice().reverse().map((x) => '<div class="dm-tk"><span class="dm-mute">' + at(x.at) + '</span><span class="dm-tkt">' + (LOG_T[x.kind] || esc(x.kind)) + (x.to ? '（→ ' + esc(stName(x.to)) + '）' : '') + '</span><span class="dm-mute">' + esc(x.by === 'migrate' ? '移行' : nm(x.by)) + (x.note ? '：' + esc(x.note) : '') + '</span></div>').join('');
    return fold('履歴', rows || '<div class="dm-mute">まだありません</div>', 'log');
  }

  // 前の段階で入力した内容（今の段階より前だけ。先の段階は出さない）
  function pastBlock(i) {
    const c = i.card, d = DEF(); if (!d) return '';
    const idx = c.stage === 'done' ? FLOW.length : c.stage === 'botsu' ? 1 : FLOW.indexOf(c.stage);
    const seen = new Set();
    return d.stages.filter((s, n) => n < idx).map((s) => {
      const rows = (s.k === 'inbox' ? field('出どころ', ro(c.source)) + field('判定', ro(c.judge)) : '') + s.inputs.filter((x) => !seen.has(x.k) && seen.add(x.k)).map((x) => field(x.t, x.k === 'rels' || x.k === 'all_rel' ? relView(c.inputs[x.k], x.k === 'all_rel') : ro(c.inputs[x.k]))).join('');
      return rows ? fold(esc(s.t) + 'の内容', rows, s.k) : '';
    }).join('');
  }

  // 最後の依頼が差し戻されたままなら、理由をカードの上に出す
  function rejectHtml(i) {
    if (!isApp()) return '';
    const last = (i.card.log || []).filter((x) => ['request', 'reject', 'cancel', 'move'].includes(x.kind)).pop();
    return last && last.kind === 'reject' ? '<div class="dm-wait">↩ 差し戻し（' + esc(nm(last.by)) + ' ' + at(last.at) + '）：' + esc(last.note) + '</div>' : '';
  }
  // ふだんの表示で、その段階の判断に要る前の内容（読むだけ）
  function refBlock(i) {
    const c = i.card, v = (k) => c.inputs[k];
    const box = (t, rows) => '<h4>' + t + '</h4><div class="dm-bx">' + rows.map(([l, x]) => field(l, ro(x))).join('') + '</div>';
    // 構築に戻って直すときも、レビューの指摘が読めるようにする
    const found = c.stage === 'build' && findParse(v('r_find')).length ? '<h4>レビューの指摘</h4><div class="dm-bx">' + findView(v('r_find')) + '</div>' : '';
    // 構築とレビューは、設計の項目をそのまま読む（2026-12-24 永野さん）
    if (['build', 'review'].includes(c.stage)) return found + '<h4>設計の内容</h4><div class="dm-bx">' + ((defStage('design') || {}).inputs || []).filter((x) => x.k !== 'd_screens').map((x) => field(x.t, x.k === 'd_req' ? reqView(v(x.k)) : ro(v(x.k)))).join('') + '</div>';
    // 部分リリースと全体リリースでも、定着確認の条件を見ながら進める（2026-12-24 永野さん）
    // 期日設定では、状況調査の簡易設計を読んで決める（2026-12-25 永野さん）
    if (c.stage === 'study') return box('簡易設計（状況調査の内容）', [['作る機能と流れの案', v('k_flow')], ['影響範囲', v('k_area')], ['関係部署・導入先の予定', v('k_dept')]]);
    const rel = ['prod', 'partial', 'all'].includes(c.stage) && (v('rels') || v('all_rel'))
      ? '<h4>リリースの予定（期日設定で決めた内容）</h4><div class="dm-bx">' + field('部分リリース', relView(v('rels'))) + field('全体リリース', relView(v('all_rel'), true)) + '</div>' : '';
    if (['partial', 'all', 'settle'].includes(c.stage)) return rel + box('定着の条件（設計の内容）', [['完了条件と定着の指標', v('d_done')], ['確認日', v('d_checkDate')]]);
    if (rel) return rel;
    return '';
  }
  // 「詳細」：全項目を出して直せる（承認待ち・完了・没は読むだけ）
  function detailBlock(i) {
    const seen = new Set();
    const c = i.card, d = DEF(), locked = !!c.pending || c.stage === 'done' || c.stage === 'botsu';
    const txt = (k, v, t) => field(t, locked ? ro(v) : ta(k, v, t));
    const names = [['', '選ぶ']].concat(Object.entries((st.data && st.data.names) || {}).concat(c.who && !((st.data && st.data.names) || {})[c.who] ? [[c.who, '社員番号' + c.who]] : []));
    let h = '<h4>①〜⑤</h4><div class="dm-bx">' + field('システム', locked ? ro(c.system || 'HALO') : sel('system', c.system || 'HALO', SYSTEMS.map((x) => [x, x]), 'システム'))
      + txt('source', c.source, '出どころ') + FIVE.map(([k, t]) => txt('five.' + k, c.five[k], t)).join('') + '</div>';
    h += '<h4>担当と期限</h4><div class="dm-bx">' + field('担当', locked ? ro(c.who ? whoName(c.who) : '') : sel('who', c.who, names, '担当')) + field('期限', locked ? ro(c.due) : dateIn('due', c.due, '期限')) + '</div>';
    h += d.stages.filter((s) => s.inputs.length).map((s) => '<h4>' + esc(s.t) + '</h4><div class="dm-bx">'
      + s.inputs.filter((x) => !seen.has(x.k) && seen.add(x.k)).map((x) => (x.k !== 'd_screens' ? inputCtl(c, x, locked) : locked ? '' : fold('画面の案のデータ（Claudeが入れる欄）', ta('inputs.d_screens', c.inputs.d_screens, x.t), 'scr'))).join('') + '</div>').join('');
    return h + (locked ? '' : '<div class="dm-act"><button class="dm-btn p" onclick="DevManage.save()">保存</button></div>');
  }
  function changedBlock(list) {
    if (!list.length) return '';
    return '<h4>変更あり</h4><div class="dm-bx">' + list.slice().reverse().map((x) => '<div class="dm-tk"><span class="dm-mute">' + at(x.at) + ' ' + esc(nm(x.by)) + '</span><span class="dm-tkt">' + esc(x.label) + '：' + esc(x.from) + ' → ' + (esc(x.to) || '（空欄）') + '</span></div>').join('') + '</div>';
  }
  function toggleDetail() {
    const i = openCard(); if (!i || st.busy) return;
    if (patchFromForm() && !confirm('保存していない入力があります。切り替えますか？')) return;
    st.detail = st.detail === i.cid ? null : i.cid;
    openItem(i.id);
  }
  function openItem(id) {
    const i = items()[id]; if (!i) return; const s = stageDef(i.stage);
    st.open = isApp() ? i.cid : i.title;
    const el = document.createElement('div'); el.id = 'dm-drw';
    const n = stayDays(i), d = dueOf(i);
    const detail = isApp() && st.detail === i.cid, changed = (isApp() && i.card.changed) || [];
    let h = '<div class="dm-ov" onclick="DevManage.closeItem(true)"></div><div class="dm dm-dr"><button class="x" aria-label="閉じる" onclick="DevManage.closeItem(true)">×</button><h2>' + esc(i.title) + '</h2><div class="dm-meta"><span class="dm-tag" style="background:' + s.bg + ';color:' + s.c + '">' + s.t + '</span>'
      + tags(i) + (i.area ? '<span class="dm-area">' + esc(i.area) + '</span>' : '') + (i.who ? '<span>担当 ' + esc(whoName(i.who)) + '</span>' : '')
      + (d ? '<span' + (isLate(i) ? ' class="late"' : '') + '>期限 ' + md(d) + '</span>' : '') + (n === null ? '' : '<span>停滞 ' + n + '日</span>') + (isApp() && i.card.todoId ? '<span>元ToDo #' + esc(i.card.todoId) + '</span>' : '') + (isApp() ? relTag(i.card.inputs.rels) : '') + (changed.length ? '<span class="dm-tag" style="background:#fff3d6;color:#8a5200">変更あり ' + changed.length + '件</span>' : '') + '</div>';
    if (isApp()) h += '<div class="dm-act"><button class="dm-btn" onclick="DevManage.detail()">' + (detail ? '← この段階の表示に戻る' : '詳細（全項目）') + '</button></div>';
    if (i.pend) h += waitHtml(i);
    else h += rejectHtml(i);
    const stg = isApp() ? i.card.stage : '';
    // ①〜⑤は判断の土台なので、どの段階でも出す（2026-12-24 永野さん）
    if (detail) h += detailBlock(i) + changedBlock(changed);
    else h += fiveBlock(i);
    if (isApp()) {
      h += baButton(i.card);
      if (!detail) h += refBlock(i) + stageBlock(i);
      // ガントはカードの中だと狭いので、左の広い場所に開く（2026-12-24 永野さん）
      if (detail || stg === 'study') h += '<div class="dm-act"><button class="dm-btn" onclick="DevManage.gp()">ガントを見る</button></div>';
      if (!detail) h += checkBlock(i);
      const c = i.card;
      const acts = [];
      if (c.stage === 'inbox' && !c.pending) acts.push('<button class="dm-btn" onclick="DevManage.reason(\'botsu\')">没にする</button>');
      if (c.stage === 'botsu') acts.push('<button class="dm-btn" onclick="DevManage.revive()">状況調査に戻す</button>');
      if (!['inbox', 'botsu', 'done'].includes(c.stage)) acts.push('<button class="dm-btn" onclick="DevManage.reason(\'back\')">状況調査に戻す</button>');
      if (acts.length) h += '<div class="dm-act">' + acts.join('') + '</div>';
      
    } else {
      const f = flowOf(i.stage);
      if (f) h += '<h4>この段階の条件と承認</h4><div class="dm-bx dm-sf"><b>次へ進む条件</b>' + ulx(f.cond) + '<b>承認する人</b>' + ulx(f.approver) + '<div class="dm-mute">チェックと入力の保存は、開発管理アプリを作ると使えます。</div></div>';
      if (!i.pend && (NEXT[i.stage] || []).length) h += '<div class="dm-act">' + NEXT[i.stage].map((k) => '<button class="dm-btn" onclick="DevManage.closeItem();DevManage.ask(' + i.id + ',\'' + k + '\')">→ ' + esc(stName(k)) + '</button>').join('') + '</div>';
    }
    const info = (i.desc ? '<h4>機能の説明</h4><div class="dm-bx">' + esc(i.desc) + '</div>' : '') + (i.where ? '<h4>いまの状態</h4><div class="dm-bx">' + esc(i.where) + '</div>' : '') + (i.next ? '<h4>次にやること</h4><div class="dm-bx">' + esc(i.next) + '</div>' : '');
    h += fold('タスク', '<div id="dm-tasks">' + tasksBox(i) + '</div>', 'task') + logBlock(i) + (info || i.sh ? fold('これまでの記録（説明・設計図の項目）', info + sheetHtml(i), 'old') : '') + '</div>';
    el.innerHTML = h;
    const old = document.querySelector('#dm-drw .dm-dr');
    const same = old && el.querySelector('.dm-dr') && old.dataset.card === String(isApp() ? i.cid : i.title);
    const top = same ? old.scrollTop : 0, opened = same ? [...old.querySelectorAll('details[open][data-f]')].map((x) => x.dataset.f) : [];
    el.querySelector('.dm-dr').dataset.card = String(isApp() ? i.cid : i.title);
    closeItem(); st.open = isApp() ? i.cid : i.title; document.body.appendChild(el);
    opened.forEach((f) => { const x = el.querySelector('details[data-f="' + f + '"]'); if (x) x.open = true; });
    draftRestore(i); baDraw(); gpDraw();
    el.querySelector('.dm-dr').scrollTop = top;
    loadTasks(i);
  }

  // ---- 開発管理アプリのカードの操作 ----
  const openCard = () => (isApp() && st.open ? items().find((x) => x.cid === st.open) : null);
  function patchFromForm() {
    const p = {}; let n = 0;
    document.querySelectorAll('#dm-drw [data-k]').forEach((e) => {
      if (e.value === e.dataset.o) return;
      const [a, b] = e.dataset.k.split('.'); n++;
      if (b) { p[a] = p[a] || {}; p[a][b] = e.value; } else p[a] = e.value;
    });
    if (n && st.detail && st.detail === st.open) p.detail = true;
    return n ? p : null;
  }
  async function reload() {
    st.data = await api('getDevManage', {}, '', { quiet: true }); badge(); draw();
    const i = openCard(); if (i) openItem(i.id); else closeItem();
  }
  // 入力中のものを先に保存してから操作する。失敗したら画面は描き直さない（入力した文字を消さない）
  const lock = (on) => document.querySelectorAll('#dm-drw .dm-dr textarea, #dm-drw .dm-dr select, #dm-drw .dm-dr input, #dm-drw .dm-dr .dm-btn').forEach((e) => {
    if (on) { if (!e.disabled) { e.disabled = true; e.dataset.lock = '1'; } } else if (e.dataset.lock) { e.disabled = false; delete e.dataset.lock; }
  });
  const typed = () => [...document.querySelectorAll('#dm-drw [data-k]')].filter((e) => e.value !== e.dataset.o).map((e) => [e.dataset.k, e.value]);
  function putVal(k, v) {
    const x = document.querySelector('#dm-drw [data-k="' + k + '"]'); if (!x) return false;
    x.value = v;
    const q = x.closest('.dm-req'); if (q) q.querySelector('.dm-rows').innerHTML = reqParse(v).map(reqRow).join('');
    const rb = x.closest('.dm-rels'); if (rb) rb.querySelector('.dm-relrows').innerHTML = relRowsHtml(v, !!rb.dataset.full);
    const fb = x.closest('.dm-finds'); if (fb) fb.querySelector('.dm-findrows').innerHTML = findParse(v).map(findRow).join('');
    const mb = x.closest('.dm-marks'); if (mb) { const o = jsonOr(v || '{}', {}); mb.querySelectorAll('select[data-id]').forEach((e) => { const m = o[e.dataset.id]; e.value = m && m.s === e.dataset.s ? m.r : ''; }); }
    const pb = x.closest('.dm-pass'); if (pb) { const lines = String(v).split('\n'); pb.querySelectorAll('select').forEach((e) => { const hit = lines.find((l) => l.split('｜').slice(1).join('｜') === e.dataset.t); e.value = hit ? hit.split('｜')[0] : '未実施'; }); }
    return true;
  }
  // ---- 書きかけの控え（2026-12-24 永野さん）：閉じても、このブラウザに残す。保存するまで他の人には見えない ----
  const draftKey = (cid) => 'dm-draft:' + ((st.data && st.data.me) || '') + ':' + cid;
  function draftRead(cid) {
    try { const o = JSON.parse(localStorage.getItem(draftKey(cid)) || '{}'); Object.keys(o).forEach((k) => { if (!(Date.now() - o[k].at < 14 * 86400000)) delete o[k]; }); return o; } catch (e) { return {}; }
  }
  function draftWrite(cid, o) { try { if (Object.keys(o).length) localStorage.setItem(draftKey(cid), JSON.stringify(o)); else localStorage.removeItem(draftKey(cid)); } catch (e) { console.warn('書きかけを控えられません', e && e.message); } }
  function draftSave() {
    const i = openCard(); if (!i || st.busy) return;
    const els = document.querySelectorAll('#dm-drw [data-k]'); if (!els.length) return;
    const o = draftRead(i.cid);
    els.forEach((e) => { const k = e.dataset.k; if (e.value === e.dataset.o) delete o[k]; else o[k] = { v: e.value, o: e.dataset.o, at: Date.now() }; });
    draftWrite(i.cid, o);
  }
  const draftDrop = (cid, keys) => { const o = draftRead(cid); keys.forEach((k) => delete o[k]); draftWrite(cid, o); };
  ['input', 'change', 'click'].forEach((t) => document.addEventListener(t, (e) => { if (e.target && e.target.closest && e.target.closest('#dm-drw')) setTimeout(draftSave, 0); }, true));
  function draftRestore(i) {
    if (!isApp()) return;
    const o = draftRead(i.cid), moved = []; let n = 0;
    Object.keys(o).forEach((k) => {
      const x = document.querySelector('#dm-drw [data-k="' + k + '"]'); if (!x) return;
      if (o[k].v === x.dataset.o) { delete o[k]; return; }
      if (o[k].o !== x.dataset.o) { moved.push(o[k].v); return; } // ほかで内容が変わった欄は、上書きしない
      if (putVal(k, o[k].v)) n++;
    });
    draftWrite(i.cid, o);
    if (!n && !moved.length) return;
    const box = document.createElement('div'); box.className = 'dm-draft';
    box.innerHTML = (n ? '<div><b>書きかけを戻しました。まだ保存していません。</b></div>' : '')
      + (moved.length ? '<div>ほかで内容が変わった欄があるため、次の書きかけは戻していません。</div><textarea readonly rows="3">' + esc(moved.join('\n\n')) + '</textarea>' : '')
      + '<button type="button" class="dm-rdel" onclick="DevManage.draftClear()">書きかけを捨てる</button>';
    const h = document.querySelector('#dm-drw .dm-dr h2'); if (h) h.after(box);
  }
  function draftClear() { const i = openCard(); if (!i || !confirm('書きかけを捨てて、保存されている内容に戻しますか？')) return; draftWrite(i.cid, {}); closeItem(); openItem(i.id); }
  async function run(op) {
    if (st.busy) return; let i = openCard(); if (!i) return;
    st.busy = true;
    let keep = typed();
    try {
      const patch = patchFromForm();
      lock(true);
      if (patch) { await cardApi(i, { op: 'save', patch }); draftDrop(i.cid, keep.map((x) => x[0])); keep = []; await reload(); i = openCard(); lock(true); }
      if (op && i) { await cardApi(i, op); await reload(); }
    } catch (e) {
      // 読み直して描き直し、打った内容は入れ直す（保存はしない。見直して、もう一度押してもらう）
      try { await reload(); } catch (e2) { lock(false); }
      keep.forEach(([k, v]) => putVal(k, v));
      alert(((e && e.message) || '失敗しました') + (keep.length ? '\n入力した内容は画面に残しています。' : ''));
    } finally { st.busy = false; lock(false); }
  }
  function reason(op) {
    modal('<p>' + (op === 'botsu' ? '没にする理由を入力してください。' : '状況調査に戻す理由を入力してください。') + '</p><textarea id="dm-why"></textarea><div class="r"><button onclick="DevManage.closeModal()">やめる</button><button class="p" onclick="DevManage.reason2(\'' + op + '\')">' + (op === 'botsu' ? '没にする' : '戻す') + '</button></div>');
  }
  function reason2(op) { const t = document.getElementById('dm-why'); const note = t ? t.value.trim() : ''; if (!note) { alert('理由を入力してください'); return; } closeModal(); run({ op, note }); }

  // ---- TODO から回す ----
  async function todoOpen(todoId) {
    css();
    try {
      if (!st.data) st.data = await api('getDevManage', {}, '', { quiet: true });
      if (!isApp()) { alert('開発へ回すのは、開発管理アプリを作ってから使えます'); return; }
      if (!todoId) {
        const r = await api('devTodoList', {}, '', { quiet: true });
        modal('<p><b>開発に回すToDoを選ぶ</b><br><span class="dm-mute">鍵なし・未完了で、自分が直せるものだけ出ます。</span></p><div class="dm-pick">' + ((r.todos || []).map((x) => '<button onclick="DevManage.closeModal();DevManage.todoOpen(\'' + esc(x.id) + '\')">#' + esc(x.id) + '　' + esc(x.title) + '</button>').join('') || '<span class="dm-mute">ありません</span>') + '</div><div class="r"><button onclick="DevManage.closeModal()">閉じる</button></div>');
        return;
      }
      const d = await api('devTodoGet', { todoId: String(todoId) }, '', { quiet: true });
      const w = modal('<p><b>ToDo #' + esc(d.id) + '</b>　' + esc(d.title) + '</p>' + field('システム（開発へ回すときに1つ選びます）', '<div class="dm-act">' + SYSTEMS.map((x) => '<label class="dm-btn"><input type="radio" name="dm-t-system" value="' + esc(x) + '"> ' + esc(x) + '</label>').join('') + '</div>') + field('出どころ', '<textarea id="dm-t-source" rows="2">' + esc(d.source) + '</textarea>')
        + FIVE.map(([k, t]) => field(t, '<textarea id="dm-t-' + k + '" rows="2">' + esc(d.five[k]) + '</textarea>')).join('')
        + '<p class="dm-mute">下書きは ToDo の詳細に保存され、ToDoと同じ人が読めます。開発に回すと、ToDoは完了になります。</p><div class="r"><button onclick="DevManage.todoClose()">閉じる</button><button onclick="DevManage.todoPost(\'' + esc(d.id) + '\',false)">下書き保存</button><button class="p" onclick="DevManage.todoPost(\'' + esc(d.id) + '\',true)">開発へ回す</button></div>');
      w.querySelector('.dm-mb').classList.add('wide');
      w.querySelectorAll('textarea').forEach((e) => { e.dataset.o = e.value; });
    } catch (e) { alert((e && e.message) || '読み込めませんでした'); }
  }
  function todoClose() {
    if ([...document.querySelectorAll('#dm-mw textarea')].some((e) => e.value !== e.dataset.o) && !confirm('保存していない入力があります。閉じますか？')) return;
    closeModal();
  }
  async function todoPost(id, send2) {
    if (st.busy) return;
    const g = (k) => { const e = document.getElementById('dm-t-' + k); return e ? e.value.trim() : ''; };
    const picked = document.querySelector('#dm-mw input[name=dm-t-system]:checked');
    const input = { system: picked ? picked.value : '', source: g('source'), five: Object.fromEntries(FIVE.map(([k]) => [k, g(k)])) };
    const miss = FIVE.filter(([k]) => !input.five[k]).map((x) => x[1]);
    if (send2 && !input.system) { alert('システムを1つ選んでください'); return; }
    if (send2 && miss.length) { alert('開発に回すには、次を入力してください：' + miss.join('・')); return; }
    st.busy = true;
    const btns = [...document.querySelectorAll('#dm-mw button')]; btns.forEach((b) => { b.disabled = true; });
    try {
      const r = await api(send2 ? 'devTodoSend' : 'devTodoSave', { todoId: id, input }, '', { quiet: true });
      if (send2) {
        closeModal(); st.data = null; todoGone(id);
        if (typeof window.onDevTodoSent === 'function') window.onDevTodoSent(id); // タスクの TODO の一覧を「完了」にする
        st.data = await api('getDevManage', {}, '', { quiet: true }); badge(); st.open = r.cardId; if (box()) draw(); const i = openCard(); if (i) openItem(i.id);
      } else { document.querySelectorAll('#dm-mw textarea').forEach((e) => { e.dataset.o = e.value; }); alert('下書きを保存しました'); }
    } catch (e) { alert((e && e.message) || '失敗しました'); }
    finally { st.busy = false; btns.forEach((b) => { b.disabled = false; }); }
  }
  // ===== タスク（タスク管理 Kintone 945 の「活動」と連動。見るだけ。追加・更新は945で行う） =====
  const TK_ORDER = { '進行中': 0, '確認待ち': 1, '未着手': 2, '保留': 3, '完了': 4 };
  const TK_COLOR = { '進行中': ['#e8f0ff', '#2f6fed'], '確認待ち': ['#fff3d6', '#8a5200'], '未着手': ['#eceff3', '#6b7280'], '保留': ['#fde8e8', '#9a3b3b'], '完了': ['#e3f6ec', '#1f6b46'] };
  // カードのガント（2026-12-24 永野さん）：この案件のタスクと、同じ担当のほかの案件の期限。赤い線はこの案件の期限
  const dayNo = (d) => Math.round(Date.parse(d + 'T00:00:00Z') / 86400000);
  function ganttBox(i) {
    const r = i.act ? st.tasks[i.act] : { tasks: [] };
    const head = '<h4>ガント</h4><div class="dm-bx">';
    if (!r) return head + '<span class="dm-mute">読み込んでいます…</span></div>';
    const due = dueOf(i), today = todayJst();
    const tasks = (r.tasks || []).filter((x) => x.st !== '完了').sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999'));
    // ガントは全体の予定を出す（2026-12-24 永野さん）。全部の案件を担当ごとに並べ、期限がないものは件名をまとめて出す
    const all = items().filter((x) => x.stage !== 'done' && x.stage !== 'botsu' && x.stage !== 'todo');
    const others = all.filter((x) => dueOf(x));
    const dates = [today, due].concat(...tasks.map((x) => [x.start, x.end]), others.map(dueOf)).filter(Boolean).sort();
    const min = dayNo(dates[0]), max = Math.max(dayNo(dates[dates.length - 1]) + 3, min + 28), pct = (d) => ((dayNo(d) - min) / (max - min) * 100).toFixed(2);
    const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
    const line = due ? '<i class="dm-gd" style="left:' + pct(due) + '%"></i>' : '';
    const row = (label, inner) => '<div class="dm-gr"><span class="dm-gl">' + label + '</span><div class="dm-gt">' + inner + '</div></div>';
    const bar = (a, b, cls) => '<i class="dm-gb ' + cls + '" style="left:' + pct(a) + '%;width:' + Math.max(1.5, (dayNo(b) - dayNo(a) + 1) / (max - min) * 100).toFixed(2) + '%"></i>';
    const scale = [0, 1, 2, 3].map((n) => '<span style="left:' + (n * 25) + '%">' + md(iso(min + Math.round((max - min) * n / 4))) + '</span>').join('');
    let h = head + row('<span class="dm-mute">この案件のタスク</span>', '<div class="dm-gs">' + scale + '</div>');
    if (r.error) h += '<div class="dm-mute">' + esc(r.error) + '</div>';
    else if (!i.act) h += '<div class="dm-mute">タスク管理の活動とつながっていません</div>';
    else if (!tasks.length) h += '<div class="dm-mute">未完了のタスクはありません</div>';
    else h += tasks.map((x) => { const late = x.end && x.end < today ? ' late' : '';
      const inner = x.end ? bar(x.start && x.start <= x.end ? x.start : x.end, x.end, late) + line : '<span class="dm-mute dm-gn">日付なし</span>' + line;
      return row('<span title="' + esc(x.title) + '">' + esc(x.title) + '</span><small class="dm-mute">' + (x.end ? (x.start ? md(x.start) + '〜' : '期限 ') + md(x.end) : '') + '</small>', inner); }).join('');
    h += '<div class="dm-mute dm-gh">全部の案件の予定（担当ごと・期限が早い順）</div>';
    const whos = [...new Set(all.map((x) => x.who || ''))].sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || whoName(a).localeCompare(whoName(b), 'ja'));
    whos.forEach((w) => {
      const mine = all.filter((x) => (x.who || '') === w), dated = mine.filter((x) => dueOf(x)).sort((a, b) => dueOf(a).localeCompare(dueOf(b))), none = mine.filter((x) => !dueOf(x));
      h += '<div class="dm-gw">' + (w ? esc(whoName(w)) : '担当が決まっていない') + '（' + mine.length + '件）</div>';
      h += dated.map((x) => { const d = dueOf(x), late = d < today, me = x.id === i.id;
        return row('<span title="' + esc(x.title) + '"' + (me ? ' class="dm-gme"' : '') + '>' + esc(x.title) + '</span><small class="dm-mute">' + (late ? '期限切れ ' : x.due ? '' : '活動の終了日 ') + md(d) + '</small>', bar(late ? d : today, d, late ? 'late' : me ? '' : 'other') + line); }).join('');
      if (none.length) h += '<div class="dm-mute dm-gnone">期限なし ' + none.length + '件：' + none.map((x) => (x.id === i.id ? '<b>' + esc(x.title) + '</b>' : esc(x.title))).join('、') + '</div>';
    });
    if (due) h += '<div class="dm-mute">赤い線は、この案件の期限（' + md(due) + '）です。</div>';
    return h + '</div>';
  }
  function tasksBox(i) {
    if (!i.act) return '<h4>タスク</h4><div class="dm-bx dm-mute">連動する活動が未設定です（開発状況.json の activityId。タスク管理の活動のレコード番号）</div>';
    const r = st.tasks[i.act];
    if (!r) return '<h4>タスク（タスク管理と連動）</h4><div class="dm-bx dm-mute">読み込んでいます…</div>';
    if (r.error) return '<h4>タスク（タスク管理と連動）</h4><div class="dm-bx dm-mute">' + esc(r.error) + '</div>';
    const ts = (r.tasks || []).slice().sort((a, b) => (TK_ORDER[a.st] ?? 2) - (TK_ORDER[b.st] ?? 2) || (a.end || '9999').localeCompare(b.end || '9999'));
    const open = ts.filter((x) => x.st !== '完了'), done = ts.filter((x) => x.st === '完了').sort((a, b) => (b.done || '').localeCompare(a.done || ''));
    const cnt = ['進行中', '確認待ち', '未着手', '保留'].map((k) => [k, ts.filter((x) => x.st === k).length]).filter((x) => x[1]).map((x) => x[0] + x[1]).concat('完了' + done.length).join('・');
    const row = (x) => { const c = TK_COLOR[x.st] || TK_COLOR['未着手']; const d = x.st === '完了' ? (x.done ? '完了 ' + md(x.done) : '') : (x.end ? '期限 ' + md(x.end) : '');
      return '<div class="dm-tk"><span class="dm-tag" style="background:' + c[0] + ';color:' + c[1] + '">' + esc(x.st) + '</span><span class="dm-tkt">' + esc(x.title) + '</span><span class="dm-mute">' + esc([x.who, d].filter(Boolean).join('・')) + '</span></div>'; };
    const shown = open.concat(done.slice(0, 5));
    return '<h4>タスク（タスク管理の活動「' + esc((r.activity && r.activity.title) || '') + '」と連動）</h4><div class="dm-bx">'
      + (ts.length ? '<div class="dm-mute" style="margin-bottom:4px">' + esc(cnt) + '</div>' + shown.map(row).join('') + (done.length > 5 ? '<div class="dm-mute">ほか完了 ' + (done.length - 5) + '件</div>' : '') : '<span class="dm-mute">この活動の下に、タスクはまだありません</span>')
      + '</div>';
  }
  function loadTasks(i) {
    if (!i.act || st.tasks[i.act]) return;
    api('getDevTasks', { activityId: i.act }, '', { quiet: true })
      .then((r) => { st.tasks[i.act] = r || { tasks: [] }; })
      .catch((e) => { st.tasks[i.act] = { error: (e && e.message) || 'タスクを読み込めませんでした' }; })
      .finally(() => { const el = document.getElementById('dm-tasks'); if (el) el.innerHTML = tasksBox(i); const g = document.getElementById('dm-gantt'); if (g) g.innerHTML = ganttBox(i); });
  }
  // ===== 設計図の項目（記入シート）。中身は開発状況の sheet（Worker が返す）。書いてあるものだけ出す =====
  const kv = (k, v) => (v ? '<div class="dm-kv"><b>' + k + '</b><span>' + esc(v) + '</span></div>' : '');
  function sheetHtml(i) {
    const s = i.sh;
    if (!s) return '<h4>解く問題</h4><div class="dm-bx dm-mute">まだ書かれていません（なぜやるか・誰が確認したか・何を変えたかを残す）</div>';
    const e = s.effect || {}, a = s.after || {}, g = s.gate || {}, f = s.follow || {};
    const sec = (t, body) => (body ? '<h4>' + t + '</h4>' + body : '');
    let h = '<div class="dm-shh">設計図の項目</div>' + (s.draft ? '<div class="dm-bx dm-mute">' + esc(s.draft) + '</div>' : '');
    h += sec('解く問題', s.problem ? '<div class="dm-bx dm-pb">' + esc(s.problem) + '</div>' : '<div class="dm-bx dm-mute">まだ書かれていません</div>');
    h += sec('現状・困りごと', s.now ? '<div class="dm-bx">' + esc(s.now) + '</div>' : '');
    // 成果（会社にとっての成果の量）と難易度（期間＋スキル）で決める。緊急性は例外。未記入は「未判定」と出す
    const hd = s.hard || {}, unk = '<span class="dm-mute">未判定</span>';
    const row = (k, inner) => '<div class="dm-kv"><b>' + k + '</b><span>' + inner + '</span></div>';
    const lvl = (v, why) => (v ? '<span class="dm-tag" style="background:#e8f0ff;color:#2f6fed">' + esc(v) + '</span> ' + esc(why || '') : unk);
    const eff = row('成果', lvl(s.value, s.valueWhy)) + kv('　目標への近さ', e.goal) + kv('　工数削減', e.labor) + kv('　影響範囲', e.scope)
      + row('難易度：期間', hd.period ? esc(hd.period) : unk) + row('難易度：スキル', hd.skill ? esc(hd.skill) : unk)
      + kv('緊急性（例外）', e.urgency);
    h += sec('成果と難易度', '<div class="dm-bx">' + eff + '</div>');
    const aft = kv('画面', a.screen) + kv('データ', a.data) + kv('運用・人', a.ops) + kv('やらないこと', a.out);
    h += sec('アフター（作るもの）', aft ? '<div class="dm-bx">' + aft + '</div>' : '');
    const rv = (s.review || []).map((r) => '<tr><td>' + esc(r.kind) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.who) + '</td><td>' + esc(r.note) + '</td><td>' + esc(r.result) + '</td></tr>').join('');
    h += sec('レビュー記録（先に設計、次にUI）', '<div class="dm-bx">' + (rv ? '<table class="dm-tb"><tr><th>種類</th><th>日付</th><th>確認者</th><th>指摘・直したこと</th><th>結果</th></tr>' + rv + '</table>' : '<span class="dm-mute">まだありません</span>') + '</div>');
    const gt = (g.wide === true ? '全社に影響する' : g.wide === false ? '全社には影響しない' : '') ;
    h += sec('リリース確認', (gt || g.confirmer) ? '<div class="dm-bx">' + kv('全社への影響', gt) + kv('確認者', g.confirmer) + kv('確認日', g.date) + kv('結果', g.result) + '</div>' : '');
    const fl = kv('見直し日', f.when) + kv('解決できたか・効果', f.result) + kv('次にやること', f.next);
    h += sec('定着・フィードバック', fl ? '<div class="dm-bx">' + fl + '</div>' : '');
    const hs = (s.history || []).map((r) => '<tr><td>' + esc(r.v) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.what) + '</td><td>' + esc(r.why) + '</td><td>' + esc(r.ok) + '</td></tr>').join('');
    h += sec('仕様変更履歴（理由も残す）', hs ? '<div class="dm-bx"><table class="dm-tb"><tr><th>版</th><th>日付</th><th>変更内容</th><th>変更の理由</th><th>確認</th></tr>' + hs + '</table></div>' : '');
    return h;
  }
  function stageInfo(k) {
    const t = STAGES.find((x) => x.k === k); if (!t) return;
    const d = defStage(k);
    const f = isApp() && d ? { verb: t.t, judge: [], cond: d.checks.map((c) => c.t), approver: d.approvers.map(nm) } : flowOf(k);
    const el = document.createElement('div'); el.id = 'dm-drw';
    el.innerHTML = '<div class="dm-ov" onclick="DevManage.closeItem()"></div><div class="dm dm-dr dm-sf"><button class="x" onclick="DevManage.closeItem()">×</button><h2>' + esc(t.t) + '</h2>'
      + (f ? (f.check ? '<div class="dm-mute">中身は Claude の案です（要確認）。12/15 の #970 で決めます。</div>' : '')
        + '<h4>やること</h4><div class="dm-bx">' + esc(f.verb || '') + '</div>'
        + '<h4>判断材料</h4>' + ulx(f.judge) + '<h4>次へ進む条件</h4>' + ulx(f.cond) + '<h4>承認する人</h4>' + ulx(f.approver)
        : '<div class="dm-mute">この箱の条件は、まだ入っていません。</div>') + '</div>';
    closeItem(); document.body.appendChild(el);
  }
  function closeItem(byUser) {
    if (byUser === true && patchFromForm()) { draftSave(); if (!confirm('保存していない入力があります。閉じますか？\n（書きかけはこのブラウザに残り、開き直すと戻ります）')) return; }
    const e = document.getElementById('dm-drw'); if (e) e.remove(); st.open = null; if (byUser === true) { st.detail = null; st.ba = null; st.gp = null; if (document.querySelector('#dm-pop .dm-side')) closePop(); }
  }

  // ===== 設計書 =====
  function inl(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  // 設計書の ```図 の枠（Word を作る build-spec-docx.cjs の figure と同じ書き方）を、枠と矢印で描く
  //   [題 | 1行目 | w=2 | 白 | 緑] … 横に並べる枠。↓ 説明 ／ ↑ ／ ↕ ／ → ／ ・ … 矢印（／ で区切ると上の枠と同じ幅で並ぶ）
  function fig(B) {
    let h = '<div class="dm-fig">', lastWs = null;
    B.forEach((raw) => {
      const l = raw.trim(); if (!l) return;
      if (l.charAt(0) === '[') {
        const items = (l.match(/\[[^\]]+\]/g) || []).map((m) => {
          const ps = m.slice(1, -1).split('|').map((x) => x.trim()).filter(Boolean);
          const it = { t: ps.shift() || '', ls: [], w: 1, c: '', tg: '' };
          ps.forEach((p) => { if (/^w=\d+(\.\d+)?$/.test(p)) it.w = Number(p.slice(2)); else if (p === '白') it.c = ' wh'; else if (p === '緑') it.c += ' gr'; else if (p === '青') it.c += ' bl'; else if (p === '破') it.c += ' ds'; else if (/^札[:：]/.test(p)) it.tg = p.replace(/^札[:：]\s*/, ''); else it.ls.push(p); });
          return it;
        });
        lastWs = items.map((it) => it.w);
        h += '<div class="dm-fr">' + items.map((it) => '<div class="dm-fb' + it.c + '" style="flex:' + it.w + ' 1 0"><b>' + inl(it.t) + (it.tg ? '<i class="dm-tg">' + inl(it.tg) + '</i>' : '') + '</b>' + it.ls.map((x) => '<div>' + inl(x) + '</div>').join('') + '</div>').join('') + '</div>';
      } else {
        const segs = l.split(/\s*／\s*/), mk = { '↓': '▼', '↑': '▲', '↕': '▲▼', '→': '▶', '・': '' };
        const same = lastWs && segs.length === lastWs.length;
        h += '<div class="dm-fa">' + segs.map((x, i) => {
          const k = mk[x.charAt(0)], m = k === undefined ? '▼' : k, t = k === '' ? '' : x.replace(/^[↓↑↕→]\s*/, '');
          return '<div style="flex:' + (same ? lastWs[i] : 1) + ' 1 0">' + (m ? '<span class="m">' + m + '</span> ' : '') + (t ? '<span class="t">' + inl(t) + '</span>' : '') + '</div>';
        }).join('') + '</div>';
      }
    });
    return h + '</div>';
  }
  // ```層図：層（入口・処理・データ）と左右の帯で、全体の地図を描く
  //   帯左: 見出し ／ 帯右: 見出し … その下の「- 題 | 説明」が帯の中の項目
  //   層: 題 | 副題 | 緑・青・灰 … その下の「- 名前 | 説明 | 破 | 札:要確認」が層の中の枠。「改行」で次の段、「例外: 文」で破線の1行
  //   矢: 文 … 層のあいだの矢印 ／ 凡例: 文
  function layerFig(B) {
    const bands = { l: null, r: null }, parts = []; let cur = null, legend = '';
    B.forEach((raw) => {
      const l = raw.trim(); if (!l) return; let m;
      if ((m = l.match(/^帯([左右])[:：]\s*(.*)/))) { cur = { k: 'band', t: m[2], chips: [] }; bands[m[1] === '左' ? 'l' : 'r'] = cur; }
      else if ((m = l.match(/^層[:：]\s*(.*)/))) { const ps = m[1].split('|').map((x) => x.trim()); cur = { k: 'layer', t: ps[0] || '', sub: ps[1] || '', c: ps[2] || '', rows: [[]], ex: [] }; parts.push(cur); }
      else if ((m = l.match(/^矢[:：]\s*(.*)/))) { parts.push({ k: 'arrow', t: m[1] }); cur = null; }
      else if ((m = l.match(/^凡例[:：]\s*(.*)/))) { legend = m[1]; }
      else if ((m = l.match(/^例外[:：]\s*(.*)/))) { if (cur && cur.k === 'layer') cur.ex.push(m[1]); }
      else if (l === '改行') { if (cur && cur.k === 'layer') cur.rows.push([]); }
      else if (l.charAt(0) === '-' && cur) {
        const ps = l.replace(/^-\s*/, '').split('|').map((x) => x.trim()), it = { t: ps.shift() || '', d: '', ds: false, tg: '' };
        ps.forEach((p, i) => { if (p === '破') it.ds = true; else if (/^札[:：]/.test(p)) it.tg = p.replace(/^札[:：]\s*/, ''); else if (!it.d && i === 0) it.d = p; else it.d += (it.d ? '／' : '') + p; });
        if (cur.k === 'band') cur.chips.push(it); else cur.rows[cur.rows.length - 1].push(it);
      }
    });
    const tg = (s) => (s ? '<i class="dm-tg">' + inl(s) + '</i>' : '');
    const band = (b) => '<div class="dm-lband"><h4>' + inl(b.t) + '</h4>' + b.chips.map((c) => '<div class="dm-lchip"><b>' + inl(c.t) + '</b>' + inl(c.d) + '</div>').join('') + '</div>';
    const CC = { '緑': 'gr', '青': 'bl', '灰': 'gy' };
    const main = parts.map((p) => {
      if (p.k === 'arrow') return '<div class="dm-lar">▼ ' + inl(p.t) + '</div>';
      return '<div class="dm-lyr ' + (CC[p.c] || 'gy') + '"><h3>' + inl(p.t) + (p.sub ? '<small>' + inl(p.sub) + '</small>' : '') + '</h3>'
        + p.rows.filter((r) => r.length).map((r) => '<div class="dm-lr">' + r.map((it) => '<div class="dm-lbx' + (it.ds ? ' ds' : '') + '"><b>' + inl(it.t) + tg(it.tg) + '</b>' + (it.d ? '<span>' + inl(it.d) + '</span>' : '') + '</div>').join('') + '</div>').join('')
        + p.ex.map((x) => '<div class="dm-lbx ds"><span>例外：' + inl(x) + '</span></div>').join('') + '</div>';
    }).join('');
    const cols = (bands.l ? '140px ' : '') + 'minmax(0,1fr)' + (bands.r ? ' 140px' : '');
    return '<div class="dm-ly"><div class="dm-lg" style="grid-template-columns:' + cols + '">' + (bands.l ? band(bands.l) : '') + '<div class="dm-lys">' + main + '</div>' + (bands.r ? band(bands.r) : '') + '</div>' + (legend ? '<div class="dm-llg">' + inl(legend) + '</div>' : '') + '</div>';
  }
  function mdToHtml(src) {
    const L = src.split('\n'); let h = '', i = 0, ul = false; const cu = () => { if (ul) { h += '</ul>'; ul = false; } };
    while (i < L.length) {
      const l = L[i];
      if (l.startsWith('```')) { cu(); const isFig = l.trim() === '```図', isLay = l.trim() === '```層図', isSvg = l.trim() === '```svg', bl = []; let b = ''; i++; while (i < L.length && !L[i].startsWith('```')) { b += L[i] + '\n'; bl.push(L[i]); i++; } i++; h += isFig ? fig(bl) : isLay ? layerFig(bl) : isSvg ? '<div class="dm-svg">' + b + '</div>' : '<pre>' + esc(b) + '</pre>'; continue; }
      if (l.startsWith('|') && i + 1 < L.length && /^\|[\s:|-]+\|?$/.test(L[i + 1])) {
        cu(); const hd = l.split('|').slice(1, -1); h += '<table><tr>' + hd.map((c) => '<th>' + inl(c.trim()) + '</th>').join('') + '</tr>'; i += 2;
        while (i < L.length && L[i].startsWith('|')) { h += '<tr>' + L[i].split('|').slice(1, -1).map((c) => '<td>' + inl(c.trim()) + '</td>').join('') + '</tr>'; i++; }
        h += '</table>'; continue;
      }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)/))) { cu(); h += '<h' + m[1].length + '>' + inl(m[2]) + '</h' + m[1].length + '>'; }
      else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (!ul) { h += '<ul>'; ul = true; } h += '<li>' + inl(m[1]) + '</li>'; }
      else if (l.startsWith('>')) { cu(); h += '<blockquote>' + inl(l.replace(/^>\s?/, '')) + '</blockquote>'; }
      else if (/^---+$/.test(l.trim())) { cu(); h += '<hr>'; }
      else if (l.trim() === '') { cu(); }
      else { cu(); h += '<p>' + inl(l) + '</p>'; }
      i++;
    }
    cu(); return h;
  }
  // ----- 活動ごとの設計書（構造は docs/設計書の雛形.md。データは開発状況の design）-----
  const designOf = () => { const s = st.data && st.data.status; return (s && s.design) || null; };
  const cardIdOf = (n) => { const x = items().find((i) => i.act === String(n)); return x ? x.id : -1; };
  // 7項目（設計書の雛形 0.5）：入口／必要要件／範囲／ルールと例外／データの流れ／完了条件と定着の指標／変えてはいけないもの（画面は「ビフォー／アフター比較」のタブが持つ）
  const SEC = ['入口', '必要要件', '範囲', 'ルールと例外', 'データの流れ', '完了条件と定着の指標', '変えてはいけないもの'];
  function pageBody(p) {
    const hd = (k) => '<h3><span>' + (k + 1) + '</span>' + SEC[k] + '</h3>';
    const none = '<li class="dm-mute">（まだ書いていない）</li>';
    if (!p) return SEC.map((t, k) => '<div class="dm-dsec">' + hd(k) + '<div class="dm-mute">（まだ書いていない）</div></div>').join('');
    const ck = (f) => (f ? ' <span class="dm-ck">要確認</span>' : '');
    const li = (x) => { const o = typeof x === 'string' ? { t: x } : x; return '<li>' + esc(o.t) + ck(o.check) + (o.why ? '<div class="dm-wy"><b>なぜ</b>' + esc(o.why) + '</div>' : '') + (o.ok ? '<div class="dm-wy"><b>変えてよい条件</b>' + esc(o.ok) + '</div>' : '') + '</li>'; };
    const ul = (a) => '<ul>' + ((a || []).length ? a.map(li).join('') : none) + '</ul>';
    const e = p.entry || [], r = p.req || {}, dt = p.data || {}, sp = p.scope || {}, dn = p.done || {};
    let h = '<div class="dm-dsec">' + hd(0) + (e.length ? '<table class="dm-tb"><tr><th>入口</th><th>どこに出るか</th><th>使える人</th></tr>' + e.map((x) => '<tr><td>' + esc(x.in) + '</td><td>' + esc(x.where) + '</td><td>' + esc(x.who) + ck(x.check) + '</td></tr>').join('') + '</table>' : '<div class="dm-mute">なし</div>') + '</div>';
    h += '<div class="dm-dsec">' + hd(1) + '<div class="dm-pb">誰の何の問題を解決するか</div><ul>' + ((r.problem || []).map((x) => '<li><b>' + esc(x.who) + '</b>：' + esc(x.text) + ck(x.check) + '</li>').join('') || none) + '</ul><div class="dm-pb">できること</div>' + ul(r.can) + '</div>';
    h += '<div class="dm-dsec">' + hd(2) + '<div class="dm-pb">やる</div>' + ul(sp.do) + '<div class="dm-pb">やらない</div>' + ul(sp.dont) + '</div>';
    h += '<div class="dm-dsec">' + hd(3) + ((p.rules || []).length ? '<table class="dm-tb dm-tr"><tr><th>ルール</th><th>中身</th><th>出典</th></tr>' + p.rules.map((x) => '<tr><td>' + esc(x.k) + '</td><td>' + esc(x.v) + ck(x.check) + '</td><td>' + esc(x.src || '') + '</td></tr>').join('') + '</table>' : '<div class="dm-mute">（まだ書いていない）</div>') + '</div>';
    h += '<div class="dm-dsec">' + hd(4) + '<div class="dm-pb">マスタとの連動：' + esc(dt.master || '未記入') + '</div>'
      + ((dt.flow || []).length ? '<div class="dm-dfl">' + dt.flow.map((x, k, a) => '<span class="dm-dnd' + (k === a.length - 1 ? ' m' : '') + '">' + esc(x) + '</span>').join('<span class="dm-mute">→</span>') + '</div>' : '')
      + ((dt.rows || []).length ? '<table class="dm-tb"><tr><th>データ</th><th>kintone</th><th>読む／書く</th><th>何のため</th></tr>' + dt.rows.map((x) => '<tr><td>' + esc(x.d) + '</td><td>' + esc(x.app) + ck(x.check) + '</td><td>' + esc(x.rw) + '</td><td>' + esc(x.why) + '</td></tr>').join('') + '</table>' : '')
      + (dt.truth ? '<div class="dm-pb">データの正</div><p>' + esc(dt.truth) + '</p>' : '')
      + ((dt.notes || []).map((x) => '<p class="dm-mute">' + esc(x) + '</p>').join('')) + '</div>';
    h += '<div class="dm-dsec">' + hd(5) + '<div class="dm-pb">完了条件</div>' + ul(dn.cond) + '<div class="dm-pb">定着の指標</div>' + ul(dn.metric) + '<div class="dm-pb">確認日</div>' + ul(dn.when) + '<div class="dm-pb">声の受け手と期限</div>' + ul(dn.voice) + '</div>';
    h += '<div class="dm-dsec">' + hd(6) + ul(p.keep) + '</div>';
    return h;
  }
  function designParts(active) {
    const D = designOf();
    if (!D || !(D.tree || []).length) return { nav: '<div class="em">活動ごとの設計書がまだ置かれていません</div>', pg: '<div class="dm-empty">活動ごとの設計書がまだ置かれていません（scripts/devstatus-put.mjs）</div>' };
    const pages = D.pages || {};
    const flat = D.tree.flatMap((s) => (s.tabs || []).flatMap((t) => (t.acts || []).map((a) => ({ s: s.sys, t: t.tab, a }))));
    let cur = flat.find((x) => x.a.n === st.dp);
    if (!cur) { cur = flat.find((x) => pages[x.a.n]) || flat[0]; st.dp = cur.a.n; }
    let nav = '';
    D.tree.forEach((s) => {
      const has = (s.tabs || []).some((t) => (t.acts || []).length);
      nav += '<div class="sy' + (has ? '' : ' emp') + '">' + esc(s.sys) + '</div>';
      if (!has) { nav += '<div class="em">これから活動を決めて並べる</div>'; return; }
      s.tabs.forEach((t) => {
        (t.acts || []).forEach((a) => { nav += '<button class="dm-da' + (active && st.dp === a.n ? ' on' : '') + '" onclick="DevManage.dp(' + a.n + ')"><span><i class="dm-dd' + (pages[a.n] ? ' w' : '') + '"></i>' + esc(a.name) + '</span><small>' + (t.tab ? esc(t.tab) + ' ・ ' : '') + '#' + a.n + '</small></button>'; });
      });
    });
    const p = pages[cur.a.n], cid = cardIdOf(cur.a.n);
    const pg = '<div class="dm-dpg"><div class="dm-crm">' + esc(cur.s) + (cur.t ? ' ／ ' + esc(cur.t) : '') + ' ／ ' + esc(cur.a.name) + '</div><h2>' + esc(cur.a.name) + '</h2><div class="dm-chips"><span class="dm-chip">945の活動 #' + cur.a.n + '</span><span class="dm-chip">' + esc(p ? (p.state || '記入済み') : '未記入') + '</span>' + (cid >= 0 ? '<button class="dm-chip" onclick="DevManage.open(' + cid + ')">開発管理のカードを見る →</button>' : '') + '</div>' + pageBody(p) + '</div>';
    return { n: flat.length, nav: nav + '<p class="dm-mute" style="font-size:.76em;margin:6px 8px">● 中身あり　○ 枠だけ</p>', pg };
  }
  function docsView() {
    const secs = [['files', '全社の設計書'], ['pages', '活動ごとの設計書'], ['net', 'ネットワーク']];
    const sel = st.sel === 'page' ? 'pages' : st.sel === 'net' ? 'net' : 'files';
    const part = { files: filesParts(false, sel === 'files'), pages: designParts(sel === 'pages'), net: filesParts(true, sel === 'net') };
    const ut = '<div class="dm-ut">' + secs.map(([k, ttl]) => '<button class="dm-utb' + (sel === k ? ' on' : '') + '" onclick="DevManage.cat(\'' + k + '\')">' + ttl + '<small>' + (part[k].n == null ? '' : part[k].n) + '</small></button>').join('') + '<button class="dm-utb" onclick="DevManage.compare()">◧ 画面の設計図（ビフォー／アフター）</button></div>';
    return ut + '<div class="dm-dsg"><div class="dm-dnav">' + part[sel].nav + '</div>' + part[sel].pg + '</div>';
  }
  // 左に設計書の一覧（まとまりごと）、右に選んだ設計書の本文。「活動ごとの設計書」と同じ作り
  const dlo = {};
  function loadDoc(i) {
    if (st.docs[i] != null || dlo[i]) return;
    dlo[i] = 1;
    api('getDevDoc', { i }, '', { quiet: true }).then((r) => { st.docs[i] = r.md; draw(); }).catch((e) => { st.docs[i] = '読み込めませんでした：' + ((e && e.message) || ''); draw(); });
  }
  function filesParts(net, active) {
    const all = (st.data && st.data.docs) || [], docs = all.filter((d) => (d.g === 'ネットワーク') === !!net), nm = (d) => esc(d.f.replace(/_/g, ' '));
    if (!docs.length) return { n: 0, nav: '<div class="em">まだ置かれていません</div>', pg: '<div class="dm-empty">設計書がまだ置かれていません（scripts/devmanage-put.mjs）</div>' };
    let cur = null, body = null;
    if (active) {
      if (st.doc < 0 || !all[st.doc] || (all[st.doc].g === 'ネットワーク') !== !!net) st.doc = docs[0].i;
      cur = all[st.doc]; body = st.docs[st.doc];
      if (body == null) loadDoc(st.doc);
    }
    let nav = '', g = '';
    docs.forEach((d) => { if (d.g !== g) { g = d.g; if (!net) nav += '<div class="sy">' + esc(g) + '</div>'; } nav += '<button class="dm-da' + (active && st.doc === d.i ? ' on' : '') + '" onclick="DevManage.doc(' + d.i + ')"><span>' + nm(d) + '</span><small>版 ' + esc(d.v) + '</small></button>'; });
    const pg = !active ? '' : '<div class="dm-dpg"><div class="dm-crm">' + (net ? 'ネットワーク' : '全社の設計書') + ' ／ ' + esc(cur.g) + ' ／ ' + nm(cur) + '</div><h2>' + nm(cur) + '</h2><div class="dm-chips"><span class="dm-chip">版 ' + esc(cur.v) + '</span></div><p class="dm-mute">' + esc(cur.d) + '</p><div class="dm-doc" style="border:0;padding:0;background:none">' + (body == null ? '<p>読み込んでいます…</p>' : mdToHtml(body)) + '</div></div>';
    return { n: docs.length, nav, pg };
  }
  function openDoc(i) { const d = ((st.data && st.data.docs) || [])[i]; st.doc = i; st.sel = d && d.g === 'ネットワーク' ? 'net' : 'doc'; draw(); loadDoc(i); }

  // ===== ビフォー／アフター比較（ポップアップ） =====
  const CMENU = [['ホーム', 'home', 'home', ''], ['カレンダー', 'calendar', 'calendar', ''], ['在席・当番', 'team', 'team', ''], ['チャット', null, 'chat', '追加'], ['申請', 'apply', 'apply', ''], ['マイページ', 'mypage', 'mypage', ''], ['設備予約', 'rooms', 'rooms', ''], ['問い合わせ', 'inquiry', 'inquiry', ''], ['タスク', 'tasks', 'tasks', ''], ['eラーニング → 学ぶ・読む', 'elearning', 'learn', '名称変更'], ['設定', 'settings', 'settings', ''], ['管理', 'admin', 'admin', ''], ['経営（役員報告｜経営管理）', 'keiei', 'keiei', ''], ['HALO Lite（個人スマホ）', 'lite', 'lite', '']];
  const AREAMENU = { '在席': 2, '管理': 11, 'チャット': 3, '経営': 12, '設備予約': 6, '申請': 4, '全体': 0, '弁当': 5, '問い合わせ': 7, '勤怠': 0, '通知': 10, 'マイページ': 5, 'タスク': 8, 'HALO Lite': 13 };
  const ROLE_LABEL = { user: '一般の社員', lead: '役職者', admin: '管理者', exec: '役員' };
  const NAV_B = ['home', 'calendar', 'team', 'apply', 'mypage', 'rooms', 'inquiry', 'tasks', 'elearning', 'settings', 'admin', 'keiei', 'lite'];
  const NAV_A = ['home', 'calendar', 'team', 'chat', 'apply', 'mypage', 'rooms', 'inquiry', 'tasks', 'learn', 'settings', 'admin', 'keiei', 'lite'];
  const navVis = (after, role) => (after ? NAV_A : NAV_B).filter((k) => (k !== 'elearning' || role !== 'user') && ((k !== 'admin' && k !== 'tasks') || role === 'admin' || role === 'exec') && (k !== 'keiei' || role === 'exec'));
  const MNOTE = { elearning: 'eラーニング', learn: '学ぶ・読む（規程・アンケートも）', inquiry: '準備中' };
  const WHO_E = { 12: ['admin', 'exec'], 14: ['exec'] };
  const cmp = { dev: 'pc', role: 'exec', sync: true, busy: false, loaded: 0, mode: 'screen', roles: ['user', 'exec'], start: null, from: null };
  const cw = (id) => { const f = document.getElementById(id); return f && f.contentWindow; };
  const press = (w, sel) => { const b = w.document.querySelector(sel); if (b) b.click(); };
  function note(m) { const e = document.getElementById('dm-msg'); if (e) { e.textContent = m; clearTimeout(note.t); if (m) note.t = setTimeout(() => { e.textContent = ''; }, 4000); } }

  function openCompare(id, beside) {
    const i = id == null ? null : items()[id];
    closePop(); // 先に閉じる（閉じると飛び先 cmp.start が空になるため、設定はあと）
    cmp.start = i ? (AREAMENU[i.area] == null ? 0 : AREAMENU[i.area]) : 0; cmp.from = i ? i.title : '';
    const el = document.createElement('div'); el.id = 'dm-pop';
    // beside：カードを右に出したまま、左の広い場所に開く
    el.innerHTML = (beside ? '<div class="dm dm-pop dm-side">' : '<div class="dm-ov" onclick="DevManage.closePop()"></div><div class="dm dm-pop">') + '<div class="dm-ph"><b>◧ ビフォー／アフター' + (cmp.from ? '：' + esc(cmp.from) : '') + '</b><button class="dm-chip" onclick="DevManage.closePop()">閉じる ×</button></div><div id="dm-mode"></div><div id="dm-body"></div></div>';
    document.body.appendChild(el); fitBeside(); modeBar(); renderCmp();
  }
  function fitBeside() { const d = document.querySelector('#dm-drw .dm-dr'); document.querySelectorAll('#dm-pop .dm-side, #dm-gp, #dm-ba').forEach((p) => { p.style.right = d && window.innerWidth > 900 ? (window.innerWidth - d.getBoundingClientRect().left) + 'px' : ''; }); }
  window.addEventListener('resize', fitBeside);
  function closePop() { const e = document.getElementById('dm-pop'); if (e) e.remove(); cmp.start = null; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (document.getElementById('dm-pop')) closePop(); else closeItem(true); } });
  function modeBar() { const e = document.getElementById('dm-mode'); if (e) e.innerHTML = '<div class="dm-chips"><button class="dm-chip ' + (cmp.mode === 'screen' ? 'on' : '') + '" onclick="DevManage.mode(\'screen\')">画面を並べる</button><button class="dm-chip ' + (cmp.mode === 'table' ? 'on' : '') + '" onclick="DevManage.mode(\'table\')">比較表（スペック比較）</button></div>'; }
  function renderCmp() {
    const b = document.getElementById('dm-body'); if (!b) return;
    if (cmp.mode === 'table') { b.innerHTML = table(); return; }
    b.innerHTML = '<div id="dm-bar" class="dm-chips"></div><div class="dm-cmp"><div class="dm-mn" id="dm-menu"><div class="dm-lb">メニュー</div>' + CMENU.map((m, i) => '<button class="dm-mi" onclick="DevManage.go(' + i + ')">' + esc(m[0]) + (m[3] ? '<i>' + m[3] + '</i>' : '') + '</button>').join('') + '</div>'
      + '<div class="dm-cp"><div class="dm-cl" id="dm-clb" style="--c:#6b7280">ビフォー：現状（本番の今）</div><iframe id="dm-fb"></iframe><div class="dm-ovn" id="dm-ovb"></div></div><div class="dm-cp"><div class="dm-cl" id="dm-cla" style="--c:#2f6fed">アフター：新しい形（チャット入り）</div><iframe id="dm-fa"></iframe></div></div><div class="dm-lb" id="dm-msg" style="min-height:18px;margin-top:6px"></div>';
    bar();
    const go = (html) => {
      cmp.loaded = 0;
      [['dm-fb', 0], ['dm-fa', 1]].forEach(([id, chat]) => {
        const f = document.getElementById(id); if (!f) return;
        f.onload = () => {
          const w = f.contentWindow, d = w.document;
          const s1 = d.createElement('style'); s1.textContent = '.ctl,.note,.xbar{display:none!important}'; d.head.appendChild(s1);
          press(w, '#segMode button[data-v="' + chat + '"]'); press(w, '#segDev button[data-v="' + cmp.dev + '"]'); press(w, '#segRole button[data-v="' + cmp.role + '"]');
          if (++cmp.loaded === 2) { wire(cw('dm-fb'), cw('dm-fa'), 'ビフォー'); wire(cw('dm-fa'), cw('dm-fb'), 'アフター'); hl(); if (cmp.start != null) { go2(cmp.start); cmp.start = null; } }
        };
        f.srcdoc = html;
      });
    };
    if (st.ui) { go(st.ui); return; }
    b.querySelector('.dm-cmp').insertAdjacentHTML('beforebegin', '<div class="dm-empty" id="dm-wait">設計図を読み込んでいます…</div>');
    api('getUiImage', {}, '', { quiet: true }).then((r) => { st.ui = r.html; const w = document.getElementById('dm-wait'); if (w) w.remove(); if (document.getElementById('dm-fb')) go(st.ui); })
      .catch((e) => { const w = document.getElementById('dm-wait'); if (w) w.textContent = '読み込めませんでした：' + ((e && e.message) || ''); });
  }
  function bar() {
    const e = document.getElementById('dm-bar'); if (!e) return;
    const seg = (k, list) => list.map((a) => '<button class="dm-chip ' + (cmp[k] === a[0] ? 'on' : '') + '" onclick="DevManage.set(\'' + k + '\',\'' + a[0] + '\')">' + a[1] + '</button>').join('');
    e.innerHTML = '<span class="dm-lb">端末</span>' + seg('dev', [['pc', 'PC'], ['ph', 'スマホ']]) + '<span class="dm-lb" style="margin-left:10px">見る人</span>' + seg('role', [['user', '一般の社員'], ['lead', '役職者'], ['admin', '管理者'], ['exec', '役員']])
      + '<button class="dm-chip ' + (cmp.sync ? 'on' : '') + '" style="margin-left:10px" onclick="DevManage.sync()">両方そろえて動かす：' + (cmp.sync ? 'オン' : 'オフ') + '</button><button class="dm-chip" onclick="DevManage.reset()">操作をリセット</button>';
  }
  function hl() {
    const b = cw('dm-fb'), a = cw('dm-fa'); if (!b || !a) return;
    const cur = (w) => { try { const x = w.document.querySelector('#side button.on'); return x ? x.dataset.v : null; } catch (e) { return null; } };
    const kb = cur(b), ka = cur(a);
    // HALO Lite だけは、ビフォー＝12/01 の変更前・アフター＝今の本番を並べている（設計図の決まりの例外。2026-12-01）
    const lite = ka === 'lite', lb = document.getElementById('dm-clb'), la = document.getElementById('dm-cla');
    if (lb) lb.textContent = lite ? 'ビフォー：12/01 の変更前（HALO Lite）' : 'ビフォー：現状（本番の今）';
    if (la) la.textContent = lite ? 'アフター：今の本番（HALO Lite・12/01 から）' : 'アフター：新しい形（チャット入り）';
    const ov = document.getElementById('dm-ovb');
    if (ov) { const m = CMENU.find((x) => x[2] === ka && !x[1]); ov.classList.toggle('on', !!m); ov.innerHTML = m ? '<div>ビフォーには<b>「' + esc(m[0]) + '」</b>がありません<br><span style="font-size:.85em">（アフターで追加）</span></div>' : ''; }
    document.querySelectorAll('#dm-menu .dm-mi').forEach((el, i) => { const m = CMENU[i]; el.classList.toggle('on', m[2] === ka || (!m[2] && m[1] === kb)); });
  }
  function go2(i) {
    const m = CMENU[i], miss = []; cmp.busy = true;
    try {
      [[cw('dm-fb'), m[1], 'ビフォー'], [cw('dm-fa'), m[2], 'アフター']].forEach(([w, k, nm]) => {
        if (!w || !k) return; const el = w.document.querySelector('#side [data-a="go"][data-v="' + k + '"]');
        if (!el || el.disabled) { miss.push(nm + 'では、いまの「見る人」には出ません'); return; } el.click();
      });
    } finally { setTimeout(() => { cmp.busy = false; hl(); }, 30); }
    note(miss.join(' ／ '));
  }
  function setOpt(k, v) { cmp[k] = v; ['dm-fb', 'dm-fa'].forEach((id) => { const w = cw(id); if (!w) return; if (k === 'dev') press(w, '#segDev button[data-v="' + v + '"]'); if (k === 'role') press(w, '#segRole button[data-v="' + v + '"]'); }); bar(); setTimeout(hl, 80); }
  function resetBoth() { ['dm-fb', 'dm-fa'].forEach((id) => { const w = cw(id); if (w) press(w, '#btnReset'); }); note('両方の操作をリセットしました'); setTimeout(hl, 80); }
  // 片方の操作を、もう片方でも行う
  function cand(hf, s) { const all = s.a != null ? hf.querySelectorAll('[data-a]') : hf.querySelectorAll(s.tag); return [...all].filter((x) => (s.a != null ? (x.getAttribute('data-a') === s.a && x.getAttribute('data-v') === s.v) : (((x.textContent || '').trim().slice(0, 40)) === s.txt))); }
  function sigOf(w, el) { const hf = w.document.getElementById('hf'); const s = { a: el.getAttribute('data-a'), v: el.getAttribute('data-v'), tag: el.tagName, txt: (el.textContent || '').trim().slice(0, 40) }; s.ord = Math.max(0, cand(hf, s).indexOf(el)); return s; }
  function replay(b, sig, from) {
    const hf = b.document.getElementById('hf'); if (!hf) return;
    if (sig.a === 'go') { const mp = from === 'ビフォー' ? { elearning: 'learn' } : { learn: 'elearning' }; if (mp[sig.v]) sig = Object.assign({}, sig, { v: mp[sig.v] }); }
    const l = cand(hf, sig), t = l[Math.min(sig.ord, l.length - 1)];
    if (!t) { note(from + 'で行った操作（' + (sig.txt || sig.a || '') + '）に当たるものは、もう片方にはありません'); return; }
    cmp.busy = true; try { t.click(); } finally { setTimeout(() => { cmp.busy = false; }, 0); }
  }
  function wire(a, b, name) {
    const d = a.document;
    d.addEventListener('click', (e) => {
      if (cmp.busy || !cmp.sync) return;
      const hf = d.getElementById('hf'); if (!hf) return;
      let el = e.target.closest('[data-a]'); if (!el) el = e.target.closest('button,a,tr,[onclick],summary,li,.row,.card');
      if (!el || !hf.contains(el) || el.closest('.ctl')) return;
      const sig = sigOf(a, el); setTimeout(() => { replay(b, sig, name); setTimeout(hl, 60); }, 0);
    }, true);
    ['input', 'change'].forEach((ev) => d.addEventListener(ev, (e) => {
      if (cmp.busy || !cmp.sync) return; const t = e.target;
      if (!t || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.type === 'checkbox' || t.type === 'radio' || t.closest('.ctl')) return;
      let o = t.id ? b.document.getElementById(t.id) : null; if (!o && t.name) o = b.document.querySelector('[name="' + t.name + '"]');
      if (!o || o.value === t.value) return;
      cmp.busy = true; try { o.value = t.value; o.dispatchEvent(new b.Event(ev, { bubbles: true })); } finally { setTimeout(() => { cmp.busy = false; }, 0); }
    }, false));
  }
  // ===== 比較表（見る人を軸に） =====
  function table() {
    const rs = cmp.roles, EX = (st.data && st.data.expl) || [];
    let h = '<div class="dm-chips"><span class="dm-lb">比べる軸：見る人（選んだ人が横に並びます）</span>' + ['user', 'lead', 'admin', 'exec'].map((r) => '<button class="dm-chip ' + (rs.includes(r) ? 'on' : '') + '" onclick="DevManage.role(\'' + r + '\')">' + ROLE_LABEL[r] + '</button>').join('') + '</div>';
    h += '<div class="dm-sph">① メニューの見え方</div><div class="dm-spn">○＝出る　—＝出ない　黄色＝ビフォーとアフターで違う</div>';
    h += '<table class="dm-spec"><thead><tr><th class="l" rowspan="2">メニュー</th>' + rs.map((r) => '<th colspan="2" class="gb">' + ROLE_LABEL[r] + '</th>').join('') + '</tr><tr>' + rs.map(() => '<th class="gb">ビフォー</th><th>アフター</th>').join('') + '</tr></thead><tbody>';
    CMENU.forEach((m) => {
      h += '<tr><td><b>' + esc(m[0].replace(' → ', ' ／ ')) + '</b></td>' + rs.map((r) => {
        const b = m[1] && navVis(false, r).includes(m[1]), a = m[2] && navVis(true, r).includes(m[2]), df = (!!b !== !!a);
        const cell = (on, k) => (on ? '<span class="y">○</span>' + (MNOTE[k] ? '<span class="nt">' + esc(MNOTE[k]) + '</span>' : '') : '<span class="n">—</span>');
        return '<td class="c gb' + (df ? ' df' : '') + '">' + cell(b, m[1]) + '</td><td class="c' + (df ? ' df' : '') + '">' + cell(a, m[2]) + '</td>';
      }).join('') + '</tr>';
    });
    h += '</tbody></table><div class="dm-sph">② 機能の違い（ビフォー＝現状／アフター＝将来）</div><div class="dm-spn">薄い行は、選んだ「見る人」には出ない変更です。行を押すと全文が開きます。</div>';
    h += '<table class="dm-spec"><thead><tr><th class="l">変更</th><th class="l">ビフォー（現状）</th><th class="l">アフター（将来）</th><th>見る人</th><th>状態</th></tr></thead><tbody>';
    const plain = (s) => String(s || '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '');
    const cl = (s) => { const p = plain(s); return p.length > 70 ? '<details><summary>' + esc(p.slice(0, 70)) + '…</summary><div>' + esc(p) + '</div></details>' : esc(p); };
    EX.forEach((x) => { const who = WHO_E[x.id], vis = !who || who.some((r) => rs.includes(r)); h += '<tr' + (vis ? '' : ' class="dim"') + '><td><b>' + esc(x.t) + '</b></td><td>' + cl(x.cur) + '</td><td>' + cl(x.fut) + '</td><td class="c">' + (who ? who.map((r) => ROLE_LABEL[r]).join('・') : '全員') + '</td><td class="c">' + esc(plain(x.state).slice(0, 18)) + '</td></tr>'; });
    return h + '</tbody></table>' + (EX.length ? '' : '<div class="dm-empty">変更の説明がまだ置かれていません（scripts/devmanage-put.mjs）</div>');
  }

  window.DevManage = {
    render, detail: toggleDetail, ba: baToggle, baTab, gp: gpToggle, draftClear, findSync, findAdd, findDel, markSync, reqSync, reqAdd, reqDel, passSync, relSync, relAdd, relDel,
    view: (v) => { st.view = v; st.doc = -1; draw(); },
    who: (w) => { st.who = w; draw(); },
    system: (a) => { st.sys = a; draw(); }, botsuToggle: () => { st.showBotsu = !st.showBotsu; draw(); },
    doneAll: () => { st.doneAll = !st.doneAll; draw(); },
    open: openItem, closeItem, stage: stageInfo,
    sub: (v) => { st.sub = v; draw(); }, sort: (k) => { st.sort = k; draw(); },
    save: () => run(null), check: (k, on) => run({ op: 'check', key: k, on }), req: (to) => run({ op: 'request', to }),
    revive: () => run({ op: 'revive' }), reason, reason2, todoOpen, todoShow, todoBotsu, todoBotsuGo, todoBotsuOther, tstart, todoMore, todoPost, todoClose, todoText,
    doneToggle: () => { st.showDone = !st.showDone; draw(); },
    ask, dstart, dend, over, leave, drop, send, decide, decide2, cancel, cancel2, closeModal,
    doc: openDoc,
    dview: (v) => { st.dview = v; st.doc = -1; draw(); },
    dcat: (c) => { st.dcat = c; st.doc = -1; draw(); },
    dp: (n) => { st.dp = n; st.sel = 'page'; draw(); scrollTo(0, 0); },
    cat: (k) => { st.sel = k === 'pages' ? 'page' : k === 'net' ? 'net' : 'doc'; if (k !== 'pages') st.doc = -1; draw(); scrollTo(0, 0); },
    tog: (k) => { const was = st.op[k]; st.op = { files: false, pages: false, net: false }; st.op[k] = !was; draw(); },
    compare: openCompare, baCompare, closePop,
    mode: (m) => { cmp.mode = m; modeBar(); renderCmp(); },
    go: go2, set: setOpt, reset: resetBoth, sync: () => { cmp.sync = !cmp.sync; bar(); },
    role: (r) => { const i = cmp.roles.indexOf(r); if (i >= 0) { if (cmp.roles.length > 1) cmp.roles.splice(i, 1); } else cmp.roles.push(r); cmp.roles.sort((a, b) => ['user', 'lead', 'admin', 'exec'].indexOf(a) - ['user', 'lead', 'admin', 'exec'].indexOf(b)); renderCmp(); },
  };
})();

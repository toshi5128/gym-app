/* ATLAS AI PERSONAL COACH — 画面（2026-12-19〜）
   index.html の後に読む。今のATLASの変数（logs / exercises / routines / settings / dayInfo）と関数（saveAll / uid / toast …）をそのまま使う。
   ・記録は今のATLASと同じ logs に入れる（新しい保存場所を作らない＝既存の履歴・自己ベスト・グラフ・クラウド同期がそのまま効く）。
   ・コーチの設定・トレーニングの区切り・ChatGPTで決めたメニューは settings.coach に入れる（クラウドとPCへの受け渡しに自動で乗る）。
   ・AIは呼ばない。重さ・回数・メニュー・タイマー・同期はすべてこのファイルと coach-core.js の計算だけ。
*/
(function () {
  'use strict';
  const C = window.COACH;
  if (!C || typeof settings === 'undefined') return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtW = w => (w == null || w === '') ? '—' : (Math.round(+w * 100) / 100).toString();
  const nowIso = () => new Date().toISOString();
  const LT = C.LOAD_TYPES;
  const VIB_END = [400, 150, 400, 150, 700];
  let cameraStream = null, cameraFrame = 0;

  /* ---------- コーチの置き場所（settings.coach） ---------- */
  function coach() {
    const c = settings.coach || (settings.coach = {});
    c.v = 1; c.cfg = c.cfg || {}; c.plans = c.plans || []; c.policies = c.policies || []; c.sessions = c.sessions || [];
    c.callRows = c.callRows || []; c.callResolved = c.callResolved || {}; c.imported = c.imported || {};
    c.focus = C.focusOf(c);
    c.ng = c.ng || C.NG_DEFAULT.slice();   // 案に出さない種目
    c.profile = Object.assign({ height: 177, birth: '1993-01-28' }, c.profile || {});
    c.checkin = c.checkin || {};
    c.rt = (typeof routines !== 'undefined' ? routines : []).map(r => ({ id: r.id, name: r.name }));   // PCで部位名を引くため
    return c;
  }
  function persist() { coach(); saveAll(); queueBrain('save'); }

  /* ---------- 今日のメニュー ---------- */
  function menuFor(date, ck) {
    const c = coach();
    return C.buildMenu({ logs, exercises, routines, coach: c, date, checkin: ck || (c.checkin.date === date ? c.checkin : {}) });
  }
  const JUDGE = { up: ['増量', 'up'], hold: ['維持', 'hold'], review: ['見直し', 'rev'], pain: ['痛み注意', 'rev'], new: ['新規', 'new'], rep: ['回数を伸ばす', 'hold'], plan: ['本人が決定', 'plan'] };

  /* ================= HOME（今日タブの一番上） ================= */
  function peakArt() {
    return `<svg class="ar-peak" viewBox="0 0 240 105" aria-hidden="true">
          <defs><linearGradient id="ar-light" x2="0" y2="1"><stop stop-color="#f3d48d"/><stop offset="1" stop-color="#b9853b"/></linearGradient></defs>
          <circle cx="177" cy="51" r="34" fill="url(#ar-light)"/>
          <path d="M0 95L44 73 65 78 102 45 118 55 145 22 159 36 167 38 193 64 219 43 240 53V105H0" fill="#356652"/>
          <path d="M56 91L102 45 98 61 88 66 81 82M86 90L145 22 135 45 124 53 119 68M112 86L158 37 147 57 141 59" fill="#7ba58a"/>
          <path d="M52 102L107 75 130 62 145 22 159 36 167 38 193 64 209 56 240 78V105H52" fill="#194537"/>
          <path d="M145 22L159 36 167 38 193 64 163 46 151 43 145 34 136 45Z" fill="#d2d5ae"/>
          <path d="M0 104L90 82 126 91 168 68 183 73 222 48 240 55V105Z" fill="#102e26"/>
          <path d="M0 104L90 82 126 91 168 68 183 73 222 48 240 55" fill="none" stroke="#699077"/>
        </svg>`;
  }
  let moreOpen=false, manualOpen=false;
  function recap(entry) {
    const ex=exercises.find(x=>x.id===entry.exId);
    if (!ex || !C.workSets(entry).length) return '';
    const cfg=C.cfgFor(ex,coach(),logs);
    if (entry.lt) cfg.lt=entry.lt;
    const last=C.lastEntry(logs,entry.exId,entry.date,cfg,entry.form||'');
    const j=C.judge(entry,cfg);
    const prev=last.same;
    const comparison=prev ? '前回 '+prev.date.slice(5).replace('-','/')+'　'+C.workSets(prev).map(x=>(x.bw?'自重':fmtW(x.w)+'kg')+'×'+x.r).join('・')
      : last.other?'前回とは条件が違うため比較なし':'今回が比較の基準です';
    const target=j.bw?'自重':(cfg.lt==='one'?'片手 ':'')+fmtW(j.w)+'kg';
    const goal=j.goal && j.goal.length ? j.goal.join('・') : j.r;
    const plan=j.kind==='pain' || j.kind==='review' ? '' : '次回の目安　'+target+' × '+goal+'回';
    return `<div class="ar-tip"><div>${esc(comparison)}</div><b>${esc((JUDGE[j.kind]||[''])[0])}</b>　${esc(j.reason.replace(/^前回/,'今回'))}${plan?'<strong>'+esc(plan)+'</strong>':''}</div>`;
  }
  function dailyReport(today) {
    const entries=logs.filter(l=>l.date===today);
    if (!entries.length) return '';
    const work=entries.flatMap(l=>l.sets), warm=entries.flatMap(l=>l.warm||[]);
    const volume=work.reduce((n,x)=>n+setKg(x,today)*x.r,0);
    const labels=[...new Set(entries.map(l=>exMuscle(l.exId)).filter(Boolean))];
    const names=[...new Set(entries.map(l=>l.exId))];
    const title=labels.length===1 ? labels[0]+'の記録' : '今日の記録';
    return `<section class="ar">
      <div class="ar-top">
        ${peakArt()}
        <div class="ar-kicker">今日のトレーニング</div><h2>${esc(title)}</h2>
        <div class="ar-state">✓ ${entries.every(l=>l.callImport)?'通話から自動記録':'記録済み'}</div>
      </div>
      <div class="ar-metrics">
        <div>種目<b>${names.length}</b></div>
        <div>全セット<b>${work.length+warm.length}</b></div>
        <div>本番の負荷量<b>${volume.toLocaleString('ja-JP')}<small> kg</small></b></div>
      </div>
      <div class="ar-break">本番 ${work.length} セット　／　アップ ${warm.length} セット</div>
      <div class="ar-guide">種目を開くと前回の記録と次の目標が見られます</div>
      <div class="ar-details">${names.map(id=>{
        const items=entries.filter(l=>l.exId===id);
        return `<details><summary>${esc(exName(id))}<span>${items.reduce((n,l)=>n+l.sets.length+(l.warm||[]).length,0)} セット</span></summary>
          ${items.map(l=>setListHtml(l.sets,l.warm,l.rir)+recap(l)).join('')}</details>`;
      }).join('')}</div>
      ${window.AtlasInsights?.review(today)||''}
      <div class="ar-links"><button data-cc="record">履歴で訂正</button><button data-cc="analysis">分析を見る ↗</button></div>
    </section>`;
  }

  function homeCard() {
    const c = coach(), today = todayStr(), a = c.active;
    const ck = c.checkin.date === today ? c.checkin : {};
    const m = a ? a.menu : menuFor(today, ck);
    const emphasis=[...new Set(m.items.flatMap(it=>it.focus||[]))];
    const done = a ? m.items.filter(it => (a.state[it.key || it.order] || {}).done).length : 0;
    const chip = (grp, val, label, on) => `<button class="cc-chip${on ? ' on' : ''}" data-ck="${grp}" data-v="${val}">${label}</button>`;
    const conds = [[1, '絶好調'], [2, '普通'], [3, '疲れている'], [4, 'かなり疲れている']];
    const times = [[30, '30分'], [45, '45分'], [60, '60分'], [90, '90分'], [0, '制限なし']];
    const sore = ck.sore || [];
    const brain = brainLine(), report=dailyReport(today);
    const imp = importCard();
    return `<section class="cc-home" id="ccHome">
      ${a ? '' : report}
      <button class="cc-sync" data-cc="syncinfo">${brain}</button>
      ${callCard()}
      ${imp}
      ${report && !a ? `<details class="ar-more"${moreOpen?' open':''}><summary>トレーニングを追加<span>＋</span></summary>` : ''}
      <section class="ar-plan${!report && !a?' ar-first':''}">
      ${!report && !a ? peakArt() : ''}
      <div class="cc-eyebrow">${a?'トレーニング中':report?'追加メニュー':'今日のメニュー'}　/　${m.items.length} 種目　${m.checkin?.time===0?"制限なし":(m.checkin?.time??60)+"分枠"}${m.minutes?"・約"+m.minutes+"分":""}</div>
      <div class="cc-head"><div><div class="cc-part">${esc(m.part)}<span>の日</span></div><div class="cc-why">${esc(m.why || '')}${m.planId ? (m.planMode === 'targets' ? '・本人が決めた次回目標あり' : '・ChatGPTで決めたメニュー') : ''}</div></div>
        ${a ? `<div class="cc-prog">${done}/${m.items.length}<span>種目</span></div>` : ''}</div>
      ${emphasis.length?`<div class="focus97"><b>重点</b>${emphasis.map(f=>`<span>${esc(f)}</span>`).join('')}</div>`:''}
      ${a ? '' : `<details class="cc-ck"${(ck.cond || ck.time != null || sore.length) ? ' open' : ''}><summary>体調・時間・筋肉痛を調整</summary>
        <div class="cc-ckrow"><b>体調</b>${conds.map(([v, l]) => chip('cond', v, l, ck.cond === v)).join('')}</div>
        <div class="cc-ckrow"><b>時間</b>${times.map(([v, l]) => chip('time', v, l, (ck.time ?? 60) === v)).join('')}</div>
        <div class="cc-ckrow"><b>筋肉痛</b>${C.PARTS.concat(['腕']).map(p => chip('sore', p, p, sore.includes(p))).join('')}</div>
        <div class="cc-ckrow"><b>部位</b>${C.PARTS.map(p => chip('part', p, p, ck.part === p)).join('')}${ck.part ? chip('part', '', '自動', false) : ''}</div></details>`}
      <div class="cc-actions">${a
        ? `<button class="cc-go" data-cc="resume">トレーニングを再開</button><button class="cc-sub" data-cc="finish">終了して保存</button>`
        : `<button class="cc-go" data-cc="start">トレーニング開始</button>`}</div>
      <ol class="cc-list">${m.items.map(it => {
        const st = a && a.state[it.key || it.order]; const j = JUDGE[it.judge] || ['', ''];
        return `<li class="${st && st.done ? 'done' : ''}" data-cfg="${esc(it.exId || '')}">
          <div class="cc-li-main"><div class="cc-li-name">${esc(it.name)}${it.focus && it.focus.length ? `<i>${esc(it.focus.join('・'))}</i>` : ''}</div>
          <div class="cc-li-rx">${it.w != null ? `${it.lt === 'one' ? '片手' : ''}${fmtW(it.w)}kg` : '重さを決める'} × ${it.repMin === it.repMax ? it.repMin : it.repMin + '〜' + it.repMax}回 × ${it.sets}セット<span class="ar-rest">休憩 ${Math.round(it.rest / 60 * 10) / 10}分</span></div>
          ${it.last ? `<div class="cc-li-last">前回 ${esc(it.last.date.slice(5).replace('-', '/'))}：${it.last.sets.map(s => fmtW(s.w) + '×' + s.r).join('・')}</div>` : (it.otherCond ? `<div class="cc-li-last">前回は条件ちがい（比べない）</div>` : '')}${it.reason?`<div class="v6-reason">${esc(it.reason)}</div>`:''}</div>
          <span class="cc-badge ${j[1]}">${j[0]}</span></li>`;
      }).join('')}</ol>
      </section>
      ${report && !a ? '</details>' : ''}
      ${a ? report : ''}
      ${!a && window.AtlasInsights ? (report ? AtlasInsights.outlook(menuFor(C.addDays(today,1),{})) : AtlasInsights.recent(today)) : ''}
    </section>`;
  }
  function wireHome(root) {
    const el = root.querySelector('#ccHome'); if (!el) return;
    const more=el.querySelector('.ar-more');
    if(more) more.ontoggle=()=>{ if(more.isConnected) moreOpen=more.open; };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ck],[data-cc],[data-cfg],[data-imp]'); if (!b) return;
      const c = coach(), today = todayStr();
      if (b.dataset.ck) {
        const ck = c.checkin.date === today ? c.checkin : (c.checkin = { date: today });
        const g = b.dataset.ck, v = b.dataset.v;
        if (g === 'cond') ck.cond = ck.cond === +v ? undefined : +v;
        else if (g === 'time') ck.time = ck.time === +v ? undefined : +v;
        else if (g === 'part') ck.part = v || undefined;
        else if (g === 'sore') { const s = new Set(ck.sore || []); s.has(v) ? s.delete(v) : s.add(v); ck.sore = [...s]; }
        persist(); renderLog(true); return;
      }
      if (b.dataset.imp) { runImport1219(b.dataset.imp); return; }
      if (b.dataset.cc === 'record') { histSelDate=today; calMonth=today.slice(0,7); setTab('history'); document.getElementById('histRecords')?.scrollIntoView({block:'start'}); return; }
      if (b.dataset.cc === 'analysis') return setTab('stats');
      if (b.dataset.cc === 'start') return startSession();
      if (b.dataset.cc === 'resume') return openTraining();
      if (b.dataset.cc === 'finish') return finishSession();
      if (b.dataset.cc === 'syncinfo') { if(authBlocked() || !keyOf()) return sheetKey(); setTab('more'); setTimeout(() => { const s = $('#ccSyncCard'); if (s) { s.parentElement.open=true; s.scrollIntoView({ block: 'start' }); } }, 50); return; }
      if (b.dataset.cfg != null && !c.active) openCfg(b.dataset.cfg);
    });
  }
  // 当日の部位の選択（自動の代わり）を buildMenu に渡す
  const _menuFor = menuFor;
  menuFor = function (date, ck) { const c = coach(); ck = ck || (c.checkin.date === date ? c.checkin : {}); const menu=ck.part ? C.buildMenu({ logs, exercises, routines, coach: c, date, checkin: ck, part: ck.part }) : _menuFor(date, ck);
    return menu;
  };

  /* ================= トレーニングの区切り（セッション） ================= */
  function startSession() {
    const c = coach(), today = todayStr();
    if (c.active) return openTraining();
    const menu = menuFor(today);
    menu.items.forEach((it, i) => { it.key = 'k' + i; });
    const sid = 'S' + today.replace(/-/g, '') + '-' + uid().slice(-5);
    const state = {};
    menu.items.forEach(it => { state[it.key] = { w: it.w, sets: it.sets, side: !!it.uni, lt: it.lt, form: it.form || '', done: false, skip: false }; });
    c.active = { sid, date: today, startedAt: Date.now(), menu, state, idx: 0, warm: false, restEndsAt: null, restTotal: 0, undo: [], lastSetAt: null };
    settings.activeWorkout = { startedAt: c.active.startedAt, date: today };   // ヘッダーの「トレ中」バー（今のATLAS）と同じ
    persist(); openTraining();
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { }
  }
  function cur() { const a = coach().active; return a ? a.menu.items[a.idx] : null; }
  function stOf(it) { const a = coach().active; return a.state[it.key]; }
  function entryFor(it, create) {
    const a = coach().active; if (!it.exId) {
      if (!create) return null;
      it.exId = ensureEx(it.name, it.muscle || a.menu.part);   // ChatGPTのメニューにだけある新しい種目
    }
    let l = logs.find(x => x.date === a.date && x.exId === it.exId && (x.sid === a.sid || !x.sid));
    if (!l && create) {
      const rt = (routines || []).find(r => (r.name === a.menu.part || (a.menu.part === '脚' && r.name === '足')) && /split/.test(r.id)) || (routines || []).find(r => r.name === a.menu.part);
      l = { id: uid(), date: a.date, exId: it.exId, sets: [], warm: [], at: nowIso(), sid: a.sid };
      if (rt) l.rtId = rt.id;
      logs.push(l);
    }
    if (l && create) { l.sid = l.sid || a.sid; const st = stOf(it); if (st.form) l.form = st.form; else delete l.form; l.lt = st.lt; l.warm = l.warm || []; }
    return l;
  }
  function doneSets(it) { const l = entryFor(it, false); return l ? l.sets : []; }
  function workCount(it) { return C.pairSets(doneSets(it)).length; }

  function recordSet(reps) {
    const a = coach().active, it = cur(); if (!a || !it) return;
    const st = stOf(it);
    a.note99='';
    if (st.w == null && st.lt !== 'bw') {toast('重量を選択してから回数を記録してください'); return;}
    const w = st.w == null ? 0 : +st.w;
    const l = entryFor(it, true);
    const now = nowIso();
    const s = { w, r: reps, t: now };
    if (a.lastSetAt) s.rest = Math.round((Date.now() - a.lastSetAt) / 1000);
    let kind;
    if (a.warm) { l.warm.push(s); kind = 'warm'; }
    else {
      if (st.side) { const prev = l.sets[l.sets.length - 1]; s.side = (prev && prev.side === 'L') ? 'R' : 'L'; }
      const prevBest = C.bestsBefore(logs, it.exId, a.date, C.condOf({ form: st.form, lt: st.lt }), { lt: st.lt });
      l.sets.push(s); kind = 'set';
      const pr = C.prOf(s, prevBest);
      if (pr) try { celebratePR(`${it.name} ${fmtW(w)}kg×${reps}回（${pr.kind}）`); } catch (e) { }
    }
    a.undo.push({ entryId: l.id, kind });
    a.lastSetAt = Date.now();
    l.at = l.at || now;
    // 次のセットの提案（確定はしない：重さの欄に入れるだけ。±で変えられる）
    let rest = it.rest;
    if (!a.warm) {
      const n = C.nextSet(cfgOf(it), l.sets, w);
      if (!(s.side === 'L')) { st.w = n.w; st.note = n.note; st.warn = !!n.warn; }
      if (s.side === 'L') rest = 0;   // 左のあとはすぐ右
    } else rest = Math.min(60, it.rest);
    const total = workCount(it);
    if (!a.warm && total >= st.sets && !(s.side === 'L')) { st.done = true; }
    persist();
    if (rest > 0) startRest(rest); else paint();
    if (st.done && !a.warm) setTimeout(() => toastNext(it), 250);
  }
  function toastNext(it) { const a = coach().active; const nx = nextIdx(); toast(nx == null ? 'すべての種目が終わりました。「終了」で保存' : `${it.name} 完了。次は ${a.menu.items[nx].name}`); }
  function nextIdx(from) { const a = coach().active; const its = a.menu.items; const f = from == null ? a.idx : from; for (let k = 1; k <= its.length; k++) { const i = (f + k) % its.length; const st = a.state[its[i].key]; if (!st.done && !st.skip) return i; } return null; }
  function cfgOf(it) { return { repMin: it.repMin, repMax: it.repMax, inc: it.inc || 2.5, sets: it.sets, lt: it.lt, uni: it.uni }; }
  function undo() {
    const a = coach().active; const u = a.undo.pop(); if (!u) return toast('取り消せる記録がありません');
    const l = logs.find(x => x.id === u.entryId); if (!l) return;
    const arr = u.kind === 'warm' ? l.warm : l.sets; arr.pop();
    if (!l.sets.length && !(l.warm || []).length && l.sid === a.sid) logs.splice(logs.indexOf(l), 1);   // この回で作った空の記録だけ消す
    const it = a.menu.items.find(x => x.exId === l.exId); if (it) a.state[it.key].done = false;
    stopRest(); persist(); paint(); toast('1つ取り消しました');
  }
  function finishSession(early) {
    const c = coach(), a = c.active; if (!a) return;
    const n = a.menu.items.reduce((x, it) => x + workCount(it), 0);
    if (!confirm((early ? '途中で終了しますか？\n' : 'トレーニングを終了しますか？\n') + `本番 ${n} セットを保存して、第2の脳へ送ります。`)) return;
    stopRest();
    const end = Date.now(), mins = Math.max(1, Math.round((end - a.startedAt) / 60000));
    const items = a.menu.items.filter(it => it.exId && workCount(it)).map(it => {
      const l = entryFor(it, false); const nx = C.judge(l, cfgOf(it));
      return { exId: it.exId, name: it.name, sets: workCount(it), warm: (l.warm || []).length, vol: C.volume(l, cfgOf(it)), nextW: nx.w, nextR: nx.r, nextKind: nx.kind, form: l.form || '' };
    });
    c.sessions.push({ id: a.sid, date: a.date, start: new Date(a.startedAt).toISOString(), end: new Date(end).toISOString(), mins, effort:a.effort||null, part: a.menu.part, checkin: a.menu.checkin || {}, planId: a.menu.planId || null, early: !!early, items, vol: items.reduce((x, i) => x + i.vol, 0) });
    if (c.sessions.length > 400) c.sessions.splice(0, c.sessions.length - 400);
    if (a.menu.planId) { const p = c.plans.find(p => p.id === a.menu.planId); if (p) { p.used = a.date; } }
    settings.sessionDur = settings.sessionDur || {}; settings.sessionDur[a.date] = (settings.sessionDur[a.date] || 0) + mins;
    settings.activeWorkout = null; c.active = null;
    persist(); closeTraining(); releaseWakeSafe();
    sendBrain('end');
    toast(`お疲れさまでした。${mins}分・${n}セットを保存しました`);
    if (typeof tab !== 'undefined' && tab === 'log') renderLog(); else render();
  }

  /* ================= 休憩タイマー（終わる時刻を保存＝画面を閉じてもずれない） ================= */
  let tick = null, notified = false;
  function startRest(sec) {
    const a = coach().active; a.restEndsAt = Date.now() + sec * 1000; a.restTotal = sec; notified = false;
    try { if (typeof Timer !== 'undefined') Timer.hide(); } catch (e) { }
    persist(); runTick(); paint();
  }
  function addRest(d) { const a = coach().active; if (!a || !a.restEndsAt) { startRest(Math.max(15, d)); return; } a.restEndsAt += d * 1000; a.restTotal += d; notified = false; persist(); paint(); }
  function stopRest() { const a = coach().active; if (a) { a.restEndsAt = null; } clearInterval(tick); tick = null; try { stopAlert(); } catch (e) { } }
  function runTick() { clearInterval(tick); tick = setInterval(onTick, 250); onTick(); }
  function onTick() {
    const a = coach().active; if (!a || !a.restEndsAt) { clearInterval(tick); tick = null; return; }
    const left = a.restEndsAt - Date.now();
    const el = $('#ctRestT'); if (el) el.textContent = mmss(Math.max(0, left));
    const bar = $('#ctRestBar'); if (bar) bar.style.width = Math.min(100, Math.max(0, 100 - left / (a.restTotal * 10))) + '%';
    if (left <= 0 && !notified) { notified = true; restDone(); }
  }
  function restDone() {
    const a = coach().active;
    try { navigator.vibrate && navigator.vibrate(VIB_END); } catch (e) { }
    try { if (settings.sound !== false) playAlert(settings.soundType || 'beep3'); } catch (e) { }
    const it = cur();
    if (document.visibilityState === 'hidden') notify('休憩おわり', it ? `${it.name}：次のセット` : '次のセットへ');
    a.restEndsAt = null; persist(); paint();
  }
  function notify(title, body) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opt = { body, tag: 'atlas-rest', renotify: true, vibrate: VIB_END, icon: 'icon-192.png', requireInteraction: false };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(r => r.showNotification(title, opt)).catch(() => new Notification(title, opt));
      else new Notification(title, opt);
    } catch (e) { }
  }
  const mmss = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // 画面を戻した時：終わる時刻から計算し直す（裏にいた間に終わっていれば、その場で知らせる）
  document.addEventListener('visibilitychange', () => {
    const a = settings.coach && settings.coach.active; if (!a) return;
    if (document.visibilityState === 'visible') { if ($('#coachTr.show')) acquireWakeSafe(); if (a.restEndsAt) runTick(); paint(); }
  });
  function acquireWakeSafe() { try { acquireWake(); } catch (e) { } }
  function releaseWakeSafe() { try { releaseWake(); } catch (e) { } }

  /* ================= TRAINING（トレーニング中の画面） ================= */
  function ensureShell() {
    if ($('#coachTr')) return;
    const d = document.createElement('div'); d.id = 'coachTr'; d.className = 'ct';
    document.body.appendChild(d);
    d.addEventListener('click', onTrClick);
  }
  function openTraining() { ensureShell(); $('#coachTr').classList.add('show'); document.body.classList.add('ct-open'); acquireWakeSafe(); const a = coach().active; if (a && a.restEndsAt) runTick(); paint(); }
  function closeTraining() { stopLocalCamera(); const d = $('#coachTr'); if (d) d.classList.remove('show'); document.body.classList.remove('ct-open'); }

  // 本人が押した時だけ端末内で映像の動きを測る試験口。画像・動画は保存も送信もしない。
  function stopLocalCamera() {
    cancelAnimationFrame(cameraFrame); cameraFrame = 0;
    if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
    const box = $('#ctCamera'); if (box) box.remove();
  }
  async function startLocalCamera() {
    if (cameraStream) return stopLocalCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('この端末ではカメラを使えません');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      cameraStream = stream;
      const box = document.createElement('div'); box.id = 'ctCamera';
      box.style.cssText = 'position:fixed;z-index:10000;inset:10% 4%;background:#0e2c22;color:white;padding:16px;border-radius:18px;display:flex;flex-direction:column;gap:12px';
      box.innerHTML = '<div>端末内カメラ試験・動きの検出だけ（回数や重さは未確定）</div><video autoplay playsinline muted style="max-width:100%;max-height:60%;object-fit:contain"></video><div id="ctCameraMotion">準備中</div><button type="button">カメラを止める</button>';
      document.body.appendChild(box); box.querySelector('button').onclick = stopLocalCamera;
      const video = box.querySelector('video'); video.srcObject = stream;
      const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 24;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let previous = null, moving = false, bursts = 0, lastMove = 0;
      const sample = () => {
        if (!cameraStream || document.visibilityState === 'hidden') return stopLocalCamera();
        if (video.readyState >= 2) {
          ctx.drawImage(video, 0, 0, 32, 24);
          const pixels = ctx.getImageData(0, 0, 32, 24).data;
          const gray = new Uint8Array(32 * 24);
          for (let i = 0; i < gray.length; i++) gray[i] = (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3;
          if (previous) {
            let change = 0;
            for (let i = 0; i < gray.length; i++) change += Math.abs(gray[i] - previous[i]);
            change /= gray.length;
            const at = Date.now();
            if (change > 12) { if (!moving && at - lastMove > 300) bursts++; moving = true; lastMove = at; }
            else if (at - lastMove > 500) moving = false;
            $('#ctCameraMotion').textContent = `動き候補 ${bursts}回・確定の記録には使いません`;
          }
          previous = gray;
        }
        cameraFrame = requestAnimationFrame(sample);
      };
      sample();
    } catch (e) { stopLocalCamera(); toast('カメラを開始できませんでした'); }
  }
  window.addEventListener('pagehide', stopLocalCamera);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stopLocalCamera(); });

  function paint() {
    const d = $('#coachTr'); if (!d || !d.classList.contains('show')) return;
    const a = coach().active; if (!a) { closeTraining(); return; }
    const it = cur(); const st = stOf(it); const its = a.menu.items;
    const sets = doneSets(it); const n = C.pairSets(sets).length; const l = entryFor(it, false);
    const lastSide = sets.length ? sets[sets.length - 1].side : null;
    const setNo = Math.min(n + 1, Math.max(st.sets, n + 1));
    const remain = Math.max(0, st.sets - n);
    const nx = nextIdx();
    const lastTxt = it.last ? it.last.sets.map(s => fmtW(s.w) + '×' + s.r).join('・') : '—';
    const prevSame = it.last && it.last.sets[n] ? it.last.sets[n] : null;
    const resting = a.restEndsAt && a.restEndsAt > Date.now();
    const elapsed = Math.floor((Date.now() - a.startedAt) / 60000);
    const big = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    const small = [1, 2, 3, 4, 5, 16, 17, 18, 20, 25];
    const sideLbl = st.side ? (lastSide === 'L' ? '右' : '左') : '';
    d.innerHTML = `
      <div class="ct-top"><button data-a="min" aria-label="小さくする">‹ 戻る</button><div class="ct-top-m">${esc(a.menu.part)}・${elapsed}分・${a.idx + 1}/${its.length}種目</div><button data-a="camera" aria-label="端末内カメラ試験">映像試験</button><button data-a="mic" class="ct-mic${hasSpeech() ? '' : ' off'}" aria-label="音声で記録">声</button></div>
      ${resting ? `<div class="ct-rest"><div class="ct-rest-bar" id="ctRestBar"></div><div class="ct-rest-t" id="ctRestT">${mmss(a.restEndsAt - Date.now())}</div><div class="ct-rest-b"><button data-a="r15">+15秒</button><button data-a="r30">+30秒</button><button data-a="rskip">スキップ</button></div></div>` : ''}
      ${a.note99?'<div class="note99" role="status">'+esc(a.note99)+'</div>':''}
      <div class="ct-ex">
        <div class="ct-name">${esc(it.name)}</div>
        <div class="ct-tg">${(it.targets || []).map(t => `<span class="${(it.focus || []).includes(t) ? 'f' : ''}">${esc(t)}</span>`).join('')}</div>
        ${(st.form || it.tempo || it.cue) ? `<div class="ct-cue">${esc([st.form, it.tempo && ('テンポ ' + it.tempo), it.cue].filter(Boolean).join('／'))}</div>` : ''}
      </div>
      <div class="ct-setno">${a.warm ? 'ウォームアップ' : `セット ${setNo}<small> / ${st.sets}</small>`}${sideLbl ? `<em>${sideLbl}</em>` : ''}</div>
      <div class="ct-w">
        <button class="ct-pm" data-a="wm">−</button>
        <div class="ct-wv" data-a="wedit"><b>${st.w==null&&st.lt!=='bw'?'入力':fmtW(st.w)}</b><span>kg</span><small data-a="lt">${LT[st.lt] || ''}</small></div>
        <button class="ct-pm" data-a="wp">＋</button>
      </div>
      <div class="ct-tgt">目標 <b>${it.repMin === it.repMax ? it.repMin : it.repMin + '〜' + it.repMax}回</b>${prevSame ? `　前回このセット ${fmtW(prevSame.w)}kg×${prevSame.r}` : ''}</div>
      ${st.note ? `<div class="ct-note${st.warn ? ' warn' : ''}">${esc(st.note)}</div>` : ''}
      <div class="ct-reps">${big.map(r => `<button data-r="${r}">${r}<small>回</small></button>`).join('')}</div>
      <div class="ct-reps2">${small.map(r => `<button data-r="${r}">${r}</button>`).join('')}<button data-a="rother">他</button></div>
      ${sets.length || (l && l.warm && l.warm.length) ? `<div class="ct-eff"><span>今のセットの余力</span>${C.EFFORT.map(e => `<button data-eff="${e.k}" class="${effOn(sets[sets.length - 1], e) ? 'on' : ''}">${e.label}</button>`).join('')}</div>` : ''}
      <div class="ct-done">${l ? [...(l.warm || []).map(s => `<span class="w">アップ ${fmtW(s.w)}×${s.r}</span>`), ...sets.map((s, i) => `<span>${s.side ? (s.side === 'L' ? '左' : '右') : (i + 1)}　${fmtW(s.w)}×${s.r}${s.pain ? ' 痛' : ''}${s.fb ? ' 崩' : ''}${s.rir != null ? ' 余' + s.rir : ''}</span>`)].join('') : ''}</div>
      <div class="session99">
        <div><button data-a="spare">まだ余力ある</button><button data-a="tired">疲れてきた</button></div>
        <small>残り ${a.menu.checkin?.time===0?'時間制限なし':Math.max(0,(a.menu.checkin?.time??60)-elapsed)+'分'}　声でも入力できます</small>
      </div>
      <div class="ct-tools">
        <button data-a="same">前回と同じ</button><button data-a="warm" class="${a.warm ? 'on' : ''}">アップ記録</button><button data-a="side" class="${st.side ? 'on' : ''}">左右別</button>
        <button data-a="addset">セット追加</button><button data-a="delset">セット削除</button><button data-a="undo">取り消し</button>
        <button data-a="swap">種目変更</button><button data-a="skip">スキップ</button><button data-a="form">フォーム条件</button>
      </div>
      <div class="ct-foot"><div>残り <b>${remain}</b> セット　次：${nx == null ? '—' : esc(its[nx].name)}</div>
        <div class="ct-foot-b"><button data-a="prev">‹ 前の種目</button><button data-a="next">次の種目 ›</button></div>
        <div class="ct-foot-b"><button data-a="early" class="ghost">途中終了</button><button data-a="end" class="gold">終了して保存</button></div>
      </div>
      <div class="ct-sheet" id="ctSheet"></div>`;
    if (resting) runTick();
  }
  function effOn(s, e) { if (!s) return false; if (e.pain) return !!s.pain; if (e.fb) return !!s.fb; return s.rir === e.rir; }

  function onTrClick(e) {
    const a = coach().active; if (!a) return;
    const it = cur(), st = stOf(it);
    const r = e.target.closest('[data-r]'); if (r) { recordSet(+r.dataset.r); return; }
    const ef = e.target.closest('[data-eff]');
    if (ef) {
      const l = entryFor(it, false); const s = l && (l.sets[l.sets.length - 1]); if (!s) return;
      const E = C.EFFORT.find(x => x.k === ef.dataset.eff);
      if (E.pain) s.pain = !s.pain || undefined; else if (E.fb) s.fb = !s.fb || undefined; else s.rir = s.rir === E.rir ? undefined : E.rir;
      if (s.pain === undefined) delete s.pain; if (s.fb === undefined) delete s.fb; if (s.rir === undefined) delete s.rir;
      const n = C.nextSet(cfgOf(it), l.sets, s.w); st.w = n.w; st.note = n.note; st.warn = !!n.warn;
      persist(); paint(); return;
    }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const k = b.dataset.a, inc = it.inc || 2.5;
    if(k==='spare'||k==='tired')return adjustSession(k);
    if (k === 'min') { closeTraining(); renderLog(); return; }
    if (k === 'wm') st.w = Math.max(0, Math.round(((+st.w || 0) - inc) * 100) / 100);
    else if (k === 'wp') st.w = Math.round(((+st.w || 0) + inc) * 100) / 100;
    else if (k === 'wedit') return sheetNumber('重さ（kg）', st.w, v => { st.w = v; persist(); paint(); }, true);
    else if (k === 'lt') { const ks = Object.keys(LT); st.lt = ks[(ks.indexOf(st.lt) + 1) % ks.length]; }
    else if (k === 'r15') return addRest(15);
    else if (k === 'r30') return addRest(30);
    else if (k === 'rskip') { stopRest(); persist(); paint(); return; }
    else if (k === 'rother') return sheetNumber('回数', '', v => recordSet(Math.round(v)));
    else if (k === 'same') { const p = it.last && (it.last.sets[C.pairSets(doneSets(it)).length] || it.last.sets[it.last.sets.length - 1]); if (!p) return toast('同じ条件の前回がありません'); st.w = +p.w; toast(`前回と同じ ${fmtW(p.w)}kg（目標 ${p.r}回）`); }
    else if (k === 'warm') a.warm = !a.warm;
    else if (k === 'side') st.side = !st.side;
    else if (k === 'addset') st.sets++, st.done = false;
    else if (k === 'delset') { st.sets = Math.max(workCount(it), st.sets - 1, 1); if (workCount(it) >= st.sets) st.done = true; }
    else if (k === 'undo') return undo();
    else if (k === 'skip') { st.skip = true; const nx = nextIdx(); if (nx != null) a.idx = nx; stopRest(); toast(`${it.name} をスキップ`); }
    else if (k === 'next') { const nx = nextIdx(); if (nx != null) a.idx = nx; else a.idx = (a.idx + 1) % a.menu.items.length; a.warm = false; }
    else if (k === 'prev') { a.idx = (a.idx - 1 + a.menu.items.length) % a.menu.items.length; a.warm = false; }
    else if (k === 'swap') return sheetSwap();
    else if (k === 'form') return sheetText('フォーム条件（例：トップで2秒停止）\n条件が違う記録とは重さを比べません', st.form, v => { st.form = v.trim(); const l = entryFor(it, false); if (l) { if (st.form) l.form = st.form; else delete l.form; } persist(); paint(); });
    else if (k === 'early') return finishSession(true);
    else if (k === 'end') return finishSession(false);
    else if (k === 'mic') return listen();
    else if (k === 'camera') return startLocalCamera();
    persist(); paint();
  }
  /* 下からの小さな入力（prompt を使わない＝画面が止まらない） */
  function sheet(html, onOk) {
    const s = $('#ctSheet'); s.innerHTML = `<div class="ct-sh">${html}<div class="ct-sh-b"><button data-sh="no">やめる</button><button data-sh="ok" class="gold">決定</button></div></div>`; s.classList.add('show');
    s.onclick = e => { const b = e.target.closest('[data-sh]'); if (!b) { if (e.target === s) { s.classList.remove('show'); } return; } if (b.dataset.sh === 'ok') { if (onOk() === false) return; } s.classList.remove('show'); s.onclick = null; };
    const i = s.querySelector('input,textarea'); if (i) setTimeout(() => i.focus(), 50);
  }
  function sheetNumber(label, val, cb, dec) { sheet(`<label>${esc(label)}</label><input id="shIn" type="number" inputmode="${dec ? 'decimal' : 'numeric'}" step="${dec ? '0.1' : '1'}" value="${esc(val)}">`, () => { const v = parseFloat($('#shIn').value); if (isNaN(v) || v < 0) return false; cb(v); }); }
  function sheetText(label, val, cb) { sheet(`<label>${esc(label).replace(/\n/g, '<br>')}</label><input id="shIn" type="text" value="${esc(val || '')}">`, () => cb($('#shIn').value || '')); }
  function sheetSwap() {
    const a = coach().active, it = cur();
    const part = a.menu.part, pm = { '脚': ['脚'], '胸': ['胸'], '背中': ['背中'], '肩': ['肩'] }[part] || [part];
    const list = exercises.filter(e => pm.includes(e.muscle)).concat(exercises.filter(e => !pm.includes(e.muscle)));
    sheet(`<label>種目を変える（今の「${esc(it.name)}」と入れ替え）</label><select id="shSel">${list.map(e => `<option value="${e.id}">${esc(e.name)}（${esc(e.muscle)}）</option>`).join('')}</select><label>一覧に無い時は名前を入れる</label><input id="shNew" type="text" placeholder="例：リバースペックフライ">`, () => {
      const nm = ($('#shNew').value || '').trim();
      const id = nm ? ensureEx(nm, part === '脚' ? '脚' : part) : $('#shSel').value;
      const ex = exercises.find(e => e.id === id); if (!ex) return false;
      if (workCount(it)) { // もうやったセットは残して、新しい種目を後ろに足す
        const m = C.buildMenu({ logs, exercises, routines, coach: coach(), date: a.date, part }); void m;
      }
      const cfg = C.cfgFor(ex, coach(), logs); const le = C.lastEntry(logs, ex.id, a.date, cfg); const j = C.judge(le.same, cfg);
      const nit = { key: 'k' + Date.now().toString(36), order: it.order, exId: ex.id, name: ex.name, muscle: ex.muscle, kind: cfg.kind, lt: cfg.lt, uni: cfg.uni, inc: cfg.inc, sets: cfg.sets, w: j.w, r: j.r, repMin: cfg.repMin, repMax: cfg.repMax, rest: cfg.rest, form: cfg.form, tempo: cfg.tempo, cue: cfg.cue, targets: cfg.targets, focus: cfg.targets.filter(t => coach().focus.includes(t)), judge: j.kind, reason: j.reason, last: le.same ? { date: le.same.date, sets: C.workSets(le.same).map(s => ({ w: s.w, r: s.r })) } : null };
      a.state[nit.key] = { w: j.w, sets: cfg.sets, side: cfg.uni, lt: cfg.lt, form: cfg.form || '', done: false, skip: false };
      if (workCount(it)) { a.state[it.key].done = true; a.menu.items.splice(a.idx + 1, 0, nit); a.idx++; }
      else a.menu.items.splice(a.idx, 1, nit);
      persist(); paint();
    });
  }

  /* ================= 音声で記録（押した時だけマイク） ================= */
  function hasSpeech() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast('この端末のブラウザは音声入力に対応していません（ボタンで全部できます）');
    const rec = new SR(); rec.lang = 'ja-JP'; rec.interimResults = false; rec.maxAlternatives = 3;
    toast('どうぞ（例：8キロ12回／10回／休憩30秒追加）');
    rec.onresult = ev => { const alts = [...ev.results[0]].map(x => x.transcript); for (const t of alts) if (voiceCmd(t)) {
      const msg=coach().active?.note99;
      if(msg&&/余力|余裕|いける|疲れ|きつい|しんどい|痛い/.test(t)&&window.speechSynthesis){
        const voice=speechSynthesis.getVoices().find(v=>v.localService&&/^ja/i.test(v.lang));
        if(voice){const speech=new SpeechSynthesisUtterance(msg);speech.voice=voice;speech.lang='ja-JP';speechSynthesis.speak(speech);}
      }
      return;
    } toast('聞き取れませんでした：' + alts[0]); };
    rec.onerror = () => toast('音声が使えませんでした（ボタンで記録できます）');
    try { rec.start(); } catch (e) { }
  }
  function adjustSession(effort){
    const a=coach().active,items=a.menu.items;
    const elapsed=Math.ceil((Date.now()-a.startedAt)/60000);
    const done=items.reduce((n,x)=>n+workCount(x),0);
    const blocked=a.pain99||items.some(x=>doneSets(x).some(s=>s.pain||s.fb))||a.menu.checkin?.sore?.includes(a.menu.part);
    const tired=effort==='tired'||a.effort==='tired'||a.menu.checkin?.cond>=3;
    a.effort=blocked||tired?'tired':'spare';
    const pending=items.filter(x=>!stOf(x).skip&&!stOf(x).done&&workCount(x)<stOf(x).sets);
    if(tired&&!a.reduced){
      for(const x of pending){
        const st=stOf(x);
        st.sets=Math.max(workCount(x),1,st.sets-1);
        if(st.sets===workCount(x))st.done=true;
      }
      a.reduced=true;
    }
    const options=pending.length?pending.map(x=>({...x,sets:stOf(x).sets-workCount(x)})):
      C.buildMenu({logs,exercises,routines,extra:true,coach:{...coach(),plans:[]},part:a.menu.part,date:a.date,checkin:{time:0}})
        .items.filter(x=>!items.some(y=>y.name===x.name||y.exId===x.exId));
    const result=C.advice({effort:a.effort,elapsed,limit:a.menu.checkin?.time??60,done,blocked,options,added:a.extra99});
    const x=result.pick;
    if(x&&!pending.length){
      x.sets=result.sets;x.key='k'+items.length;x.order=items.length+1;
      items.push(x);a.state[x.key]={w:x.w,sets:x.sets,side:!!x.uni,lt:x.lt,form:x.form||'',done:false,skip:false};
      a.idx=items.length-1;a.warm=false;a.extra99=true;
    }
    a.note99=(x?(pending.length?'残りの予定から提案　':'追加　'):'')+result.note;
    persist();paint();
    document.querySelector('.note99')?.scrollIntoView({block:'nearest'});
    return true;
  }
  function voiceCmd(t) {
    const s = String(t).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '');
    const kanji = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    const n = x => +x || kanji[x] || null;
    const a = coach().active, it = cur(); if (!a) return false; const st = stOf(it);
    if(/痛い|痛み|違和感/.test(s)){a.effort='tired';a.pain99=true;a.note99='追加せず、今の種目を中止しましょう。';a.reduced=true;persist();paint();return true;}
    if(/^(?:もう|かなり|ちょっと|今日は|まだ|全然)?(?:疲れた|疲れてきた|きつい|しんどい|(?:余力|余裕)(?:が|は)?ない)[。！!]*$/.test(s))return adjustSession('tired');
    if(/^(?:まだ|全然|まだまだ|まだ全然)?(?:余力(?:が|は)?ある|余裕(?:が|は)?ある|いける|行ける)[よ。！!]*$/.test(s))return adjustSession('spare');
    let m;
    if (/休憩/.test(s) && (m = s.match(/(\d+)秒/))) { addRest(+m[1]); return true; }
    if (/スキップ/.test(s) && /休憩/.test(s)) { stopRest(); persist(); paint(); return true; }
    if (/種目(終了|おわり|終わり)|次の種目/.test(s)) { const nx = nextIdx(); if (nx != null) a.idx = nx; persist(); paint(); return true; }
    if (/次のセット/.test(s)) { stopRest(); persist(); paint(); return true; }
    if (/取り消し|とりけし/.test(s)) { undo(); return true; }
    const w = s.match(/(\d+(?:\.\d+)?)(?:キロ|kg|KG)/), r = s.match(/(\d+|[一二三四五六七八九十])回/);
    if (w) st.w = +w[1];
    if (r) { recordSet(n(r[1])); return true; }
    if (w) { persist(); paint(); return true; }
    return false;
  }

  /* ================= 種目ごとの設定 ================= */
  function openCfg(exId) {
    const ex = exercises.find(e => e.id === exId); if (!ex) return;
    const c = coach(); const cf = C.cfgFor(ex, c, logs); const own = c.cfg[exId] || {};
    const host = document.createElement('div'); host.className = 'ct-sheet show cfgsheet';
    const f = (k, l, t, v) => `<label>${l}<input data-k="${k}" type="${t}" ${t === 'number' ? 'inputmode="decimal" step="0.1"' : ''} value="${esc(v)}"></label>`;
    host.innerHTML = `<div class="ct-sh"><div class="ct-sh-h">${esc(ex.name)} の設定</div>
      <div class="cfg-g">${f('repMin', '目標の最低回数', 'number', cf.repMin)}${f('repMax', '目標の最高回数', 'number', cf.repMax)}${f('sets', 'セット数', 'number', cf.sets)}${f('inc', '重さの刻み(kg)', 'number', cf.inc)}${f('rest', '休憩(秒)', 'number', cf.rest)}</div>
      ${f('form', 'フォーム条件（違う条件の記録とは比べない）', 'text', cf.form || '')}${f('tempo', '動作テンポ（例：上げ1秒・止め2秒・下ろし3秒）', 'text', cf.tempo || '')}${f('cue', 'フォームの注意点', 'text', cf.cue || '')}
      <label>重さの種類<select data-k="lt">${Object.entries(LT).map(([k, v]) => `<option value="${k}"${cf.lt === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="cfg-ck"><input type="checkbox" data-k="uni"${cf.uni ? ' checked' : ''}>左右別に記録する</label>
      <div class="cfg-note">鍛える所：${esc(cf.targets.join('・'))}${Object.keys(own).length ? '（自分で変えた設定あり）' : ''}</div>
      <div class="ct-sh-b"><button data-x="reset">既定に戻す</button><button data-x="no">やめる</button><button data-x="ok" class="gold">保存</button></div></div>`;
    document.body.appendChild(host);
    host.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b && e.target !== host) return;
      if (b && b.dataset.x === 'ok') {
        const o = {}; host.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k; if (i.type === 'checkbox') o[k] = i.checked; else if (i.type === 'number') { const v = parseFloat(i.value); if (!isNaN(v)) o[k] = v; } else o[k] = i.value.trim(); });
        if (o.repMax < o.repMin) { toast('最高回数は最低回数以上に'); return; }
        c.cfg[exId] = o; persist(); toast('保存しました'); renderLog(true);
      }
      if (b && b.dataset.x === 'reset') { delete c.cfg[exId]; persist(); renderLog(true); }
      host.remove();
    });
  }

  /* ================= 第2の脳への受け渡し（PCのもも経由） =================
     今の「暮らしの記録」の道（hayato-sync.js と同じ宛先・合言葉・中身）を使う。中身は記録の全部＝何回送っても同じ物（重複しない・訂正も反映）。
     失敗したら 30秒→2分→10分 でやり直す。圏外の時は端末に残り、つながった時に送る。 */
  const HS_KEYS = ['gym_logs_v2', 'gym_exercises_v2', 'gym_bw_v1', 'gym_meas_v1', 'gym_dayinfo_v1', 'gym_meals_v1', 'gym_drinks_v1', 'gym_supps_v1', 'gym_program_v1', 'gym_settings_v1', 'keiryo.v1', 'chinkan.v1'];
  const TOPIC = 'hayato-url-3218359548';
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  function bst() { try { return JSON.parse(LS.get('atlas_brain') || '{}'); } catch (e) { return {}; } }
  function setBst(p) { const s = Object.assign(bst(), p); LS.set('atlas_brain', JSON.stringify(s)); return s; }
  async function hayatoUrl(force) {
    const c = LS.get('hayato_url_cache'), at = +LS.get('hayato_url_at') || 0;
    if (!force && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(c) && Date.now() - at < 30 * 60 * 1000) return c;
    const t = await (await fetch(`https://ntfy.sh/${TOPIC}/json?poll=1&since=24h`)).text();
    const urls = t.trim().split('\n').map(l => { try { return JSON.parse(l).message; } catch (e) { return ''; } }).filter(u => /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(u || ''));
    const u = urls[urls.length - 1] || ''; if (u) { LS.set('hayato_url_cache', u); LS.set('hayato_url_at', String(Date.now())); }
    return u;
  }
  const keyOf = () => String(LS.get('hayato_key') || '').normalize('NFKC').replace(/\s+/g, '');
  let brainTimer = null, brainBusy = false, brainTry = 0;
  const authBlocked=()=>LS.get('hayato_key_bad')==='1';
  function authFailure() {
    clearTimeout(brainTimer);
    LS.set('hayato_key_bad','1');
    setBst({err:'この端末の合言葉を確認してください',errAt:nowIso(),sending:''});
    refreshBrainUi();
  }
  async function checkPC(url,key) {
    const r=await fetch(url+'/api/life/atlas',{headers:{'X-Key':key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(14000)});
    if(!r.ok) return {status:r.status};
    const data=await r.json();
    if(data.ok!==true || !Array.isArray(data.videoCandidates)) throw Error('invalid reply');
    return {status:200,data};
  }
  function lagging(pc) {
    const count=logs.reduce((n,l)=>n+l.sets.length+(l.warm||[]).length,0);
    const newest=logs.reduce((day,l)=>l.date>day?l.date:day,'');
    const pending=(pc.videoCandidates||[]).filter(x=>!x.unknown && x.r && x.warm!=null);
    const missing=pc.sets-count-pending.length;
    return pc.lastDate && (missing>30 || (missing>0 && newest<pc.lastDate && !pending.some(x=>x.date===pc.lastDate)));
  }
  function syncError(err) {
    setBst({err,errAt:nowIso(),sending:''}); refreshBrainUi();
  }
  async function verifyKey(host,button) {
    const input=host.querySelector('#kIn'), msg=host.querySelector('[role=status]');
    const v=input.value.normalize('NFKC').replace(/\s+/g,'');
    if(!/^[\x21-\x7e]+$/.test(v)) {msg.textContent='半角で入力してください';return;}
    const account=_cloudUser, old=keyOf();
    button.disabled=true; input.disabled=true; msg.textContent='ももに確認しています…';
    try {
      const url=await hayatoUrl(true);
      if(!url) throw Error();
      const {status,data}=await checkPC(url,v);
      if(!host.isConnected || account!==_cloudUser || old!==keyOf()) return;
      if(!data) {
        msg.textContent=status===401?'合言葉が違います。保存していません。':status===429?'しばらく待ってから確認してください。':'ももに接続できません。保存していません。';
        return;
      }
      LS.set('hayato_key',v);
      if (keyOf()!==v) throw Error();
      LS.set('hayato_key_bad',''); brainTry=0;
      setBst({pc:data,pcAt:nowIso(),err:'',sig:'',sending:''});
      host.remove(); toast('合言葉を確認しました');
      await pullBrain(); sendBrain('manual');
    } catch {msg.textContent='ももに接続できません。設定を確認してください。';}
    finally {button.disabled=false; input.disabled=false;}
  }
  function queueBrain(why) { clearTimeout(brainTimer); brainTimer = setTimeout(() => sendBrain(why), why === 'save' ? 20000 : 500); }
  async function sendBrain(why) {
    clearTimeout(brainTimer);
    if (brainBusy) { brainTimer = setTimeout(() => sendBrain(why), 5000); return; }
    if(authBlocked()) return authFailure();
    const key = keyOf(), account=_cloudUser;
    if (!key) { setBst({ err: '合言葉が未設定', errAt: nowIso() }); refreshBrainUi(); return; }
    if (!navigator.onLine) { setBst({ err: '圏外（つながったら送ります）', errAt: nowIso() }); refreshBrainUi(); return; }
    const body = {}; for (const k of HS_KEYS) { const v = LS.get(k); if (v) body[k] = v; }
    const json = JSON.stringify(body), sig = signature(json);
    if (why !== 'manual' && why !== 'end' && bst().sig === sig) return pullBrain();
    if(localIsEmpty()) return pullBrain();
    brainBusy = true; setBst({ sending: nowIso() }); refreshBrainUi();
    try {
      let url = await hayatoUrl(false), ok = false, status = 0;
      for (let i = 0; i < 2 && url && !ok; i++) {
        try {
          const pc=await checkPC(url,key);
          if(key!==keyOf() || account!==_cloudUser) return;
          if (pc.status===401) return authFailure();
          if (!pc.data) {status=pc.status;if(status===429)break;url=await hayatoUrl(true);continue;}
          if (lagging(pc.data)) return syncError('端末の履歴が少ないため送信を保留。ログインと履歴を確認してください');
          if(sig!==curSig()) {queueBrain('update');return;}
          const r = await fetch(url + '/api/life?from=gym-app&why=' + encodeURIComponent('coach-' + why), { method: 'POST', redirect:'error', signal:AbortSignal.timeout(20000), headers: { 'X-Key': key, 'Content-Type': 'application/json' }, body: json });
          if(key!==keyOf() || account!==_cloudUser) return;
          status=r.status;
          if(status===401) return authFailure();
          if(status===429) break;
          if(r.ok) {
            const ack=await r.json();
            ok=ack.ok===true && Array.isArray(ack.got) && (logs.length?ack.got.includes('gym_logs_v2'):ack.got.length>0);
            if(!ok) return syncError('履歴の受信確認が取れません。端末に保存済みです');
          }
        } catch (e) { status = -1; }
        if (!ok) url = await hayatoUrl(true);
      }
      if (ok) { brainTry = 0; LS.set('hayato_life_sig', sig); setBst({ sig, okAt: nowIso(), err: '', sending: '' }); setTimeout(pullBrain,500); }
      else {
        const err = status === 401 ? '合言葉ちがい（設定で入れ直し）' : !url ? 'PCが見つからない（PCが止まっている？）' : status === 429 ? '少し休み中（10分ほどで戻る）' : 'PCに届かない';
        brainTry++; setBst({ err, errAt: nowIso(), sending: '' });
        if (status !== 401) brainTimer = setTimeout(() => sendBrain('retry'), [30e3, 120e3, 600e3][Math.min(brainTry - 1, 2)]);
      }
    } catch (e) { setBst({ err: '送れませんでした', errAt: nowIso(), sending: '' }); brainTry++; brainTimer = setTimeout(() => sendBrain('retry'), 120e3); }
    finally { brainBusy = false; setBst({sending:''}); refreshBrainUi(); }
  }
  // PCで第2の脳に入った状態と、ChatGPTで決めたメニューを受け取る
  async function pullBrain() {
    const key = keyOf(), account = _cloudUser; if (!key || authBlocked() || brainBusy) return;
    try {
      const url = await hayatoUrl(false); if (!url) return;
      const {status,data:j}=await checkPC(url,key);
      if(key!==keyOf() || account!==_cloudUser) return;
      if(status===401) return authFailure();
      if(!j) return syncError(status===429?'ももの接続制限中。時間を置いてください':'受信を再試行します');
      setBst({pc:j,pcAt:nowIso()});
      if(lagging(j)) return syncError('端末の履歴が少ないため送信を保留。ログインと履歴を確認してください');
      if(Array.isArray(j.policies)){
        const c=coach();let changed=false;
        for(const row of j.policies){
          const f=row?.atlasFeedback;
          if(!f||!/^\d{4}-\d\d-\d\d$/.test(f.date)||!['spare','tired'].includes(f.effort))continue;
          c.feedback ||= {};
          if(JSON.stringify(c.feedback[f.date])!==JSON.stringify(f)){c.feedback[f.date]=f;changed=true;}
        }
        if(changed){persist();if(tab==='log')renderLog(true);}
      }
      if (Array.isArray(j.videoCandidates)) receiveCalls(j.videoCandidates);
      if(bst().sig===curSig())setBst({err:''});
      if (Array.isArray(j.plans) && j.plans.length) {
        const c = coach(); let n = 0;
        for (const p of j.plans) if (p && p.id && !c.plans.some(x => x.id === p.id)) { c.plans.push(Object.assign({ used: false }, p)); n++; }
        if (Array.isArray(j.policies)) c.policies = j.policies.slice(-20);
        if (n) { persist(); toast(`ChatGPTで決めたメニューを${n}件受け取りました`); if (tab === 'log') renderLog(true); }
      }
    } catch (e) { setBst({err:'通話記録の受信待ち',errAt:nowIso()}); }
    refreshBrainUi();
  }
  function callMatch(x) {
    const alias = n => n === 'ショルダープレス【ダンベル】' ? 'ダンベルショルダープレス' : n;
    return exercises.find(e => alias(e.name) === alias(x.name));
  }
  function hasManual(x) {
    const ex = callMatch(x);
    return ex && logs.some(l => l.date === x.date && l.exId === ex.id && !l.callImport);
  }
  function recordCall(x) {
    const c = coach(), ex = callMatch(x);
    if (!ex || hasManual(x) || c.callResolved[x.id] || x.warm == null || !x.lt ||
        !Number.isFinite(x.w) || x.w < 0 || (!x.w && x.lt !== 'bw') ||
        !Number.isInteger(x.r) || x.r < 1 || x.r > 200) return false;
    let log = logs.find(l => l.date === x.date && l.exId === ex.id && l.callImport && l.lt === x.lt);
    if (!log) {
      log = {id:uid(), date:x.date, at:x.at, exId:ex.id, sid:'call-'+x.date, callImport:true, lt:x.lt, sets:[], warm:[]};
      logs.push(log);
    }
    const a = x.warm ? (log.warm ||= []) : log.sets;
    if (!a.some(s=>s.callId===x.id)) a.push({w:x.w,r:x.r,t:x.at,callId:x.id,...(x.lt==='bw'?{bw:true}:{})});
    c.callResolved[x.id]='saved';
    return true;
  }
  // 未登録でも通話から自動登録する種目（この2つの胸の種目だけ）。IDは固定＝別の端末と同期しても二重にならない。
  const CALL_CHEST = { 'インクラインダンベルプレス':'incdbp', 'ケーブルフライ':'cablefly' };
  function recordReceived(x) {
    // PCの手入力の記録は、足す種目（id・部位）を持って届く
    const add = x.add && /^[a-z]{3,20}$/.test(x.add.id) && ['胸','背中','肩','脚','腕','腹'].includes(x.add.muscle) ? x.add : null;
    const id = Object.hasOwn(CALL_CHEST,x.name) ? CALL_CHEST[x.name] : add ? add.id : null;
    if (!id) return Object.hasOwn(LT,x.lt) && recordCall(x);
    const row = {...x, lt:x.lt ?? 'one'};   // 重さの種類が無い時だけ片手。届いている種類は変えない
    if (!Object.hasOwn(LT,row.lt)) return false;
    if (callMatch(row)) return recordCall(row);
    if (exercises.some(e=>e.id===id)) return false;   // 本人が名前を変えた種目は触らない
    exercises.push({id, name:x.name, muscle:Object.hasOwn(CALL_CHEST,x.name) ? '胸' : add.muscle});
    if (recordCall(row)) return true;
    exercises.pop();   // 数値が不正で記録できない時は種目も増やさない
    return false;
  }
  function receiveCalls(rows) {
    const c=coach();
    let changed=false;
    for (const x of rows) {
      if (!x || !/^T[0-9a-f]{20}$/.test(x.id) || !/^\d{4}-\d\d-\d\d$/.test(x.date) ||
          typeof x.name!=='string' || c.callResolved[x.id] || hasManual(x)) continue;
      if (x.unknown && String(dayInfo[x.date]?.memo||'').includes(x.name)) continue;
      const i=c.callRows.findIndex(y=>y.id===x.id);
      if (i<0) { c.callRows.push(x); changed=true; }
      else if (JSON.stringify(c.callRows[i])!==JSON.stringify(x)) { c.callRows[i]=x; changed=true; }
      // 音声カウントも通常の履歴へ。編集中のセットは次回受信時に追加する。
      if (!x.unknown && typeof x.warm==='boolean' &&
          !logs.some(l=>l.id===editId && l.date===x.date && l.exId===callMatch(x)?.id) &&
          recordReceived(x)) changed=true;
    }
    if (changed) {
      persist(); queueBrain('call');
      if (tab==='log') renderLog(true);
      else if (tab==='history') renderHistory();
      else if (tab==='stats' && !document.querySelector('#view input:focus')) renderStats();
    }
  }
  function callCard() {
    const c=coach(), rows=c.callRows.filter(x=>!c.callResolved[x.id]&&!hasManual(x));
    const latest=logs.filter(l=>l.callImport).map(l=>l.date).sort().at(-1);
    const count=logs.filter(l=>l.callImport && l.date===latest).reduce((n,l)=>n+l.sets.length+(l.warm||[]).length,0);
    const saved=count && latest!==todayStr() && C.dayDiff(latest,todayStr())<=1 ? '<p class="cc-why">通話から自動記録　'+esc(latest)+'・'+count+'セット（アップ含む）<br>訂正は「履歴」で種目をタップ</p>' : '';
    if (!rows.length) return saved;
    return saved+'<details class="cc-imp" style="display:block"><summary>通話の未集計分　'+esc(rows.at(-1).date)+' ほか計'+rows.length+'件</summary><p>種目や数値などが不明な分だけ、ここで補えます。</p>'+
      rows.slice().reverse().map(x=>{
        const weight=x.lt==='bw'?'自重':(LT[x.lt]||'')+(x.w==null?'重量不明':fmtW(x.w)+'kg');
        const info=x.unknown?'実施・数値不明':(x.warm==null?'区分不明':x.warm?'アップ':'本番')+' '+weight+' × '+(x.r||'—')+'回';
        return '<div style="margin:14px 0">'+esc(x.date+' '+x.at.slice(11,16)+' '+x.name)+'<br>'+esc(info)+
        '<div class="cc-imp-b"><button data-call="'+x.id+'">確認・訂正</button><button data-ignore="'+x.id+'">除外</button></div></div>';
      }).join('')+'</details>';
  }
  function reviewCall(e) {
    const b=e.target.closest('[data-call],[data-ignore]'); if (!b) return;
    const c=coach(), x=c.callRows.find(y=>y.id===(b.dataset.call||b.dataset.ignore)); if(!x) return;
    if (b.dataset.ignore) {
      if(!confirm(x.name+'を集計から除外して一覧から外しますか？')) return;
      c.callResolved[x.id]='ignored';
    } else {
      if (!callMatch(x)) return toast('種目を登録してから確認してください');
      const v=prompt(x.name+'　重量kg 回数 区分（本番／アップ） 種類（マシン／片手／合計／自重／バー）',
        [x.w??'?',x.r??'?',x.warm==null?'?':x.warm?'アップ':'本番',({machine:'マシン',one:'片手',pair:'合計',bw:'自重',bar:'バー'})[x.lt]||'?'].join(' '));
      if (v==null) return;
      const [w,r,kind,unit,...extra]=v.normalize('NFKC').trim().split(/\s+/);
      const lt=new Map([['マシン','machine'],['片手','one'],['合計','pair'],['自重','bw'],['バー','bar']]).get(unit);
      if (extra.length || !lt || !['本番','アップ'].includes(kind) || (lt==='bw' && +w!==0) ||
          !recordCall({...x,w:+w,r:+r,warm:kind==='アップ',lt})) return toast('入力内容と手入力の重複を確認してください');
    }
    persist(); renderLog(true); sendBrain('manual');
  }
  // v93で端末に保存済みのセットも一度だけ集計。訂正・削除後も解決済みIDは保持する。
  window.addEventListener('load', () => {
    if (settings.coach?.callRows?.length) receiveCalls(settings.coach.callRows.slice());
  });
  function resumeCalls() { if(navigator.onLine && !document.hidden && !authBlocked()) {
    if(bst().sig!==curSig()) sendBrain('resume'); else pullBrain();
  } }
  window.addEventListener('online',resumeCalls);
  document.addEventListener('visibilitychange',resumeCalls);
  setInterval(resumeCalls, 5*60*1000);
  window.addEventListener('storage',e=>{
    if(e.key==='hayato_key' || e.key==='hayato_key_bad') {
      if(!authBlocked() && keyOf()) queueBrain('changed');
      refreshBrainUi();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && bst().sig !== curSig()) sendBrain('close'); });
  window.addEventListener('load', () => setTimeout(resumeCalls, 4500));
  function signature(j) {
    let h=2166136261;
    for(let i=0;i<j.length;i++) h=Math.imul(h^j.charCodeAt(i),16777619);
    return j.length+':'+(h>>>0);
  }
  function curSig() { const body = {}; for (const k of HS_KEYS) { const v = LS.get(k); if (v) body[k] = v; } const j = JSON.stringify(body); return signature(j); }
  const ago = iso => { if (!iso) return '—'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'たった今' : m < 60 ? m + '分前' : m < 1440 ? Math.round(m / 60) + '時間前' : Math.round(m / 1440) + '日前'; };
  function syncAudit(pc) {
    if(!pc || !pc.summaryAt) return '';
    const n=logs.reduce((a,l)=>a+l.sets.length+(l.warm||[]).length,0);
    const gap=Number(pc.sets)-n;
    if(gap>0)return 'PCに '+gap+' セット多くあります。同期と履歴を確認';
    if(gap<0)return '端末に '+(-gap)+' セット多くあります。PCの反映待ち';
    if(pc.lastDate && !logs.some(l=>l.date===pc.lastDate))return 'PCの最終日と端末の履歴を確認';
    return '';
  }
  function brainLine() {
    const b = bst(), pend = b.sig !== curSig();
    if(authBlocked()) return '<span class="dot e"></span>この端末の合言葉を確認する ›';
    if (!keyOf()) return '<span class="dot w"></span>ももの合言葉を設定する ›';
    if (!b.okAt && !b.err && !b.sending) return '<span class="dot w"></span>第2の脳との同期を待っています ›';
    if (b.sending && Date.now()-Date.parse(b.sending)<60000) return '<span class="dot s"></span>第2の脳へ送っています…';
    if (b.err && (!b.okAt || b.errAt > b.okAt)) return `<span class="dot e"></span>第2の脳：${esc(b.err)}（${ago(b.errAt)}）${pend ? '・未送信あり' : ''} ›`;
    if(!pend && syncAudit(b.pc))return '<span class="dot w"></span>'+esc(syncAudit(b.pc))+' ›';
    return `<span class="dot ${pend ? 'w' : 'o'}"></span>第2の脳へ ${b.okAt ? ago(b.okAt) + 'に送信済み' : 'まだ送っていません'}${pend ? '・未送信あり（自動で送ります）' : ''} ›`;
  }
  function refreshBrainUi() { const h = $('#ccHome .cc-sync'); if (h) h.innerHTML = brainLine(); const s = $('#ccSyncCard'); if (s) s.outerHTML = syncCard(); wireSync(); }
  function syncCard() {
    const b = bst(), meta = (typeof syncMeta === 'function') ? syncMeta() : {}, pc = b.pc || {};
    const row = (k, v) => `<div class="sc-r"><span>${k}</span><b>${v}</b></div>`;
    const c = coach();
    return `<section class="cc-home sc" id="ccSyncCard"><div class="cc-eyebrow">第2の脳との同期</div>
      ${row('この端末に保存', '記録した瞬間（オフラインでも消えない）')}
      ${row('クラウドに保存', meta.lastPush ? ago(meta.lastPush) : '—')}
      ${row('第2の脳へ送信', b.okAt ? ago(b.okAt) + '（' + new Date(b.okAt).toLocaleString('ja-JP') + '）' : 'まだ')}
      ${row('未送信', b.sig !== curSig() ? (authBlocked()?'合言葉の確認待ち':b.err?'保留中':'あり（自動で送ります）') : 'なし')}
      ${row('PCで反映', pc.summaryAt ? ago(pc.summaryAt) + '・最新の記録 ' + esc(pc.lastDate || '—') : '—')}
      ${pc.summaryAt ? row('履歴の照合',esc(syncAudit(pc)||'PCと端末のセット数が一致')) : ''}
      ${row('最終受信確認',b.pcAt?ago(b.pcAt):'未確認')}
      ${row('最新カルテ', pc.cardAt ? ago(pc.cardAt) : '—')}
      ${b.err ? row('最後のエラー', esc(b.err) + '（' + ago(b.errAt) + '）') : ''}
      <div class="sc-b"><button data-sc="send" class="gold">今すぐ送る</button><button data-sc="key">合言葉を入れ直す</button></div>
      <div class="cc-eyebrow" style="margin-top:14px">ChatGPTで決めたメニュー</div>
      <div class="sc-note">ChatGPTで「ATLAS採用」と送ると、1時間ほどでここに届きます（本人の発言だけ・AIの提案は入りません）。すぐ使う時は下に貼り付け。</div>
      ${(c.plans || []).slice(-5).reverse().map(p => `<div class="sc-r"><span>${esc(p.date || '日付なし')} ${esc(p.part || '')}</span><b>${(p.items || []).length}種目・${p.used ? '使用済み' : '次に使う'}</b></div>`).join('') || '<div class="sc-note">まだありません</div>'}
      <textarea id="scPlan" rows="4" placeholder="ATLAS採用&#10;部位：背中&#10;ラットプルダウン 66kg 8-10回 3セット"></textarea>
      <div class="sc-b"><button data-sc="plan">貼ったメニューを取り込む</button></div>
      ${(c.policies || []).length ? `<div class="cc-eyebrow" style="margin-top:14px">本人が決めた方針</div>${c.policies.slice(-5).map(p => `<div class="sc-note">・${esc(p.text || p)}</div>`).join('')}` : ''}
    </section>`;
  }
  function wireSync() {
    const el = $('#ccSyncCard'); if (!el || el._w) return; el._w = 1;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-sc]'); if (!b) return;
      if (b.dataset.sc === 'send') { if(authBlocked() || !keyOf()) return sheetKey(); sendBrain('manual'); toast('送っています'); }
      if (b.dataset.sc === 'key') sheetKey();
      if (b.dataset.sc === 'plan') {
        const t = $('#scPlan').value; const p = C.parsePlan(t, new Date().getFullYear());
        if (!p.items.length && !p.policies.length) return toast('種目の行が読めませんでした（例：ラットプルダウン 66kg 8-10回 3セット）');
        const c = coach(); const id = 'P' + Date.now().toString(36);
        if (p.items.length) c.plans.push({ id, date: p.date, part: p.part, items: p.items, source: '貼り付け', decidedAt: nowIso(), used: false });
        for (const x of p.policies) c.policies.push({ text: x, at: nowIso(), from: '貼り付け' });
        persist(); toast(`取り込みました（${p.items.length}種目${p.policies.length ? '・方針' + p.policies.length : ''}）`); render();
      }
    });
  }
  function sheetKey() {
    if(document.getElementById('kIn'))return;
    const host = document.createElement('div'); host.className = 'ct-sheet show cfgsheet';
    host.innerHTML = `<div class="ct-sh"><div class="ct-sh-h">ももの合言葉</div><div class="sc-note">ももの画面で使っている合言葉と同じ物（半角）。この端末の中だけに覚えます。</div><input id="kIn" aria-label="ももの合言葉" type="password" autocomplete="off"><div class="sc-note" role="status"></div><div class="ct-sh-b"><button data-x="no">やめる</button><button data-x="ok" class="gold">保存</button></div></div>`;
    document.body.appendChild(host);
    const yes=host.querySelector('[data-x="ok"]');
    yes.textContent='確認して保存';
    host.addEventListener('click',e=>{
      const b=e.target.closest('[data-x]');
      if(b===yes) verifyKey(host,b);
      else if(b || e.target===host) host.remove();
    });
    host.querySelector('#kIn').onkeydown=e=>{if(e.key==='Enter') yes.click();};

  }

  /* ================= 12/19 の肩トレ（本人がChatGPTに報告した実績）の取り込み =================
     本人が押した時だけ。同じ日・同じ種目に記録があれば入れない（重複しない）。分からない数字は入れない。 */
  const IMP_ID = 'imp20261219';
  function importCard() {
    const c = coach(); if (c.imported && c.imported[IMP_ID]) return '';
    if (todayStr() > '2027-01-31') return '';
    return `<div class="cc-imp"><div><b>12/19の肩トレ</b>（ChatGPTに報告した分）をATLASの記録に入れますか？<br><small>サイドレイズ・ダンベルシュラッグ・ケーブルサイドレイズ。重さの分からないリバースペックフライ・ダンベルショルダープレスは「やった」とメモだけ。同じ日にもう記録がある種目は入れません。</small></div><div class="cc-imp-b"><button data-imp="yes" class="gold">入れる</button><button data-imp="no">入れない</button></div></div>`;
  }
  function runImport1219(ans) {
    const c = coach(); c.imported = c.imported || {};
    if (ans === 'no') { c.imported[IMP_ID] = 'skip'; persist(); renderLog(true); return; }
    const D = '2026-12-19', out = [];
    const shoRt = (routines || []).find(r => r.name === '肩' && /split/.test(r.id)) || (routines || []).find(r => r.name === '肩');
    const add = (name, muscle, data, cfg) => {
      const exId = (exercises.find(e => e.name === name) || {}).id || ensureEx(name, muscle);
      if (logs.some(l => l.date === D && l.exId === exId && ((l.sets || []).length || (l.warm || []).length))) { out.push(name + '＝もう記録あり（入れない）'); return; }
      logs.push(Object.assign({ id: uid(), date: D, exId, at: D + 'T12:00:00.000Z', sid: 'S20261219-imp', warm: [] }, shoRt ? { rtId: shoRt.id } : {}, data));
      if (cfg && !c.cfg[exId]) c.cfg[exId] = cfg;
      out.push(name + '＝入れた');
    };
    add('サイドレイズ', '肩', { lt: 'one', warm: [{ w: 5, r: 20 }], sets: [{ w: 10, r: 10, rir: 0 }, { w: 8, r: 12, rir: 0 }] }, { repMin: 10, repMax: 15, sets: 3 });
    add('ダンベルシュラッグ', '肩', { lt: 'one', form: 'トップで2秒停止', note: 'ゆっくり下ろす。握力には余裕があり、僧帽筋が先に限界。次回目標 20kg×12回×3セット', sets: [{ w: 24, r: 8 }, { w: 20, r: 10 }, { w: 20, r: 10 }] }, { repMin: 8, repMax: 12, sets: 3, form: 'トップで2秒停止', tempo: '下ろしはゆっくり', lt: 'one' });
    add('ケーブルサイドレイズ', '肩', { lt: 'machine', note: 'ゆっくりした動作。次回目標 2.3kg×10回×2セット', sets: [{ w: 2.3, r: 7 }, { w: 2.3, r: 7 }] }, { repMin: 7, repMax: 10, sets: 2, tempo: 'ゆっくり' });
    // 本人が決めた次回の目標（次の肩の日に使う。ほかの種目はいつも通り）
    if (!c.plans.some(p => p.id === 'P20261219-sho')) c.plans.push({ id: 'P20261219-sho', date: null, part: '肩', mode: 'targets', items: [{ name: 'ダンベルシュラッグ', w: 20, lt: 'one', repMin: 12, repMax: 12, sets: 3, note: 'トップで2秒停止・ゆっくり下ろす' }, { name: 'ケーブルサイドレイズ', w: 2.3, repMin: 10, repMax: 10, sets: 2, note: 'ゆっくり' }], source: '12/19 本人の次回目標', decidedAt: '2026-12-19T21:00:00+09:00', used: false });
    const di = dayInfo[D] || (dayInfo[D] = {}); const memo = 'リバースペックフライ・ダンベルショルダープレスも実施（重さ・回数・セット数は未確認）';
    if (!String(di.memo || '').includes('リバースペックフライ')) di.memo = (di.memo ? di.memo + '\n' : '') + memo;
    c.imported[IMP_ID] = nowIso();
    persist(); sendBrain('manual');
    toast(out.join('／')); renderLog(true);
  }

  /* ================= 今のATLASの画面に差し込む ================= */
  const _renderLog = renderLog;
  renderLog = function (k) {
    const oldManual=document.querySelector('#view .ar-manual');
    if(oldManual && !oldManual.querySelector("#cancelEdit")) manualOpen=oldManual.open;
    _renderLog(k);
    try {
      if (workDate !== todayStr()) return;
      const v = document.getElementById('view'); const fi = v.querySelector('.fade-in') || v;
      const old = v.querySelector('#ccHome'); if (old) old.remove();
      fi.insertAdjacentHTML('afterbegin', homeCard()); wireHome(v);
      const bar=fi.querySelector('.datebar'), end=fi.querySelector('#todayList');
      if(bar && end && bar.parentNode===fi && end.parentNode===fi && fi.querySelector('#ccHome') && !wkActiveNow()) {
        const box=document.createElement('details');
        box.className='ar-more ar-manual';
        box.innerHTML='<summary>手入力・日付の変更<span>＋</span></summary>';
        box.open=!!(manualOpen || editId || wkActiveNow());
        box.ontoggle=()=>{ if(box.isConnected && !editId && !wkActiveNow()) manualOpen=box.open; };
        bar.before(box);
        while(box.nextSibling) {
          const node=box.nextSibling;
          box.append(node);
          if(node===end) break;
        }
      }
      v.querySelector('#ccHome')?.addEventListener('click',reviewCall);
    } catch (e) { console.warn('[coach] home', e); }
  };
  const _renderMore = renderMore;
  renderMore = function () {
    _renderMore();
    try { const v = document.getElementById('view'); const fi = v.querySelector('.fade-in') || v; fi.insertAdjacentHTML('afterbegin', `<details class="ar-more ar-settings"${bst().err?' open':''}><summary>同期・メニューの取り込み<span>＋</span></summary>${syncCard()}</details>`); wireSync(); } catch (e) { console.warn('[coach] sync', e); }
  };
  if (typeof renderStats === 'function') {
    const _renderStats = renderStats;
    renderStats = function () { _renderStats(); try { if (window.COACH_STATS) window.COACH_STATS(document.getElementById('view')); } catch (e) { console.warn('[coach] stats', e); } };
  }
  // ヘッダーの「終了」も、コーチのトレーニング中ならコーチの終了（保存＋第2の脳へ送る）に
  if (typeof endWorkout === 'function') {
    const _endWorkout = endWorkout;
    endWorkout = function () { if (settings.coach && settings.coach.active) return finishSession(false); return _endWorkout(); };
    const we = document.getElementById('wkbEnd'); if (we) we.onclick = () => endWorkout();
  }
  // 途中のトレーニングがあれば、開いた時に戻す（画面を閉じても・電池が切れても続きから）
  window.addEventListener('load', () => setTimeout(() => { const a = settings.coach && settings.coach.active; if (a && Date.now() - a.startedAt < 12 * 3600e3) { if (tab === 'log') renderLog(); } }, 300));
  window.ATLAS_COACH = { coach, startSession, openTraining, recordSet, finishSession, sendBrain, pullBrain, voiceCmd, menuFor, bst, undo, startRest };
})();

/* ATLAS AI PERSONAL COACH — 成長の分析（分析タブの一番上）。計算は coach-core.js。AIは使わない。
   ・種目や条件（フォーム条件・重さの種類）が違う記録は混ぜない：グラフは「いま選んでいる種目」の「いちばん新しい条件」だけ。 */
(function () {
  'use strict';
  const C = window.COACH; if (!C) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PER = [[7, '7日'], [30, '30日'], [90, '90日'], [182, '半年'], [365, '1年'], [0, '全期間']];
  let per = 90, exSel = null;
  const r1 = v => Math.round(v * 10) / 10;

  function line(pts, key, unit, color) {
    if (!pts.length) return '<div class="sc-note">この期間の記録がありません</div>';
    const W = 320, H = 120, P = 26; const vs = pts.map(p => p[key]); const lo = Math.min(...vs), hi = Math.max(...vs); const span = hi - lo || 1;
    const t0 = Date.parse(pts[0].date), t1 = Date.parse(pts[pts.length - 1].date) || t0 + 1; const ts = t1 - t0 || 1;
    const xy = p => [P + (pts.length === 1 ? (W - 2 * P) / 2 : (Date.parse(p.date) - t0) / ts * (W - 2 * P)), H - 18 - (p[key] - lo) / span * (H - 36)];
    const d = pts.map((p, i) => (i ? 'L' : 'M') + xy(p).map(n => n.toFixed(1)).join(',')).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img"><text x="2" y="12" fill="#b0c8bd" font-size="10">${r1(hi)}${unit}</text><text x="2" y="${H - 20}" fill="#b0c8bd" font-size="10">${r1(lo)}${unit}</text>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${pts.map(p => { const [x, y] = xy(p); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${color}"/>`; }).join('')}
      <text x="${P}" y="${H - 3}" fill="#b0c8bd" font-size="10">${pts[0].date.slice(5).replace('-', '/')}</text><text x="${W - P}" y="${H - 3}" fill="#b0c8bd" font-size="10" text-anchor="end">${pts[pts.length - 1].date.slice(5).replace('-', '/')}</text></svg>`;
  }
  function bars(rows, focus) {
    const mx = Math.max(1, ...rows.map(r => r[1]));
    return `<div class="cs-bars">${rows.map(r => `<div class="cs-bar"><span>${esc(r[0])}</span><i class="${focus && focus.includes(r[0]) ? 'f' : ''}" style="width:${Math.max(2, r[1] / mx * 100)}%"></i><b>${r1(r[1])}</b></div>`).join('')}</div>`;
  }
  function html() {
    const today = todayStr(); const from = per ? C.addDays(today, -per + 1) : '0000';
    const exMap = Object.fromEntries(exercises.map(e => [e.id, e]));
    const coach = settings.coach || {}; const focus = (coach.focus && coach.focus.length) ? coach.focus : C.DEFAULT_FOCUS;
    const inP = logs.filter(l => l.date >= from && l.date <= today && C.workSets(l).length);
    const used = [...new Set(inP.map(l => l.exId))].filter(id => exMap[id]);
    const lastOf = id => inP.filter(l => l.exId === id).map(l => l.date).sort().pop() || '';
    used.sort((a, b) => lastOf(b).localeCompare(lastOf(a)));
    if (!exSel || !used.includes(exSel)) exSel = used[0] || null;
    let chart = '<div class="sc-note">この期間の記録がありません</div>';
    if (exSel) {
      const all = C.series(logs, exSel).filter(d => d.date >= from);
      const cond = all.length ? all[all.length - 1].cond : '';
      const s = all.filter(d => d.cond === cond); const mixed = all.length !== s.length;
      const last=s.at(-1);
      const result=last ? `<div class="ar-numbers">
        ${[['最高重量',last.topW,'kg'],['最大回数',last.maxR,'回'],['総負荷量',last.vol,'kg'],['推定1RM',last.e1,'kg']].map(([label,value,unit])=>`<div>${label}<b>${r1(value).toLocaleString()}<small> ${unit}</small></b></div>`).join('')}
        </div><div class="ar-caption">${esc(last.date.replaceAll('-','/'))} の記録${s.length===1?' ・ 同じ条件で2回記録するとグラフを表示':''}</div>` : '';
      chart = result + `${mixed ? '<div class="sc-note">フォーム条件・重さの種類が違う記録は、このグラフに入れていません</div>' : ''}
        ${s.length>1?`<div class="cs-g"><h4>推定1RM（1回だけ挙げられる重さの目安）</h4>${line(s, 'e1', 'kg', '#c9a24b')}</div>
        <div class="cs-g"><h4>最高重量</h4>${line(s, 'topW', 'kg', '#f3f5f2')}</div>
        <div class="cs-g"><h4>最大回数</h4>${line(s, 'maxR', '回', '#7fb2ff')}</div>
        <div class="cs-g"><h4>総負荷量（重さ×回数）</h4>${line(s, 'vol', 'kg', '#3fbf82')}</div>` : ''}`;
    }
    // 週ごとの回数
    const wk = {}; for (const d of new Set(inP.map(l => l.date))) { const w = weekStartStr(d); wk[w] = (wk[w] || 0) + 1; }
    const wkRows = Object.keys(wk).sort().slice(-12).map(w => [w.slice(5).replace('-', '/') + '〜', wk[w]]);
    // 部位・重点部位の週あたりセット数
    const days = per || Math.max(7, C.dayDiff(logs.map(l => l.date).sort()[0] || today, today) + 1);
    const W = C.weekly(logs, exMap, today, days); const k = 7 / days;
    const musRows = Object.entries(W.sets).sort((a, b) => b[1] - a[1]).map(([m, n]) => [m, n * k]);
    const tgRows = focus.map(f => [f, (W.targets[f] || 0) * k]);
    // 自己ベスト・最終日・前月比・停滞
    const prs = exercises.map(e => { const s = C.series(logs, e.id); if (!s.length) return null; const b = s.reduce((a, d) => d.e1 > a.e1 ? d : a, s[0]); return { n: e.name, e1: b.e1, d: b.date }; }).filter(Boolean).sort((a, b) => b.e1 - a.e1).slice(0, 10);
    const lbp = C.lastByPart(logs, exMap, Object.fromEntries((routines || []).map(r => [r.id, r.name])));
    const ym = today.slice(0, 7), pm = C.addDays(ym + '-01', -1).slice(0, 7);
    const mon = m => { const ls = logs.filter(l => l.date.slice(0, 7) === m && C.workSets(l).length); return { days: new Set(ls.map(l => l.date)).size, sets: ls.reduce((a, l) => a + C.workSets(l).length, 0), vol: ls.reduce((a, l) => a + C.volume(l, { lt: l.lt || C.loadTypeOf(exMap[l.exId]) }), 0) }; };
    const M = mon(ym), P = mon(pm); const diff = (a, b) => b ? `<span class="${a >= b ? 'cs-up' : 'cs-dn'}">${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)}%</span>` : '';
    const st = C.stalls(logs, exMap, today);
    return `<section class="cc-home" id="ccStats"><div class="cc-eyebrow">種目別の分析</div>
      <div class="cs-per">${PER.map(([d, l]) => `<button data-per="${d}" class="${per === d ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select class="cs-sel" id="csEx" aria-label="分析する種目">${used.map(id => `<option value="${id}"${id === exSel ? ' selected' : ''}>${esc(exMap[id].name)}</option>`).join('')}</select>
      ${chart}
      <div class="cs-g"><h4>週ごとのトレーニング回数</h4>${wkRows.length ? bars(wkRows) : '<div class="sc-note">なし</div>'}</div>
      <div class="cs-g"><h4>部位別 1週あたりのセット数（この期間の平均）</h4>${musRows.length ? bars(musRows) : '<div class="sc-note">なし</div>'}</div>
      <div class="cs-g"><h4>重点部位 1週あたりのセット数（金色）</h4>${bars(tgRows, focus)}</div>
      <div class="cs-g"><h4>今月と先月</h4><table class="cs-t"><tr><td>トレーニング日数</td><td>${M.days}日（先月 ${P.days}日）${diff(M.days, P.days)}</td></tr><tr><td>本番セット</td><td>${M.sets}（先月 ${P.sets}）${diff(M.sets, P.sets)}</td></tr><tr><td>総負荷量</td><td>${M.vol.toLocaleString()}（先月 ${P.vol.toLocaleString()}）${diff(M.vol, P.vol)}</td></tr></table></div>
      <div class="cs-g"><h4>部位ごとの最後のトレーニング</h4><table class="cs-t">${C.PARTS.map(p => `<tr><td>${p}</td><td>${lbp[p] ? lbp[p].slice(5).replace('-', '/') + '（' + C.dayDiff(lbp[p], today) + '日前）' : '—'}</td></tr>`).join('')}</table></div>
      <div class="cs-g"><h4>停滞している種目（直近3回が前の最高を超えていない）</h4>${st.length ? `<table class="cs-t">${st.map(s => `<tr><td>${esc(s.name)}</td><td>最高 ${r1(s.best)}kg（${(s.since || '').slice(5).replace('-', '/')}）→ 直近 ${r1(s.recent)}kg</td></tr>`).join('')}</table>` : '<div class="sc-note">なし（60日に4回以上やった種目で判定）</div>'}</div>
      <div class="cs-g"><h4>自己ベスト（推定1RMの上位10）</h4><table class="cs-t">${prs.map(p => `<tr><td>${esc(p.n)}</td><td>${r1(p.e1)}kg（${p.d.slice(2).replace(/-/g, '/')}）</td></tr>`).join('')}</table></div>
    </section>`;
  }
  window.COACH_STATS = function (v) {
    const fi = v.querySelector('.fade-in') || v; const old = v.querySelector('#ccStats'); if (old) old.remove();
    if(window.AtlasInsights && !fi.querySelector('.v6-week')) {
      fi.insertAdjacentHTML('afterbegin', AtlasInsights.report(todayStr())+AtlasInsights.recovery(todayStr()));
    }
    const map=fi.querySelector('.v6-map');
    if(map)map.insertAdjacentHTML('afterend',html());else fi.insertAdjacentHTML('afterbegin', html());
    const el = v.querySelector('#ccStats');
    el.addEventListener('click', e => { const b = e.target.closest('[data-per]'); if (!b) return; per = +b.dataset.per; window.COACH_STATS(v); });
    el.querySelector('#csEx').addEventListener('change', e => { exSel = e.target.value; window.COACH_STATS(v); });
  };
})();

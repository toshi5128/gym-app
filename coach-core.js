/* ATLAS AI PERSONAL COACH — 計算の中心（2026-12-19〜）
   AIを使わず、プログラムだけで「次の重さ・回数」「今日のメニュー」「停滞」「週の量」を出す。
   ・ブラウザ（index.html の後に読む＝グローバル COACH）と、PC（node coach-cli.js＝第2の脳への書き出し）で同じ1ファイルを使う。
     計算を2か所に書かない（PCとスマホで答えが食い違わないように）。
   ・記録の形は今のATLASのまま：logs=[{id,date,exId,sets:[{w,r,rir?,bw?}],warm:[{w,r}],rtId,at}]
     コーチで足した物（無くても動く）：entry.sid(トレーニングID) entry.form(フォーム条件) entry.lt(重さの種類) entry.note
     set.side('L'|'R') set.pain(true) set.fb(true=フォームが崩れた) set.t(記録した時刻) set.rest(実際の休憩秒)
   ・ウォームアップは entry.warm に入れる（今のアプリと同じ）＝重さを上げる判定・自己ベスト・総負荷に入れない。
*/
(function (root) {
  'use strict';
  const PARTS = ['胸', '背中', '肩', '脚'];                       // 4分割の順番
  const PART_MUSCLE = { '胸': '胸', '背中': '背中', '肩': '肩', '脚': '脚', '足': '脚', '臀筋':'脚', 'お尻':'脚' };
  const ORIGINAL_FOCUS = ['僧帽筋中部', '僧帽筋上部', '広背筋', '三角筋中部', '三角筋後部'];
  const DEFAULT_FOCUS = ORIGINAL_FOCUS.concat(['大胸筋上部','脚','臀筋']);
  function focusOf(coach) {
    const custom=coach?.focus;
    if(!Array.isArray(custom)||!custom.length)return DEFAULT_FOCUS.slice();
    // 旧標準の5部位を保存した端末は自動移行。個別に変更された設定は維持。
    return ORIGINAL_FOCUS.every(t=>custom.includes(t)) ? [...new Set([...custom,...DEFAULT_FOCUS])] : [...new Set(custom)];
  }
  function withGroups(targets) {
    const t=new Set(targets);
    if(targets.some(x=>['大腿四頭筋','ハムストリング','内転筋'].includes(x))) t.add('脚');
    if(targets.some(x=>['大臀筋','中臀筋','小臀筋','大殿筋','中殿筋','小殿筋'].includes(x))) t.add('臀筋');
    return [...t];
  }
  function isCalf(e,coach){
    const calf=x=>/カーフ|ふくらはぎ|腓腹筋|ヒラメ筋|下腿三頭筋|かかと上げ|踵上げ|calf|calves/i.test(String(x||'').normalize('NFKC'));
    return calf(e?.name)||calf(e?.muscle)||!!coach?.cfg?.[e?.id]?.targets?.some(calf);
  }
  // 案に出さない種目：カーフと、本人が痛みなどでやらない種目（coach.ng＝名前の一部。記録・過去の数字はそのまま残す）
  const NG_DEFAULT=['スクワット'];                                    // 2026-12-31 本人「股関節が痛くなるからやらない」
  function isNg(e,coach){ return isCalf(e,coach)||(coach?.ng||[]).some(x=>x&&String(e?.name||'').normalize('NFKC').includes(x)); }
  function exerciseTargets(e,coach){
    if(isCalf(e,coach))return ['ふくらはぎ'];
    const own=coach?.cfg?.[e?.id]?.targets;
    return own?.length ? withGroups(own) : targetsOf(e?.name,e?.muscle);
  }
  const EFFORT = [                                                 // 余力（任意）。rir＝あと何回できたか
    { k: 'easy', label: 'まだ余裕あり', rir: 3 },
    { k: 'r2', label: 'あと2回', rir: 2 },
    { k: 'r1', label: 'あと1回', rir: 1 },
    { k: 'fail', label: '限界', rir: 0 },
    { k: 'form', label: 'フォームが崩れた', fb: true },
    { k: 'pain', label: '痛みあり', pain: true },
  ];
  const LOAD_TYPES = { one: '片手', pair: '両手合計', machine: 'マシン表示', bar: 'バーベル', bw: '自重' };

  const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
  const r2 = v => Math.round(v * 100) / 100;
  function e1rm(w, r) { w = +w || 0; r = +r || 0; return r > 0 ? w * (1 + r / 30) : 0; }   // Epley（アプリと同じ式）
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00') - Date.parse(a + 'T00:00:00')) / 864e5); }
  function addDays(d, n) { const t = new Date(Date.parse(d + 'T00:00:00') + n * 864e5); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }

  /* ---------- 種目の性格（名前から推定。設定で上書きできる） ---------- */
  function targetsOf(name, muscle) {
    const n = (name || '').normalize('NFKC').replace(/ナロー/g,''), t = [];
    if(isCalf({name,muscle}))return ['ふくらはぎ'];
    if (/シュラッグ/.test(n)) t.push('僧帽筋上部');
    if (/アップライト/.test(n)) t.push('三角筋中部', '僧帽筋上部');
    if (/ロウ|ロー|ローイング|Tバー|シール/.test(n.replace(/プルオーバー/g,'')) && !/アップライト/.test(n)) t.push('僧帽筋中部', '広背筋');
    if (/ラットプル|懸垂|チンニング|プルオーバー|プルダウン/.test(n)) t.push('広背筋');
    if (/デッドリフト/.test(n) && !/ルーマニアン/.test(n)) t.push('脊柱起立筋', '僧帽筋中部');
    if (/サイドレイズ|ラテラルレイズ/.test(n)) t.push('三角筋中部');
    if (muscle === '肩' && /リア|リバースペック|フェイスプル/.test(n)) t.push('三角筋後部');
    if (/ショルダープレス|オーバーヘッド/.test(n)) t.push('三角筋前部', '三角筋中部');
    if (/ベンチ|チェスト|プレス|ディップス|フライ|ペック/.test(n) && muscle === '胸') t.push('大胸筋');
    if(muscle==='胸' && /インクライン|大胸筋上部|上部チェスト/.test(n) && !/デクライン/.test(n)) t.push('大胸筋上部');
    if(muscle==='脚'||muscle==='足'||muscle==='臀筋'||muscle==='お尻') {
      if(/アブダク|外転/.test(n)) t.push('中臀筋');
      else if(/アダク|内転/.test(n)) t.push('内転筋');
      else if(/ヒップスラスト|グルート|ヒップリフト|ヒップエクステンション|キックバック/.test(n)) t.push('大臀筋');
      else if(/ルーマニアン|スティッフ|デッドリフト/.test(n)) t.push('ハムストリング','大臀筋');
      else if(/スクワット|ランジ|レッグプレス|ステップアップ/.test(n)) t.push('大腿四頭筋','大臀筋');
      else if(/レッグカール/.test(n)) t.push('ハムストリング');
      else if(/レッグエクステンション/.test(n)) t.push('大腿四頭筋');
      else t.push(muscle==='足'?'脚':muscle==='お尻'?'臀筋':muscle);
    }
    if (!t.length && muscle) t.push(muscle);
    return withGroups(t);
  }
  const HEAVY = /ベンチプレス$|^スクワット|^デッドリフト|ハックスクワット|レッグプレス$|Tバーロー|ベントオーバーロウ$/;
  const COMPOUND = /ベンチ|スクワット|デッド|プレス|ロウ|ロー|ローイング|懸垂|チンニング|ディップス|ラットプル|プルダウン|シュラッグ|ランジ|ブルガリアン/;
  const ISO = /カール|レイズ|フライ|エクステンション|プッシュダウン|キック|プルオーバー|ペック|アブダクター|リア/;
  function kindOf(ex) {
    const n = (ex && ex.name) || '';
    if (/ケーブル/.test(n) && /レイズ|リア|フライ/.test(n)) return 'light';
    if (ISO.test(n) && !/アップライト/.test(n)) return 'iso';
    if (HEAVY.test(n)) return 'heavy';
    if (COMPOUND.test(n)) return 'compound';
    return (ex && (ex.muscle === '腕' || ex.muscle === '腹')) ? 'iso' : 'compound';
  }
  const KIND_DEF = {
    heavy: { repMin: 6, repMax: 10, sets: 3, rest: 180 },
    compound: { repMin: 8, repMax: 12, sets: 3, rest: 120 },
    iso: { repMin: 10, repMax: 15, sets: 3, rest: 90 },
    light: { repMin: 12, repMax: 20, sets: 2, rest: 60 },
  };
  function loadTypeOf(ex) {
    const n = (ex && ex.name) || '';
    if (/ワンハンドレッグプレス|片脚レッグプレス|ワンレッグプレス/.test(n)) return 'machine';
    if (/ダンベル|ワンハンド|片手/.test(n) || (/サイドレイズ|シュラッグ|リアレイズ/.test(n) && !/ケーブル|マシン|スミス/.test(n))) return 'one';
    if (/マシン|ケーブル|プルダウン|ラットプル|ローイング|レッグプレス|カール|エクステンション|ペック|アブダクター|チェスト|プッシュダウン/.test(n) && !/スミス/.test(n)) return 'machine';
    if (/懸垂|チンニング|ディップス$|腹筋|コロコロ/.test(n)) return 'bw';
    return 'bar';
  }
  function uniOf(ex) { return /ワンハンド|片手|ブルガリアン|ワンレッグ|片脚/.test((ex && ex.name) || ''); }

  // その種目の過去の重さから「使える最小の刻み」を推定（ダンベル2kg・マシン2.3kg など）。無ければ既定
  function inferInc(logs, exId, lt) {
    // マシンはジムごとに刻みが違う。最近60日に3種類以上の重さがあれば、そこだけで見る（2026-12-31 レッグプレスは9kg刻みなのに、前のジムの記録で5kgと出ていた）
    const mine = logs.filter(l => l.exId === exId), last = mine.reduce((m, l) => l.date > m ? l.date : m, '');
    const omosa = L => { const o = new Set(); for (const l of L) for (const s of (l.sets || []).concat(l.warm || [])) { const w = num(s.w); if (w > 0) o.add(w); } return o; };
    const chikai = lt === 'machine' && last ? omosa(mine.filter(l => dayDiff(l.date, last) <= 60)) : new Set();
    const ws = chikai.size >= 3 ? chikai : omosa(mine);
    const a = [...ws].sort((x, y) => x - y); let m = Infinity;
    for (let i = 1; i < a.length; i++) { const d = r2(a[i] - a[i - 1]); if (d >= 0.5 && d < m) m = d; }
    const def = lt === 'one' ? 2 : lt === 'machine' ? 2.5 : 2.5;
    return (m !== Infinity && m <= 10) ? Math.min(m, lt === 'bar' ? 5 : 10) : def;
  }

  /* 種目ごとの設定＝既定 ← 名前からの推定 ← 本人の設定（coach.cfg[exId]） */
  function cfgFor(ex, coach, logs) {
    const k = kindOf(ex), d = KIND_DEF[k], lt = loadTypeOf(ex);
    const own = (coach && coach.cfg && ex && coach.cfg[ex.id]) || {};
    const c = Object.assign({ kind: k, repMin: d.repMin, repMax: d.repMax, sets: d.sets, rest: d.rest, lt, uni: uniOf(ex), form: '', tempo: '', cue: '' }, own);
    if (c.inc == null) c.inc = inferInc(logs || [], ex && ex.id, c.lt);
    c.targets = exerciseTargets(ex,coach);
    return c;
  }

  /* ---------- 1回分（その日のその種目）の読み方 ---------- */
  // 左右別のセットは「L→R」で1セット。判定は弱い側（少ない回数）で見る
  function pairSets(sets) {
    const out = []; const a = sets || [];
    for (let i = 0; i < a.length; i++) {
      const s = a[i];
      if (s.side === 'L' && a[i + 1] && a[i + 1].side === 'R') { const t = a[i + 1]; out.push({ w: Math.min(+s.w || 0, +t.w || 0), r: Math.min(+s.r || 0, +t.r || 0), rir: minN(s.rir, t.rir), pain: s.pain || t.pain, fb: s.fb || t.fb, both: [s, t] }); i++; }
      else out.push(s);
    }
    return out;
  }
  function minN(a, b) { if (a == null) return b; if (b == null) return a; return Math.min(a, b); }
  function workSets(entry) { return pairSets((entry && entry.sets) || []).filter(s => num(s.r) > 0); }
  function volFactor(entry, cfg) { return (entry && entry.lt || cfg && cfg.lt) === 'one' && !(cfg && cfg.uni) ? 2 : 1; }   // 片手の重さで両手同時＝×2
  function volume(entry, cfg) {
    const f = volFactor(entry, cfg); let v = 0;
    for (const s of (entry && entry.sets) || []) v += (+s.w || 0) * (+s.r || 0) * f;
    return Math.round(v);
  }
  function topOf(entry) { let t = null; for (const s of workSets(entry)) if (!t || +s.w > +t.w || (+s.w === +t.w && +s.r > +t.r)) t = s; return t; }
  function bestE1(entry) { let b = 0; for (const s of workSets(entry)) b = Math.max(b, e1rm(s.w, s.r)); return b; }
  const condOf = (entry, cfg) => ((entry && entry.form) || '') + '|' + ((entry && entry.lt) || (cfg && cfg.lt) || '');

  // 同じ条件（フォーム条件・重さの種類）の前回。条件ちがいは「参考」として別に返す（単純比較しない）
  function lastEntry(logs, exId, before, cfg, form) {
    const want = (form != null ? form : ((cfg && cfg.form) || '')) + '|' + ((cfg && cfg.lt) || '');
    const past = logs.filter(l => l.exId === exId && l.date < before && workSets(l).length).sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
    const same = past.find(l => condOf(l, cfg) === want || (!(l.form) && !(form != null ? form : cfg && cfg.form) && (!l.lt || l.lt === (cfg && cfg.lt))));
    return { same: same || null, other: same ? null : (past[0] || null) };
  }

  /* ---------- ダブルプログレッション（次回の重さと回数） ---------- */
  function judge(entry, cfg) {
    const rng = `${cfg.repMin}〜${cfg.repMax}回`;
    if (!entry) return { kind: 'new', w: null, r: cfg.repMin, sets: cfg.sets, reason: `記録がまだ無い種目。${rng}がきれいに挙がる重さで基準を作る` };
    const ws = workSets(entry); if (!ws.length) return { kind: 'new', w: null, r: cfg.repMin, sets: cfg.sets, reason: '前回の本番セットが無い' };
    // 判定に使う重さ＝いちばんセット数の多い重さ（同数なら重い方）。ピラミッドの1発だけの重さで判定しない
    const cnt = {}; for (const s of ws) { const w = +s.w || 0; cnt[w] = (cnt[w] || 0) + 1; }
    const topW = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || b - a)[0];
    const top = ws.filter(s => (+s.w || 0) === topW);
    const reps = top.map(s => +s.r || 0);
    const pain = ws.some(s => s.pain), fb = top.some(s => s.fb);
    const allMax = reps.length >= Math.min(cfg.sets, 2) && reps.every(r => r >= cfg.repMax);
    const under = reps.filter(r => r < cfg.repMin).length;
    const bwx = ws.some(s => s.bw);
    if (pain) return { kind: 'pain', w: topW, r: cfg.repMin, sets: cfg.sets, reason: '前回「痛みあり」。重さは上げない（痛みが続くなら種目を替えるか休む）' };
    if (bwx) { const r = Math.min(cfg.repMax, Math.max(...reps) + 1); return { kind: 'rep', w: topW, r, sets: cfg.sets, bw: true, reason: '自重は回数を伸ばす' }; }
    if(!fb && !allMax && !bwx && reps.length>=cfg.sets && top.every(s=>s.rir>=3 && s.r>=cfg.repMin)){
      return {kind:'rep',w:topW,r:Math.min(cfg.repMax,Math.min(...reps)+2),sets:cfg.sets,reason:'前回は各セットで3回以上の余裕。重量は保ち、上限まで最大2回追加'};
    }
    if (allMax && !fb) { const w = r2(topW + cfg.inc); return { kind: 'up', w, r: cfg.repMin, sets: cfg.sets, reason: `前回 ${topW}kg で全セット${cfg.repMax}回に到達 → 最小の刻み(+${cfg.inc}kg)で上げる` }; }
    if (allMax && fb) return { kind: 'hold', w: topW, r: cfg.repMax, sets: cfg.sets, reason: '上限回数には届いたがフォームが崩れた → 同じ重さできれいに' };
    if (under >= Math.ceil(reps.length / 2)) {
      const down = r2(Math.max(0, topW - cfg.inc));
      return { kind: 'review', w: topW, alt: down, r: cfg.repMin, sets: cfg.sets, reason: `前回 ${topW}kg で ${reps.join('・')}回＝下限${cfg.repMin}回に届かないセットが多い → 重さ(${down}kg)か目標回数の見直しを` };
    }
    const goal = reps.map(r => Math.min(cfg.repMax, r + 1));
    return { kind: 'hold', w: topW, r: Math.min(...goal), goal, sets: cfg.sets, reason: `前回 ${topW}kg で ${reps.join('・')}回 → 同じ重さで各セット+1回（全セット${cfg.repMax}回で次に増量）` };
  }

  /* ---------- トレーニング中：次のセットの提案（確定はしない） ---------- */
  function nextSet(cfg, done, plannedW) {
    const ws = pairSets(done || []); const s = ws[ws.length - 1];
    if (!s) return { w: plannedW, r: cfg.repMin, note: '' };
    const w = +s.w || 0, r = +s.r || 0;
    if (s.pain) return { w, r: cfg.repMin, note: '痛みあり：重さは上げない。続けるなら軽くするか中止を', warn: true, noUp: true };
    if (s.fb) return { w: r2(Math.max(0, w - cfg.inc)), r: cfg.repMin, note: 'フォームが崩れた：少し軽くしてきれいに' };
    if (r >= cfg.repMax + 2 && (s.rir == null || s.rir >= 2)) return { w: r2(w + cfg.inc), r: cfg.repMin, note: `上限より${r - cfg.repMax}回多い：+${cfg.inc}kg を試す案` };
    if (r < cfg.repMin && (s.rir == null || s.rir <= 1)) return { w: r2(Math.max(0, w - cfg.inc)), r: cfg.repMin, note: `下限${cfg.repMin}回に届かない：-${cfg.inc}kg の案` };
    return { w, r: Math.min(cfg.repMax, Math.max(cfg.repMin, r)), note: '同じ重さで' };
  }

  /* ---------- 自己ベスト ---------- */
  function bestsBefore(logs, exId, date, cond, cfg) {
    let maxW = 0, max1 = 0; const repsAt = {};
    for (const l of logs) {
      if (l.exId !== exId || l.date >= date) continue;
      if (cond != null && condOf(l, cfg) !== cond && (l.form || '') !== '') continue;
      for (const s of workSets(l)) { const w = +s.w || 0, r = +s.r || 0; maxW = Math.max(maxW, w); max1 = Math.max(max1, e1rm(w, r)); repsAt[w] = Math.max(repsAt[w] || 0, r); }
    }
    return { maxW, max1, repsAt };
  }
  function prOf(set, prev) {
    const w = +set.w || 0, r = +set.r || 0; if (!(r > 0)) return null;
    if (prev.max1 > 0 && e1rm(w, r) > prev.max1 + 0.01) return { kind: '推定1RM', v: Math.round(e1rm(w, r) * 10) / 10 };
    if (prev.maxW > 0 && w > prev.maxW) return { kind: '最高重量', v: w };
    if (prev.repsAt[w] != null && r > prev.repsAt[w]) return { kind: 'この重さの最多回数', v: r };
    return null;
  }

  /* ---------- 部位・週の量 ---------- */
  function partOfEntry(l, exMap, rtMap) {
    const rn = rtMap && l.rtId && rtMap[l.rtId]; const p = rn && PART_MUSCLE[rn];
    if (p) return p;
    const e = exMap[l.exId]; return e ? (PART_MUSCLE[e.muscle] || e.muscle) : '';
  }
  // その日の部位＝いちばんセット数が多い部位（腕・腹だけの日は除く）
  function dayParts(logs, exMap, rtMap) {
    const by = {};
    for (const l of logs) {
      const p = partOfEntry(l, exMap, rtMap); if (!PARTS.includes(p)) continue;
      const d = by[l.date] || (by[l.date] = {}); d[p] = (d[p] || 0) + workSets(l).length;
    }
    const out = {}; for (const d in by) out[d] = Object.entries(by[d]).sort((a, b) => b[1] - a[1])[0][0];
    return out;
  }
  function lastByPart(logs, exMap, rtMap) {
    const dp = dayParts(logs, exMap, rtMap), out = {};
    for (const d of Object.keys(dp).sort()) out[dp[d]] = d;
    return out;
  }
  function weekly(logs, exMap, today, days, coach) {
    const from = addDays(today, -(days - 1)); const sets = {}, vol = {}, dates = new Set(), tg = {};
    for (const l of logs) {
      if (l.date < from || l.date > today) continue;
      const e = exMap[l.exId]; if (!e) continue; const n = workSets(l).length; if (!n) continue;
      const m = PART_MUSCLE[e.muscle] || e.muscle; sets[m] = (sets[m] || 0) + n; vol[m] = (vol[m] || 0) + volume(l, { lt: loadTypeOf(e), uni: uniOf(e) }); dates.add(l.date);
      for (const t of exerciseTargets(e,coach)) tg[t] = (tg[t] || 0) + n;
    }
    return { from, to: today, sessions: dates.size, sets, volume: vol, targets: tg };
  }

  /* ---------- 種目ごとの推移・停滞 ---------- */
  function series(logs, exId) {
    const by = {};
    for (const l of logs) {
      if (l.exId !== exId) continue; const ws = workSets(l); if (!ws.length) continue;
      const d = by[l.date] || (by[l.date] = { date: l.date, topW: 0, maxR: 0, e1: 0, vol: 0, sets: 0, cond: condOf(l) });
      for (const s of ws) { d.topW = Math.max(d.topW, +s.w || 0); d.maxR = Math.max(d.maxR, +s.r || 0); d.e1 = Math.max(d.e1, e1rm(s.w, s.r)); d.sets++; }
      d.vol += volume(l, { lt: l.lt });
    }
    return Object.values(by).sort((a, b) => a.date.localeCompare(b.date)).map(d => Object.assign(d, { e1: Math.round(d.e1 * 10) / 10 }));
  }
  // 停滞＝60日に4回以上やっていて、直近3回の推定1RMがそれより前の最高を超えていない
  function stalls(logs, exMap, today) {
    const out = []; const from = addDays(today, -60);
    for (const id in exMap) {
      const s = series(logs, id).filter(d => d.cond === '|' || true); const recent = s.filter(d => d.date >= from);
      if (recent.length < 4) continue;
      const last3 = s.slice(-3), before = s.slice(0, -3); if (!before.length) continue;
      const pb = Math.max(...before.map(d => d.e1)), lb = Math.max(...last3.map(d => d.e1));
      if (lb <= pb) out.push({ exId: id, name: exMap[id].name, since: (before.find(d => d.e1 === pb) || {}).date, best: pb, recent: lb, sessions: recent.length });
    }
    return out;
  }
  function growth(logs, exMap, today, days) {
    const from = addDays(today, -days), out = [];
    for (const id in exMap) {
      const s = series(logs, id); const inP = s.filter(d => d.date >= from && d.date <= today); if (!inP.length) continue;
      const pre = s.filter(d => d.date < from && d.cond === inP[0].cond);
      const base = pre.length ? Math.max(...pre.map(d => d.e1)) : inP[0].e1, now = Math.max(...inP.map(d => d.e1));
      out.push({ exId: id, name: exMap[id].name, base: Math.round(base * 10) / 10, now: Math.round(now * 10) / 10, pct: base ? Math.round((now / base - 1) * 1000) / 10 : null, sessions: inP.length, compared: !!pre.length });
    }
    return out.sort((a, b) => (b.pct || 0) - (a.pct || 0));
  }

  /* ---------- 今日のメニュー ---------- */
  const N_BY_TIME = { 30: 3, 45: 4, 60: 5, 90: 6, 0: 6 };
  function nextPart(logs, exMap, rtMap, today, sore) {
    const dp = dayParts(logs, exMap, rtMap);
    const dates = Object.keys(dp).sort();
    if (dp[today]) return { part: dp[today], why: '今日はもう始めている部位' };
    const last = dates.filter(d => d < today).pop();
    let i = last ? (PARTS.indexOf(dp[last]) + 1) % PARTS.length : 0, why = last ? `前回 ${last.slice(5).replace('-', '/')} は${dp[last]} → 順番どおり` : '最初は胸から';
    const soreSet = new Set((sore || []).map(s => PART_MUSCLE[s] || s));
    for (let k = 0; k < PARTS.length && soreSet.has(PARTS[i]); k++) { why = `${PARTS[i]}に筋肉痛 → ずらす`; i = (i + 1) % PARTS.length; }
    return { part: PARTS[i], why, last, lastPart: last ? dp[last] : null };
  }

  function buildMenu(o) {
    const logs = o.logs || [], exList = o.exercises || [], coach = o.coach || {}, today = o.date;
    const exMap = Object.fromEntries(exList.map(e => [e.id, e]));
    const rtMap = Object.fromEntries((o.routines || coach.rt || []).map(r => [r.id, r.name]));
    const ck = {time:60,...(o.checkin||{})}; ck.time ??= 60; const focus = focusOf(coach);
    const np = o.part ? { part: o.part, why: '選んだ部位' } : nextPart(logs, exMap, rtMap, today, ck.sore);
    const part = np.part;
    const prev = lastByPart(logs.filter(l=>l.date<today && workSets(l).length),exMap,rtMap)[part];
    const session=(coach.sessions||[]).slice().reverse().find(x=>x.part===part && x.date===prev);
    const signal=prev && dayDiff(prev,today)<=28 && (session?.effort ? session : coach.feedback?.[prev]);
    const previous=logs.filter(l=>l.date===prev&&partOfEntry(l,exMap,rtMap)===part).flatMap(workSets);
    const tired=signal?.effort==='tired'||(signal && previous.some(s=>s.pain||s.fb));
    const fresh=signal?.effort==='spare' && !tired && !(ck.cond>=3) && !ck.sore?.length;
    const short=fresh && signal.mins>0 && signal.mins+10<=(ck.time||60);
    if(tired) ck.cond=4;
    // ChatGPTで本人が決めたメニュー（その日 or 日付なしで未使用・同じ部位）を優先
    const plan = (coach.plans || []).map(p=>({...p,items:(p.items||[]).filter(it=>
      !isNg(it,coach)&&!isNg(exMap[it.exId]||exList.find(e=>e.name===it.name),coach)
    )})).filter(p=>p.items.length).filter(p => !p.used && (p.date === today || (!p.date && (!p.part || p.part === part)))).sort((a, b) => String(b.decidedAt).localeCompare(String(a.decidedAt)))[0];
    let picks;
    if (plan && plan.items && plan.items.length && plan.mode !== 'targets') {
      picks = plan.items.map(it => ({ exId: it.exId || (exList.find(e => e.name === it.name) || {}).id || null, name: it.name, plan: it }));
    } else {
      // よくやっている種目（直近120日・新しいほど重く）を、いつもの順番で
      const score = {}, pos = {}, from = addDays(today, -120);
      const byDate = {};
      for (const l of logs) {
        const e = exMap[l.exId]; if (!e || isNg(e,coach) || l.date>today || partOfEntry(l, exMap, rtMap) !== part || !workSets(l).length) continue;
        const w = l.date >= from ? 3 : 1; score[l.exId] = (score[l.exId] || 0) + w;
        (byDate[l.date] || (byDate[l.date] = [])).push(l);
      }
      for (const d in byDate) byDate[d].sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).forEach((l, i, a) => { (pos[l.exId] || (pos[l.exId] = [])).push(a.length > 1 ? i / (a.length - 1) : 0); });
      const avgPos = id => { const p = pos[id] || [0.5]; return p.reduce((x, y) => x + y, 0) / p.length; };
      let n = N_BY_TIME[ck.time || 0] || 6; if (ck.cond === 4) n = Math.max(2, n - 1);
      let ids = Object.keys(score).sort((a, b) => score[b] - score[a]);
      // 枠を先に確保。履歴がない種目は、必要な部位の候補がほかにない時だけ使う。
      const pool=[...new Set([...ids,...exList.filter(e=>!isNg(e,coach)&&(PART_MUSCLE[e.muscle]||e.muscle)===part).map(e=>e.id)])];
      const get=id=>exerciseTargets(exMap[id],coach);
      const names=new Set(), chosen=[];
      const select=id=>{
        if(id==null || chosen.length>=n || names.has(exMap[id].name))return;
        chosen.push(id); names.add(exMap[id].name);
      };
      const recent=weekly(logs,exMap,today,7,coach).targets;
      const slots={
        '胸':[['大胸筋上部']],
        '背中':[['僧帽筋中部'],['広背筋']],
        '肩':[['三角筋中部'],['三角筋後部'],['僧帽筋上部']],
        '脚':[['脚','大腿四頭筋'],['臀筋','大臀筋'],['脚','ハムストリング'],['臀筋','中臀筋']]
      };
      const wanted=(slots[part]||[]).filter(([t])=>focus.includes(t));
      wanted.sort(([a],[b])=>(recent[a]||0)-(recent[b]||0));
      for(const [group,detail] of wanted){
        const available=pool.filter(id=>!names.has(exMap[id].name)&&get(id).includes(group));
        const specific=available.filter(id=>detail?get(id).includes(detail):
          group==='僧帽筋中部'? get(id).includes('広背筋'):
          group==='広背筋'? !get(id).includes('僧帽筋中部'):
          group==='僧帽筋上部'? /シュラッグ/.test(exMap[id].name):
          group==='三角筋中部'? /サイドレイズ/.test(exMap[id].name):true);
        if(detail && chosen.some(id=>get(id).includes(detail)))continue;
        if(!specific.length && chosen.some(id=>get(id).includes(group)))continue;
        select(specific[0]??available[0]);
      }
      if(short && part==='脚' && !chosen.some(id=>/レッグプレス/.test(exMap[id].name))){
        const press=pool.find(id=>/^レッグプレス/.test(exMap[id].name));
        if(press!=null && chosen.length<n)select(press);
      }
      const reserved=chosen.length;
      for (const id of ids) {
        if(chosen.length>=n)break;
        select(id);
      }
      if(!chosen.length)pool.slice(0,n).forEach(select);
      if((short||o.extra) && chosen.length<n) pool.filter(id=>get(id).some(t=>focus.includes(t))).forEach(select);
      const priority=chosen.slice(0,reserved).sort((a,b)=>Number(!score[a])-Number(!score[b]));
      const rest=chosen.slice(reserved).sort((a,b)=>avgPos(a)-avgPos(b));
      picks=[...priority,...rest].map(id=>({exId:id,name:exMap[id].name}));
      // 本人が決めた「次回の目標」だけの時：いつものメニューの該当種目を置き換え、無い種目は後ろに足す
      if (plan && plan.mode === 'targets') for (const it of plan.items || []) {
        const id = it.exId || (exList.find(e => e.name === it.name) || {}).id || null;
        const hit = picks.find(p => (id && p.exId === id) || p.name === it.name);
        if (hit) hit.plan = it; else picks.push({ exId: id, name: it.name, plan: it });
      }
      while(picks.length>n) {
        const index=picks.map(p=>!p.plan).lastIndexOf(true);
        if(index<0)break;
        picks.splice(index,1);
      }
    }
    const items = picks.map((p, i) => {
      const ex = exMap[p.exId] || { id: null, name: p.name, muscle: PARTS.includes(part) ? part : '' };
      const cfg = cfgFor(ex, coach, logs);
      if (p.plan) { for (const k of ['repMin', 'repMax', 'sets', 'rest']) if (p.plan[k] != null) cfg[k] = p.plan[k]; if (p.plan.form) cfg.form = p.plan.form; }
      const le = ex.id ? lastEntry(logs, ex.id, today, cfg) : { same: null, other: null };
      const j = judge(le.same, cfg);
      let sets = cfg.sets, w = j.w, kind = j.kind, reason = j.reason;
      if (p.plan && p.plan.lt) cfg.lt = p.plan.lt;
      if (p.plan && p.plan.w != null) { w = p.plan.w; reason = plan.mode === 'targets' ? `本人が決めた次回目標（${plan.source || ''}）` : '本人が決めたメニュー（ChatGPTで採用）'; kind = 'plan'; }
      if(ck.cond===3 && !plan)sets=Math.max(1,sets-(i>=2?1:0));
      if(ck.cond>=3 && kind==='rep' && le.same){kind='hold';j.r=cfg.repMin;reason='疲労を考慮して回数の上積みは保留';}
      if (ck.cond === 4) { sets = Math.max(1, sets - 1); if (kind === 'up') { w = j.w != null ? r2(j.w - cfg.inc) : w; kind = 'hold'; reason = 'かなり疲れている日 → 増量は次回に回す'; } }
      if (ck.time === 30) sets = Math.min(sets, 3);
      const sore = (ck.sore || []).map(s => PART_MUSCLE[s] || s);
      if (sore.includes(PART_MUSCLE[ex.muscle] || ex.muscle) && kind === 'up') { kind = 'hold'; w = j.w != null ? r2(j.w - cfg.inc) : w; reason = 'この部位に筋肉痛 → 増量しない'; }
      // 自動メニューだけを補正。手動で採用した重量と痛みの判断を優先する。
      if (!plan && le.same && kind !== 'pain') {
        if (kind === 'review' && j.alt > 0 && j.alt < w) {
          reason='前回は下限未満のセットが多め。調整候補 '+j.alt+'kg（変更は任意）';
        }
        if (dayDiff(le.same.date,today)>28 && cfg.lt!=='bw') {
          kind='review'; w=null;
          reason='前回から4週間以上。今日の重量を選択'+(j.alt>0?'（前回の調整候補 '+j.alt+'kg）':'');
        }
      }
      return {
        order: i + 1, exId: ex.id, name: ex.name, muscle: ex.muscle, kind: cfg.kind, lt: cfg.lt, uni: cfg.uni, inc: cfg.inc,
        sets, w, r: j.r, repMin: cfg.repMin, repMax: cfg.repMax, rest: cfg.rest, form: cfg.form, tempo: cfg.tempo, cue: cfg.cue || (p.plan && p.plan.note) || '',
        targets: cfg.targets, focus: cfg.targets.filter(t => focus.includes(t)), judge: kind, reason, alt: j.alt,
        last: le.same ? { date: le.same.date, sets: workSets(le.same).map(s => ({ w: s.w, r: s.r })), warm: (le.same.warm || []).map(s => ({ w: s.w, r: s.r })), form: le.same.form || '' } : null,
        otherCond: le.other ? { date: le.other.date, form: le.other.form || '', lt: le.other.lt || '' } : null,
      };
    });
    const message=tired?'前回は疲労が強め。セットを減らし増量は保留':fresh?'前回は余力あり'+(signal.mins?'（'+signal.mins+'分）':'')+'。重点種目を優先':'';
    // 準備5分、移動とアップ各種目2分、左右別は両側分を見込む
    const estimate=()=>5+items.reduce((sum,x)=>sum+2+Math.ceil((x.sets*(x.uni?90:50)+Math.max(0,x.sets-1)*x.rest)/60),0);
    if(!plan && ck.time && ck.time>=30){
      while(estimate()>ck.time && items.some(x=>x.sets>2))items.slice().reverse().find(x=>x.sets>2).sets--;
      while(estimate()>ck.time && items.length>1)items.pop();
    }
    if(fresh && !plan && ck.time>=45 && items.length){
      const more=items.find(x=>x.focus.length && x.last && x.judge==='hold' && x.sets<4 && !x.reason.includes('崩れ'));
      if(more && short && items.reduce((n,x)=>n+x.sets,0)<previous.length+3){more.sets++; if(estimate()>ck.time)more.sets--;else more.reason+='・前回の余力から1セット追加';}
    }
    if(fresh && !plan && !o.extra && previous.length>=6){
      const cap=previous.length+(short?3:1);
      while(items.reduce((s,x)=>s+x.sets,0)>cap){
        const extra=items.find(x=>x.sets>3);
        if(extra)extra.sets--;
        else if(items.length>4)items.pop();
        else {
          const last=items.slice().reverse().find(x=>x.sets>2);
          if(!last)break;
          last.sets--;
        }
      }
    }
    return { date: today, part, minutes:estimate(), why: [np.why,message].filter(Boolean).join('。'), planId: plan ? plan.id : null, planFrom: plan ? plan.source : null, planMode: plan ? (plan.mode || 'full') : null, checkin: ck, focus, items };
  }

  /* ---------- ChatGPTで決めたメニューの文（アプリへの貼り付け・PCの取り込みで共通） ---------- */
  //  ATLAS採用
  //  日付：12/20   部位：背中
  //  ラットプルダウン 66kg 8-10回 3セット 休憩2分 メモ：胸を張る
  //  方針：背中を週2回にする
  // 全角数字→半角、数字の間の「〜」「ー」→「-」、×の書き方をそろえる（カタカナの長音は残す）
  const Z = s => String(s).replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/(\d)\s*[〜～~ー－−-]\s*(?=\d)/g, '$1-').replace(/(\d|回)\s*[×✕xX＊*]\s*(?=\d)/g, '$1×').replace(/：/g, ':').replace(/　/g, ' ');
  function parsePlan(text, year) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map(s => s.replace(/^[\s・\-*●○◯■□▶>]+/, '').trim()).filter(Boolean);
    const out = { date: null, part: null, items: [], policies: [] };
    for (let raw of lines) {
      const s = Z(raw);
      if (/^ATLAS(採用|メニュー)/i.test(s)) { const rest = s.replace(/^ATLAS(採用|メニュー案?)\s*:?\s*/i, ''); if (!rest) continue; raw = rest; }
      let m;
      if ((m = s.match(/^日付\s*:?\s*(?:(\d{4})[\/-])?(\d{1,2})[\/-月](\d{1,2})/))) { out.date = `${m[1] || year || new Date().getFullYear()}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`; const pm = s.match(/部位\s*:?\s*(胸|背中|肩|脚|足)/); if (pm) out.part = PART_MUSCLE[pm[1]]; continue; }
      if ((m = s.match(/^部位\s*:?\s*(胸|背中|肩|脚|足)/))) { out.part = PART_MUSCLE[m[1]]; continue; }
      if ((m = s.match(/^方針\s*:?\s*(.+)$/))) { out.policies.push(m[1].trim()); continue; }
      const it = parseItem(s); if (it) out.items.push(it);
    }
    return out;
  }
  function parseItem(s) {
    s = Z(s);
    const m0 = s.match(/^(.+?)\s+(?=(?:片手|両手|合計)?\s*\d|自重)/); if (!m0) return null;
    const name = m0[1].trim(); const rest = s.slice(m0[0].length);
    const it = { name };
    let m;
    if ((m = rest.match(/(片手|両手|合計)?\s*(\d+(?:\.\d+)?)\s*(?:kg|キロ)/i))) { it.w = +m[2]; if (m[1] === '片手') it.lt = 'one'; else if (m[1]) it.lt = 'pair'; }
    if ((m = rest.match(/(\d+)\s*-\s*(\d+)\s*回/))) { it.repMin = +m[1]; it.repMax = +m[2]; }
    else if ((m = rest.match(/(\d+)\s*回/))) { it.repMin = +m[1]; it.repMax = +m[1]; }
    if ((m = rest.match(/(\d+)\s*セット/)) || (m = rest.match(/回\s*×\s*(\d+)/))) it.sets = +m[1];
    if ((m = rest.match(/休憩\s*(\d+(?:\.\d+)?)\s*(秒|分)/))) it.rest = Math.round(+m[1] * (m[2] === '分' ? 60 : 1));
    if ((m = rest.match(/(?:メモ|注意|フォーム)\s*:?\s*(.+)$/))) it.note = m[1].trim();
    if (it.w == null && it.repMin == null && it.sets == null) return null;
    return it;
  }

  /* ---------- 第2の脳に渡す要約（PCの coach-cli.js から） ---------- */
  function summary(o) {
    const logs = o.logs || [], exList = o.exercises || [], coach = o.coach || {}, today = o.date;
    const exMap = Object.fromEntries(exList.map(e => [e.id, e]));
    const rtMap = Object.fromEntries((o.routines || coach.rt || []).map(r => [r.id, r.name]));
    const dp = dayParts(logs, exMap, rtMap);
    const dates = [...new Set(logs.filter(l => workSets(l).length).map(l => l.date))].sort();
    const lastD = dates[dates.length - 1] || null;
    const sess = d => {
      const ls = logs.filter(l => l.date === d).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
      return { date: d, part: dp[d] || '', sids: [...new Set(ls.map(l => l.sid).filter(Boolean))], items: ls.map(l => ({ name: (exMap[l.exId] || {}).name || '(削除済)', exId: l.exId, form: l.form || '', lt: l.lt || '', warm: (l.warm || []).map(s => ({ w: s.w, r: s.r })), sets: (l.sets || []).map(s => Object.assign({ w: s.w, r: s.r }, s.side ? { side: s.side } : {}, s.rir != null ? { rir: s.rir } : {}, s.pain ? { pain: true } : {}, s.fb ? { fb: true } : {})), vol: volume(l, cfgFor(exMap[l.exId], coach, logs)), note: l.note || '' })) };
    };
    const menu = buildMenu({ logs, exercises: exList, coach, routines: o.routines, date: o.nextDate || today });
    const recentEx = {};
    for (const l of logs.slice().sort((a, b) => b.date.localeCompare(a.date))) {
      if (!workSets(l).length || l.date < addDays(today, -45)) continue;
      const r = recentEx[l.exId] || (recentEx[l.exId] = []); if (r.length < 3) r.push({ date: l.date, sets: workSets(l).map(s => `${s.w}×${s.r}`).join('・'), form: l.form || '' });
    }
    const prs = exList.map(e => { const s = series(logs, e.id); if (!s.length) return null; const b = s.reduce((a, d) => d.e1 > a.e1 ? d : a, s[0]); return { name: e.name, e1: b.e1, date: b.date, topW: Math.max(...s.map(d => d.topW)), last: s[s.length - 1].date }; }).filter(Boolean).sort((a, b) => b.e1 - a.e1);
    return {
      today, lastSession: lastD ? sess(lastD) : null, recentSessions: dates.slice(-6).reverse().map(d => ({ date: d, part: dp[d] || '' })),
      lastByPart: lastByPart(logs, exMap, rtMap), next: menu,
      focus: focusOf(coach),
      week7: weekly(logs, exMap, today, 7, coach), month30: weekly(logs, exMap, today, 30, coach),
      growth30: growth(logs, exMap, today, 30), stalls: stalls(logs, exMap, today),
      recentByEx: Object.fromEntries(Object.entries(recentEx).map(([id, v]) => [(exMap[id] || {}).name || id, v])),
      prs, policies: coach.policies || [], sessions: coach.sessions || [],
      range: { first: dates[0] || null, last: lastD, days: dates.length, exercises: new Set(logs.filter(l => workSets(l).length).map(l => l.exId)).size },
    };
  }

  function sessionReview(logs,exercises,coach,date) {
    const map=new Map(exercises.map(e=>[e.id,e]));
    return logs.filter(l=>l.date===date && workSets(l).length && map.has(l.exId)).map(l=>{
      const ex=map.get(l.exId), cfg=cfgFor(ex,coach,logs);
      if(l.lt)cfg.lt=l.lt;
      const j=judge(l,cfg), before=lastEntry(logs,l.exId,date,cfg,l.form||'').same;
      return {name:ex.name,sets:workSets(l).length,volume:volume(l,cfg),before:before?.date,
        delta:before && workSets(l).length===workSets(before).length ? r2(volume(l,cfg)-volume(before,cfg)) : null,
        kind:j.kind,assessment:j.reason.replace(/^前回/,'今回')};
    });
  }
  function advice({effort,elapsed,limit=60,done,blocked,options,added}){
    if(blocked)return {note:'痛みやフォームの乱れがあるため追加せず、ここで休みましょう。'};
    if(effort==='tired')return {note:'追加は見送り。残りのセットを減らし、つらければ終了しましょう。'};
    if(!done)return {note:'まず予定の本番セットを始めましょう。'};
    if(added||done>=18)return {note:'今日はここまで。余力を次回のメニューに反映します。'};
    const pick=options.find(x=>x.judge!=='pain' && x.judge!=='review' && x.focus?.length &&
        (!limit||elapsed+Math.ceil((x.rest+(x.uni?180:100))/60)+3<=limit));
    if(!pick)return {note:'残り時間と種目を考慮して追加は見送り。休憩を短縮する必要はありません。'};
    const sets=Math.min(2,18-done,pick.sets);
    return {pick,sets,note:pick.name+'　'+pick.repMin+'〜'+pick.repMax+'回 × '+sets+'セット目安。休憩'+pick.rest+'秒。無理なくできる重さで。'};
  }
  const API = { NG_DEFAULT, advice, focusOf, sessionReview, PARTS, DEFAULT_FOCUS, EFFORT, LOAD_TYPES, KIND_DEF, e1rm, addDays, dayDiff, targetsOf, kindOf, loadTypeOf, uniOf, inferInc, cfgFor, pairSets, workSets, volume, topOf, bestE1, lastEntry, judge, nextSet, bestsBefore, prOf, dayParts, lastByPart, weekly, series, stalls, growth, nextPart, buildMenu, parsePlan, parseItem, summary, condOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.COACH = API;
})(typeof window !== 'undefined' ? window : globalThis);

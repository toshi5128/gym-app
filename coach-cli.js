// PC（第2の脳）用：ATLASの記録から、コーチの要約・次回メニューを JSON で出す。計算は coach-core.js（スマホと同じ1ファイル）。
//   node coach-cli.js summary <raw.json か atlas-backup.json> [今日 YYYY-MM-DD]
//   node coach-cli.js parse <テキストファイル> [年]
// raw.json＝スマホからPC（もも）に届いた記録（各キーが文字列のJSON）。atlas-backup＝アプリの書き出し。どちらも読める。
const fs = require('fs');
const C = require('./coach-core.js');
const [, , cmd, file, arg] = process.argv;

function readData(p) {
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  const s = (k, d) => { const v = j[k]; if (v == null) return d; if (typeof v === 'string') { try { return JSON.parse(v); } catch { return d; } } return v; };
  if (j.gym_logs_v2 || j.gym_exercises_v2) {
    const settings = s('gym_settings_v1', {});
    return { source: 'phone', at: j._at || null, logs: s('gym_logs_v2', []), exercises: s('gym_exercises_v2', []), bw: s('gym_bw_v1', []), meas: s('gym_meas_v1', []), settings, coach: settings.coach || {}, dayInfo: s('gym_dayinfo_v1', {}) };
  }
  const d = j.data || j;
  const settings = d.settings || {};
  return { source: 'backup', at: j.exportedAt || null, logs: d.logs || [], exercises: d.exercises || [], routines: d.routines || null, bw: d.bw || [], meas: d.meas || [], settings, coach: settings.coach || {}, dayInfo: d.dayInfo || {} };
}
function todayJST() { const t = new Date(Date.now() + 9 * 3600e3); return t.toISOString().slice(0, 10); }

if (cmd === 'summary') {
  const d = readData(file); d.coach.ng = d.coach.ng || C.NG_DEFAULT; const today = arg || todayJST();
  const out = C.summary({ logs: d.logs, exercises: d.exercises, coach: d.coach, routines: d.routines || d.coach.rt, date: today, nextDate: C.addDays(today, d.logs.some(l => l.date === today) ? 1 : 0) });
  out.review=out.lastSession ? C.sessionReview(d.logs,d.exercises,d.coach,out.lastSession.date) : [];
  out.source = d.source; out.at = d.at;
  const bw = (d.bw || []).filter(b => b && b.kg).sort((a, b) => a.date.localeCompare(b.date));
  out.body = { bw: bw.slice(-1)[0] || null, bwCount: bw.length, meas: (d.meas || []).slice(-12), height: (d.coach.profile || {}).height || null };
  out.active = d.coach.active ? { sid: d.coach.active.sid, date: d.coach.active.date, startedAt: d.coach.active.startedAt } : null;
  out.allSets = [];
  const exMap = Object.fromEntries(d.exercises.map(e => [e.id, e]));
  for (const l of d.logs) {
    const base = { sid: l.sid || null, date: l.date, entryId: l.id, exId: l.exId, name: (exMap[l.exId] || {}).name || '(削除済)', muscle: (exMap[l.exId] || {}).muscle || '', form: l.form || '', lt: l.lt || '', note: l.note || '' };
    (l.warm || []).forEach((s, i) => out.allSets.push({ ...base, no: i + 1, warm: true, w: s.w, r: s.r, side: s.side || '', t: s.t || '' }));
    (l.sets || []).forEach((s, i) => out.allSets.push({ ...base, no: i + 1, warm: false, w: s.w, r: s.r, side: s.side || '', rir: s.rir ?? null, pain: !!s.pain, fb: !!s.fb, rest: s.rest ?? null, t: s.t || l.at || '', bw: !!s.bw }));
  }
  process.stdout.write(JSON.stringify(out));
} else if (cmd === 'parse') {
  process.stdout.write(JSON.stringify(C.parsePlan(fs.readFileSync(file, 'utf8'), arg ? +arg : undefined)));
} else {
  console.error('使い方: node coach-cli.js summary <file> [date] | parse <file> [year]'); process.exit(2);
}

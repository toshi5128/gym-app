import { describe, it, expect } from 'vitest'
import C from '../coach-core.js'

/* ブラウザ・PC（coach-cli.js）と同じ1ファイルを検証する。
   ★テスト用の記録。本番の記録ではない（12/19の肩トレは本人がChatGPTに報告した実績をそのまま使う）。 */
const EX = [
  { id: 'side', name: 'サイドレイズ', muscle: '肩' },
  { id: 'shrug', name: 'ダンベルシュラッグ', muscle: '肩' },
  { id: 'cside', name: 'ケーブルサイドレイズ', muscle: '肩' },
  { id: 'rear', name: 'リバースペックフライ', muscle: '肩' },
  { id: 'dbsp', name: 'ショルダープレス【ダンベル】', muscle: '肩' },
  { id: 'lat', name: 'ラットプルダウン', muscle: '背中' },
  { id: 'row', name: 'シーテッドローイング', muscle: '背中' },
  { id: 'bench', name: 'ベンチプレス', muscle: '胸' },
  { id: 'squat', name: 'スクワット', muscle: '脚' },
]
const L = (date, exId, sets, extra = {}) => ({ id: date + exId, date, exId, sets, at: date + 'T10:00:00Z', ...extra })
const cfg = (id, logs = [], own) => C.cfgFor(EX.find(e => e.id === id), own ? { cfg: { [id]: own } } : {}, logs)

describe('ダブルプログレッション（仕様書の例：サイドレイズ 10〜15回×3）', () => {
  const c = { ...cfg('side'), repMin: 10, repMax: 15, sets: 3, inc: 2 }
  it('全セット15回 → 次回は最小単位で増量', () => {
    const j = C.judge(L('2026-12-01', 'side', [{ w: 8, r: 15 }, { w: 8, r: 15 }, { w: 8, r: 15 }]), c)
    expect(j.kind).toBe('up'); expect(j.w).toBe(10); expect(j.r).toBe(10)
  })
  it('15・13・11回 → 次回も8kg', () => {
    const j = C.judge(L('2026-12-01', 'side', [{ w: 8, r: 15 }, { w: 8, r: 13 }, { w: 8, r: 11 }]), c)
    expect(j.kind).toBe('hold'); expect(j.w).toBe(8)
  })
  it('9・7・6回 → 重さか目標の見直しを提案（勝手に下げない）', () => {
    const j = C.judge(L('2026-12-01', 'side', [{ w: 8, r: 9 }, { w: 8, r: 7 }, { w: 8, r: 6 }]), c)
    expect(j.kind).toBe('review'); expect(j.w).toBe(8); expect(j.alt).toBe(6)
  })
  it('痛みありのセットがあれば増量しない', () => {
    const j = C.judge(L('2026-12-01', 'side', [{ w: 8, r: 15 }, { w: 8, r: 15, pain: true }, { w: 8, r: 15 }]), c)
    expect(j.kind).toBe('pain'); expect(j.w).toBe(8)
  })
  it('ウォームアップは判定に入れない', () => {
    const j = C.judge(L('2026-12-01', 'side', [{ w: 8, r: 15 }, { w: 8, r: 15 }, { w: 8, r: 15 }], { warm: [{ w: 5, r: 20 }] }), c)
    expect(j.kind).toBe('up')
  })
})

describe('12/19 肩の実績（本人報告）で次回を出す', () => {
  it('シュラッグ 片手24×8・20×10・20×10、目標8〜12回 → 次回20kgで各+1回（24kgは1セットだけ）', () => {
    const c = { ...cfg('shrug'), repMin: 8, repMax: 12, sets: 3, inc: 2 }
    expect(c.lt).toBe('one')
    const e = L('2026-12-19', 'shrug', [{ w: 24, r: 8 }, { w: 20, r: 10 }, { w: 20, r: 10 }], { form: 'トップで2秒停止', lt: 'one' })
    const j = C.judge(e, c)
    // 本番の重さ＝セット数の多い20kg。10・10回＝上限12回に届かない → 20kgのまま各+1回（本人の次回目標 20kg×12回と同じ向き）
    expect(j.kind).toBe('hold'); expect(j.w).toBe(20); expect(j.r).toBe(11)
  })
  it('ケーブルサイドレイズ 2.3×7・7、目標10回×2 → 同じ2.3kgで見直し提案', () => {
    const c = { ...cfg('cside'), repMin: 10, repMax: 10, sets: 2, inc: 2.3 }
    expect(c.kind).toBe('light')
    const j = C.judge(L('2026-12-19', 'cside', [{ w: 2.3, r: 7 }, { w: 2.3, r: 7 }]), c)
    expect(j.w).toBe(2.3); expect(j.kind).toBe('review')
  })
  it('サイドレイズ 10kg×10（限界）・8kg×12（限界）＋アップ5kg×20 → 同数なので重い10kgで判定', () => {
    const c = { ...cfg('side'), repMin: 10, repMax: 15, sets: 3, inc: 2 }
    const e = L('2026-12-19', 'side', [{ w: 10, r: 10, rir: 0 }, { w: 8, r: 12, rir: 0 }], { warm: [{ w: 5, r: 20 }] })
    const j = C.judge(e, c)
    expect(j.kind).toBe('hold'); expect(j.w).toBe(10)
    expect(C.volume(e, c)).toBe((10 * 10 + 8 * 12) * 2)   // 片手の重さ×両手
  })
})

describe('トレーニング中の次セット提案', () => {
  const c = { ...cfg('side'), repMin: 10, repMax: 15, inc: 2 }
  it('上限より2回以上多く、余力あり → 増量案', () => expect(C.nextSet(c, [{ w: 8, r: 18, rir: 3 }], 8).w).toBe(10))
  it('下限未満で限界 → 減量案', () => expect(C.nextSet(c, [{ w: 10, r: 7, rir: 0 }], 10).w).toBe(8))
  it('範囲内 → 同じ重さ', () => expect(C.nextSet(c, [{ w: 8, r: 12 }], 8).w).toBe(8))
  it('痛みあり → 上げない・警告', () => { const n = C.nextSet(c, [{ w: 8, r: 20, pain: true }], 8); expect(n.w).toBe(8); expect(n.warn).toBe(true) })
  it('左右別は弱い側で判定', () => expect(C.nextSet(c, [{ w: 8, r: 18, side: 'L' }, { w: 8, r: 9, side: 'R', rir: 0 }], 8).w).toBe(6))
})

describe('自己ベスト', () => {
  const logs = [L('2026-12-01', 'side', [{ w: 10, r: 10 }, { w: 8, r: 12 }])]
  it('推定1RMを超えたらベスト', () => {
    const p = C.bestsBefore(logs, 'side', '2026-12-19')
    expect(C.prOf({ w: 10, r: 11 }, p).kind).toBe('推定1RM')
    expect(C.prOf({ w: 8, r: 10 }, p)).toBe(null)
  })
})

describe('今日のメニュー', () => {
  const logs = [
    L('2026-12-16', 'bench', [{ w: 100, r: 6 }, { w: 100, r: 6 }]),
    L('2026-12-17', 'lat', [{ w: 66, r: 8 }, { w: 66, r: 8 }]), L('2026-12-17', 'row', [{ w: 45, r: 10 }]),
    L('2026-12-19', 'side', [{ w: 10, r: 10 }]), L('2026-12-19', 'shrug', [{ w: 20, r: 10 }]),
    L('2026-11-01', 'squat', [{ w: 100, r: 8 }]),
  ]
  it('前回が肩 → 次は脚', () => {
    const m = C.buildMenu({ logs, exercises: EX, date: '2026-12-20' })
    expect(m.part).toBe('脚'); expect(m.items[0].name).toBe('スクワット')
  })
  it('脚に筋肉痛 → 胸へずらす', () => expect(C.buildMenu({ logs, exercises: EX, date: '2026-12-20', checkin: { sore: ['脚'] } }).part).toBe('胸'))
  it('当日もう始めている部位はそのまま', () => expect(C.buildMenu({ logs, exercises: EX, date: '2026-12-19' }).part).toBe('肩'))
  it('背中の日は重点（広背筋・僧帽筋中部）が入る', () => {
    const m = C.buildMenu({ logs, exercises: EX, date: '2026-12-21', part: '背中' })
    const f = m.items.flatMap(i => i.focus); expect(f).toContain('広背筋'); expect(f).toContain('僧帽筋中部')
  })
  it('かなり疲れている日は増量しない', () => {
    const lg = [L('2026-12-17', 'lat', [{ w: 66, r: 12 }, { w: 66, r: 12 }, { w: 66, r: 12 }])]
    const it0 = C.buildMenu({ logs: lg, exercises: EX, date: '2026-12-21', part: '背中', checkin: { cond: 4 } }).items[0]
    expect(it0.judge).toBe('hold'); expect(it0.w).toBe(66)
  })
  it('フォーム条件が違う前回とは比べない', () => {
    const lg = [L('2026-12-10', 'shrug', [{ w: 30, r: 12 }, { w: 30, r: 12 }, { w: 30, r: 12 }])]
    const m = C.buildMenu({ logs: lg, exercises: EX, date: '2026-12-21', part: '肩', coach: { cfg: { shrug: { form: 'トップで2秒停止' } } } })
    const it0 = m.items.find(i => i.exId === 'shrug'); expect(it0.judge).toBe('new'); expect(it0.otherCond.date).toBe('2026-12-10')
  })
  it('本人が採用したメニュー（ChatGPT）を優先', () => {
    const coach = { plans: [{ id: 'p1', date: '2026-12-20', part: '肩', decidedAt: '2026-12-19T22:00', items: [{ name: 'ダンベルシュラッグ', w: 20, repMin: 12, repMax: 12, sets: 3 }] }] }
    const m = C.buildMenu({ logs, exercises: EX, date: '2026-12-20', coach })
    expect(m.planId).toBe('p1'); expect(m.items[0].w).toBe(20); expect(m.items[0].sets).toBe(3); expect(m.items[0].judge).toBe('plan')
  })
})

describe('本人の次回目標（目標だけ・ほかはいつも通り）', () => {
  it('12/19 シュラッグ20kg×12回×3 が次の肩の日に入る', () => {
    const logs = [L('2026-12-12', 'side', [{ w: 10, r: 10 }]), L('2026-12-12', 'shrug', [{ w: 20, r: 10 }])]
    const coach = { plans: [{ id: 'P20261219-sho', part: '肩', mode: 'targets', decidedAt: '2026-12-19T21:00', items: [{ name: 'ダンベルシュラッグ', w: 20, lt: 'one', repMin: 12, repMax: 12, sets: 3 }, { name: 'ケーブルサイドレイズ', w: 2.3, repMin: 10, repMax: 10, sets: 2 }] }] }
    const m = C.buildMenu({ logs, exercises: EX, date: '2026-12-23', part: '肩', coach })
    const sh = m.items.find(i => i.name === 'ダンベルシュラッグ'); expect(sh).toMatchObject({ w: 20, repMin: 12, sets: 3, judge: 'plan' })
    expect(m.items.find(i => i.name === 'サイドレイズ').judge).not.toBe('plan')
    expect(m.items.some(i => i.name === 'ケーブルサイドレイズ')).toBe(true)
  })
})

describe('ChatGPTで決めたメニューの文を読む', () => {
  it('採用の文', () => {
    const p = C.parsePlan('ATLAS採用\n日付：12/20 部位：肩\n・ダンベルシュラッグ 片手20kg 12回×3 メモ：トップで2秒停止\n・ケーブルサイドレイズ 2.3kg 10回 2セット 休憩1分\n方針：背中と肩を優先する', 2026)
    expect(p.date).toBe('2026-12-20'); expect(p.part).toBe('肩')
    expect(p.items[0]).toMatchObject({ name: 'ダンベルシュラッグ', w: 20, lt: 'one', repMin: 12, repMax: 12, sets: 3, note: 'トップで2秒停止' })
    expect(p.items[1]).toMatchObject({ name: 'ケーブルサイドレイズ', w: 2.3, sets: 2, rest: 60 })
    expect(p.policies).toEqual(['背中と肩を優先する'])
  })
  it('全角・幅のある回数', () => expect(C.parseItem('ラットプルダウン　６６kg　８〜１０回　３セット'.replace(/　/g, ' '))).toMatchObject({ w: 66, repMin: 8, repMax: 10, sets: 3 }))
  it('数字の無い行は種目にしない', () => expect(C.parsePlan('今日はがんばろう\nいい感じ').items.length).toBe(0))
})

describe('週の量・停滞', () => {
  it('部位別の週間セット数（左右は1セット・アップは数えない）', () => {
    const logs = [L('2026-12-19', 'side', [{ w: 8, r: 12, side: 'L' }, { w: 8, r: 12, side: 'R' }, { w: 8, r: 12 }], { warm: [{ w: 5, r: 20 }] })]
    const w = C.weekly(logs, Object.fromEntries(EX.map(e => [e.id, e])), '2026-12-19', 7)
    expect(w.sets['肩']).toBe(2); expect(w.targets['三角筋中部']).toBe(2)
  })
  it('直近3回が前の最高を超えない種目は停滞', () => {
    const d = ['2026-11-10', '2026-11-20', '2026-11-30', '2026-12-05', '2026-12-12']
    const logs = d.map((x, i) => L(x, 'lat', [{ w: i === 1 ? 70 : 66, r: 8 }]))
    const s = C.stalls(logs, Object.fromEntries(EX.map(e => [e.id, e])), '2026-12-19')
    expect(s.map(x => x.exId)).toContain('lat')
  })
})

describe('脚の種目表示', () => {
  it('ブルガリアンスクワットを肩のリアと判定しない', () => {
    const targets = C.targetsOf('ブルガリアンスクワット', '脚')
    expect(targets).toContain('大腿四頭筋')
    expect(targets).not.toContain('三角筋後部')
  })
  it('ワンハンドレッグプレスは片手ダンベルでなくマシン表示', () => {
    expect(C.loadTypeOf({ name: 'ワンハンドレッグプレス', muscle: '脚' })).toBe('machine')
    expect(C.uniOf({ name: 'ワンハンドレッグプレス', muscle: '脚' })).toBe(true)
  })
})

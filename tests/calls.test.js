import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import C from '../coach-core.js'

/* 通話からの自動記録。coach-ui.js の本物の受信処理を切り出して動かす（コピーは作らない）。 */
const src = readFileSync(new URL('../coach-ui.js', import.meta.url), 'utf8')
const from = src.indexOf('function callMatch('), to = src.indexOf('function callCard(')
if (from < 0 || to < from) throw new Error('coach-ui.js の受信処理が見つからない')

const INC = 'インクラインダンベルプレス', FLY = 'ケーブルフライ'
const id = n => 'T' + String(n).padStart(20, '0')
const row = (n, name, extra = {}) => ({ id: id(n), date: '2026-12-21', at: `2026-12-21T20:${String(n).padStart(2, '0')}:00+09:00`, name, w: 20, r: 10, warm: false, ...extra })

function app({ exercises = [], logs = [], editId = null } = {}) {
  const c = { callRows: [], callResolved: {} }
  let n = 0, saves = 0
  const receive = new Function('coach', 'exercises', 'logs', 'dayInfo', 'uid', 'LT', 'editId', 'persist', 'queueBrain', 'tab',
    src.slice(from, to) + '\nreturn receiveCalls')(
    () => c, exercises, logs, {}, () => 'u' + ++n, C.LOAD_TYPES, editId, () => saves++, () => {}, 'none')
  return { c, exercises, logs, receive, saves: () => saves }
}

describe('通話の自動記録：胸の2種目の自動登録', () => {
  it('未登録の2種目を胸で登録し、片手の重さで記録する（アップと本番は分ける）', () => {
    const a = app()
    a.receive([row(1, INC, { w: 10, warm: true }), row(2, INC), row(3, FLY)])
    expect(a.exercises.map(e => [e.name, e.muscle])).toEqual([[INC, '胸'], [FLY, '胸']])
    expect(a.logs.map(l => [l.lt, l.warm.length, l.sets.length])).toEqual([['one', 1, 1], ['one', 0, 1]])
  })
  it('同じ通話を何度受け取っても、種目もセットも増えない', () => {
    const a = app(), rows = [row(1, INC), row(2, INC), row(3, FLY), row(3, FLY)]
    a.receive(rows)
    const before = JSON.stringify([a.exercises, a.logs, a.c]), saves = a.saves()
    a.receive(rows); a.receive(JSON.parse(JSON.stringify(rows)))
    expect(JSON.stringify([a.exercises, a.logs, a.c])).toBe(before)
    expect(a.saves()).toBe(saves)
    expect(a.logs.map(l => l.sets.length)).toEqual([2, 1])
  })
  it('後から届いた続きのセットは、同じ記録に足す', () => {
    const a = app()
    a.receive([row(1, INC)]); a.receive([row(1, INC), row(2, INC)])
    expect(a.exercises).toHaveLength(1)
    expect(a.logs).toHaveLength(1)
    expect(a.logs[0].sets).toHaveLength(2)
  })
  it('登録済みの種目はそのまま使う', () => {
    const a = app({ exercises: [{ id: 'mine', name: FLY, muscle: '胸' }] })
    a.receive([row(1, FLY)])
    expect(a.exercises).toHaveLength(1)
    expect(a.logs[0].exId).toBe('mine')
  })
  it('届いた重さの種類は片手に書き換えない', () => {
    const a = app()
    a.receive([row(1, FLY, { lt: 'machine' })])
    expect(a.logs[0].lt).toBe('machine')
  })
  it('手入力がある日は自動で足さない', () => {
    const manual = { id: 'm', date: '2026-12-21', exId: 'mine', sets: [{ w: 22, r: 8 }] }
    const a = app({ exercises: [{ id: 'mine', name: INC, muscle: '胸' }], logs: [manual] })
    a.receive([row(1, INC)])
    expect(a.logs).toEqual([{ id: 'm', date: '2026-12-21', exId: 'mine', sets: [{ w: 22, r: 8 }] }])
  })
  it('本人の訂正と削除は、再受信しても元に戻らない', () => {
    const a = app(), rows = [row(1, INC), row(2, INC)]
    a.receive(rows)
    a.logs[0].sets = [{ ...a.logs[0].sets[0], w: 24 }]
    a.receive(rows)
    expect(a.logs[0].sets.map(s => s.w)).toEqual([24])
  })
  it('除外した通話では種目も登録しない', () => {
    const a = app()
    a.c.callResolved[id(1)] = 'ignored'
    a.receive([row(1, INC)])
    expect([a.exercises, a.logs]).toEqual([[], []])
    expect(a.c.callResolved[id(1)]).toBe('ignored')
  })
  it('編集中の記録には足さず、次の受信で足す', () => {
    const exercises = [{ id: 'mine', name: INC, muscle: '胸' }]
    const logs = [{ id: 'e', date: '2026-12-21', exId: 'mine', callImport: true, lt: 'one', sets: [], warm: [] }]
    app({ exercises, logs, editId: 'e' }).receive([row(1, INC)])
    expect(logs[0].sets).toHaveLength(0)
    app({ exercises, logs }).receive([row(1, INC)])
    expect(logs[0].sets).toHaveLength(1)
  })
  it('数値や区分が不明なら、種目を登録せず確認待ちに残す', () => {
    const a = app()
    a.receive([row(1, INC, { w: null }), row(2, FLY, { r: 0 }), row(3, FLY, { warm: null }), row(4, INC, { unknown: true })])
    expect([a.exercises, a.logs]).toEqual([[], []])
    expect(a.c.callRows).toHaveLength(4)
  })
  it('ほかの未登録種目は自動登録しない', () => {
    const a = app()
    a.receive([row(1, 'ペックフライ', { lt: 'machine' }), row(2, 'ハイインクラインダンベルプレス', { lt: 'one' })])
    expect([a.exercises, a.logs]).toEqual([[], []])
    expect(a.c.callRows).toHaveLength(2)
  })
  it('本人が名前を変えた種目は、同じIDで作り直さない', () => {
    const a = app({ exercises: [{ id: 'cablefly', name: 'ケーブルクロス', muscle: '胸' }] })
    a.receive([row(1, FLY)])
    expect(a.exercises).toHaveLength(1)
    expect(a.logs).toHaveLength(0)
  })
})

describe('会話で報告した記録：届いた種目の自動登録（v101）', () => {
  const add = { id: 'abcrunch', muscle: '腹' }, AB = 'アブドミナルクランチ'
  it('種目の印つきなら、その部位で登録して記録する。2回受け取っても増えない', () => {
    const a = app(), rows = [row(1, AB, { lt: 'machine', add }), row(2, AB, { lt: 'machine', add })]
    a.receive(rows); a.receive(rows)
    expect(a.exercises).toEqual([{ id: 'abcrunch', name: AB, muscle: '腹' }])
    expect(a.logs.map(l => l.sets.length)).toEqual([2])
  })
  it('印がおかしい時・数値が不正な時は、種目を足さない', () => {
    const a = app()
    a.receive([row(1, AB, { lt: 'machine', add: { id: '<b>', muscle: '腹' } }), row(2, AB, { lt: 'machine', add: { id: 'abcrunch', muscle: 'x' } }), row(3, AB, { lt: 'machine', add, r: 0 })])
    expect([a.exercises, a.logs]).toEqual([[], []])
  })
  it('同じ名前の種目がもうあれば、それに記録する', () => {
    const a = app({ exercises: [{ id: 'mine', name: AB, muscle: '腹' }] })
    a.receive([row(1, AB, { lt: 'machine', add })])
    expect(a.exercises).toHaveLength(1); expect(a.logs[0].exId).toBe('mine')
  })
})

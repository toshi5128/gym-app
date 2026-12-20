import { describe, it, expect } from 'vitest'
import C from '../coach-core.js'

describe('ATLAS v96',()=>{
  const exercises=[{id:'leg',name:'レッグカール',muscle:'脚'}]
  const row=(date,w,r=10)=>({date,exId:'leg',lt:'machine',sets:[{w,r},{w,r}],warm:[{w:10,r:12}]})
  const menu=(date,logs)=>C.buildMenu({date,logs,exercises,part:'脚'}).items.find(i=>i.exId==='leg')
  it('4週間を超えた記録から重量を自動入力しない',()=>{
    expect(menu('2026-12-21',[row('2026-11-01',30)]).w).toBeNull()
    expect(menu('2026-12-21',[row('2026-12-17',30)]).w).toBe(30)
  })
  it('当日の本番だけで前回比を算出',()=>{
    const [r]=C.sessionReview([row('2026-12-01',25),row('2026-12-10',30)],exercises,{},'2026-12-10')
    expect(r.sets).toBe(2);expect(r.delta).toBe(100);expect(r.volume).toBe(600)
  })
  it('異なるフォームの比較は保留',()=>{
    const [r]=C.sessionReview([{...row('2026-12-01',25),form:'別の条件'},row('2026-12-10',30)],exercises,{},'2026-12-10')
    expect(r.delta).toBeNull()
  })
  it('痛みの記録を見直しより優先',()=>{
    const l=row('2026-10-01',25);l.sets[0].pain=true
    expect(menu('2026-12-21',[l]).judge).toBe('pain')
  })
})

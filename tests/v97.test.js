import { describe, it, expect } from 'vitest'
import C from '../coach-core.js'

const date='2026-12-21'
describe('重点8部位',()=>{
  it('旧設定を変更せず移行し、個人設定は保持',()=>{
    const focus=C.DEFAULT_FOCUS.slice(0,5)
    expect(C.focusOf({focus})).toHaveLength(8)
    expect(focus).toHaveLength(5)
    expect(C.focusOf({focus:['臀筋']})).toEqual(['臀筋'])
  })
  it('上部と胸全体を区別',()=>{
    expect(C.targetsOf('インクラインベンチ','胸')).toContain('大胸筋上部')
    expect(C.targetsOf('フラットベンチ','胸')).not.toContain('大胸筋上部')
  })
  it('名前の部分一致による誤分類を防ぐ',()=>{
    expect(C.targetsOf('ナローラットプル','背中')).toEqual(['広背筋'])
    expect(C.targetsOf('ブルガリアンスクワット','脚')).not.toContain('三角筋後部')
    expect(C.targetsOf('ヒップアブダクター','脚')).not.toContain('脚')
  })
  it('複合種目は部位別に計上し全体のセット数は維持',()=>{
    const week=C.weekly([{date,exId:'s',warmups:[{w:10,r:5}],sets:[{w:20,r:8},{w:20,r:9}]}],{s:{id:'s',name:'スクワット',muscle:'脚'}},date,7)
    expect(week.targets).toMatchObject({脚:2,臀筋:2})
    expect(week.sets).toEqual({脚:2})
  })
  it('30分の肩メニューに3部位を確保',()=>{
    const exercises=['フロントレイズ','リアレイズ','サイドレイズ','シュラッグ'].map((name,i)=>({id:String(i),name,muscle:'肩'}))
    const menu=C.buildMenu({date,part:'肩',exercises,checkin:{time:30}})
    expect(menu.items).toHaveLength(3)
    expect(menu.items.flatMap(x=>x.focus).sort()).toEqual(['三角筋中部','三角筋後部','僧帽筋上部'].sort())
  })
})

it('カーフは履歴に残し、重点の脚・自動候補・採用済みプランから除外',()=>{
  const exercises=['レッグプレス カーフレイズ','Seated calf raise','スクワット'].map((name,i)=>({id:String(i),name,muscle:'脚'}))
  const logs=[{date,exId:'0',sets:[{w:20,r:10}]}]
  const w=C.weekly(logs,{'0':exercises[0]},date,7)
  expect(w.sets.脚).toBe(1)
  expect(w.targets.脚).toBeUndefined()
  for(const plans of [[],[{date,items:[{exId:'0'}]}],[{date,mode:'targets',items:[{name:'カーフレイズ'}]}]]){
    const m=C.buildMenu({date,part:'脚',exercises,logs,coach:{plans}})
    expect(m.items.map(i=>i.name)).toEqual(['スクワット'])
  }
})

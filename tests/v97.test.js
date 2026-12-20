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

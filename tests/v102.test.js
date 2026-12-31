import { it, expect } from 'vitest'
import C from '../coach-core.js'
const date='2026-12-31'
const ex=['スクワット','ブルガリアンスクワット','レッグプレス','ヒップスラスト','レッグカール','レッグエクステンション'].map((name,i)=>({id:'e'+i,name,muscle:'脚'}))
const logs=[1,2,3].flatMap(k=>ex.map(e=>({date:'2026-12-0'+k,exId:e.id,sets:[{w:40,r:8}]})))
const menu=(coach,o={})=>C.buildMenu({date,part:'脚',exercises:ex,logs,coach,...o}).items.map(i=>i.name)
it('やらない種目は、自動の案・追加の候補・採用した案に出さない',()=>{
  expect(menu({}).some(n=>/スクワット/.test(n))).toBe(true)
  const ng=C.NG_DEFAULT
  for(const [c,o] of [[{ng}],[{ng},{extra:true,checkin:{time:0}}],[{ng,plans:[{date,items:[{name:'スクワット',w:60}]}]}],[{ng,plans:[{date,mode:'targets',items:[{exId:'e0',w:60}]}]}]]){
    const m=menu(c,o); expect(m.length).toBeGreaterThanOrEqual(4); expect(m.some(n=>/スクワット/.test(n))).toBe(false)
  }
  expect(menu({ng,plans:[{date,items:[{name:'スクワット'},{name:'レッグプレス'}]}]})).toEqual(['レッグプレス'])
})
it('過去の記録の集計は変わらない',()=>{
  const m=Object.fromEntries(ex.map(e=>[e.id,e]))
  expect(C.weekly(logs,m,'2026-12-03',7,{ng:C.NG_DEFAULT})).toEqual(C.weekly(logs,m,'2026-12-03',7,{}))
})

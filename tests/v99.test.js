import {it,expect} from 'vitest'
import C from '../coach-core.js'
const date='2026-01-02',prev='2026-01-01'
const exercises=['レッグエクステンション','レッグカール','ヒップアブダクター','レッグプレス','スクワット','カーフレイズ'].map((name,i)=>({name,id:'e'+i,muscle:'脚'}))
const logs=exercises.slice(0,3).map(e=>({date:prev,exId:e.id,sets:Array(3).fill({r:15,w:20})}))
const menu=(effort,checkin={})=>C.buildMenu({date,logs,exercises,part:'脚',checkin,coach:{feedback:{[prev]:{effort,mins:22}}}})
it('基本60分で前回余力を反映',()=>{
 const m=menu('spare')
 expect(m.checkin.time).toBe(60)
 expect(m.minutes).toBeLessThanOrEqual(60)
 expect(m.items.map(x=>x.name)).toContain('レッグプレス')
 expect(m.items.reduce((s,x)=>s+x.sets,0)).toBeLessThanOrEqual(12)
 expect(m.why).toContain('22分')
})
it('疲労ならセットを減らして増量しない',()=>{
 const m=menu('tired')
 expect(m.items.every(x=>x.sets<=2 && x.judge!=='up')).toBe(true)
})
it('指定時間を優先',()=>expect(menu('spare',{time:30}).minutes).toBeLessThanOrEqual(30))
it('余力が全セット明示された種目は同重量で回数を伸ばす',()=>{
 const j=C.judge({sets:Array(3).fill({w:20,r:10,rir:3})},{repMin:10,repMax:15,sets:3,inc:1})
 expect([j.w,j.r]).toEqual([20,12])
})
const a={effort:'spare',elapsed:22,done:9,options:[{name:'レッグプレス',sets:3,focus:['脚'],repMin:8,repMax:12,rest:120}]}
it('追加は最大2セット',()=>expect(C.advice(a).sets).toBe(2))
for(const test of [{blocked:true},{elapsed:59},{added:true},{done:18},{effort:'tired'},{done:0}]){
 it('追加しない '+JSON.stringify(test),()=>expect(C.advice({...a,...test}).pick).toBeUndefined())
}

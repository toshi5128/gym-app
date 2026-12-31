import { it, expect } from 'vitest'
import C from '../coach-core.js'
const L=(date,...w)=>({date,exId:'p',sets:w.map(x=>({w:x,r:12}))})
it('マシンの刻みは、最近の記録から見る',()=>{
  const mae=[L('2026-07-10',80,100,160,165)], ima=[L('2026-12-26',45,63),L('2026-12-31',63,72)]
  expect(C.inferInc([...mae,...ima],'p','machine')).toBe(9)
  expect(C.inferInc([...mae,L('2026-12-26',45,63)],'p','machine')).toBe(5)   // 最近の重さが2種類だけなら、全部の記録で見る
  expect(C.inferInc([...mae,...ima],'p','bar')).toBe(5)                      // マシン以外は前のまま
})

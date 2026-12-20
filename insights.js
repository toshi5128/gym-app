/* ATLAS v96 — private, on-device summaries. No photos or measurements leave this module. */
(() => {
  const C=window.COACH;
  const safe=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const number=x=>Number.isFinite(x)?x.toLocaleString('ja-JP',{maximumFractionDigits:1}):'—';
  const diff=(a,b)=>a==null||b==null?'—':(a>b?'+':'')+number(a-b);
  const md=d=>d.slice(5).replace('-','/');
  const actual=l=>C.workSets(l);
  const groups=['胸','背中','肩','腕','腹','脚'];
  function part(l){
    const m=exMuscle(l.exId)||'';
    return /脚|足|臀/.test(m)?'脚':/腕|二頭|三頭/.test(m)?'腕':/腹|体幹/.test(m)?'腹':m;
  }
  function metric(title,value,unit=''){
    return `<div>${safe(title)}<b>${safe(value)}<small> ${safe(unit)}</small></b></div>`;
  }
  const span=(from,to)=>logs.filter(l=>l.date>=from&&l.date<=to&&actual(l).length);
  const sets=list=>list.reduce((n,l)=>n+actual(l).length,0);
  const weight=list=>list.reduce((n,l)=>n+C.volume(l,C.cfgFor(exObj(l.exId),settings.coach||{},logs)),0);
  const deltaText=(a,b)=>a===b?'同じ':a>b?'+ '+number(a-b):'− '+number(b-a);
  function review(day){
    const list=span(day,day);
    if(!list.length)return '';
    const tips=list.map(l=>{
      const ex=exObj(l.exId);
      if(!ex)return '';
      const cfg=C.cfgFor(ex,settings.coach||{},logs);
      cfg.lt=l.lt||cfg.lt;
      const prev=C.lastEntry(logs,l.exId,day,cfg,l.form||'').same;
      const j=C.judge(l,cfg);
      const focus=({pain:'痛みの記録あり。負荷を上げない',review:'目標回数を下回ったため重さを見直す',new:'初回の基準',up:'目標上限に到達',hold:'同じ重量で反復',rep:'自重で回数を伸ばす'})[j.kind]||j.reason;
      const change=actual(l).some(s=>s.bw)?'自重 '+actual(l).reduce((sum,s)=>sum+s.r,0)+'回':prev && sets([prev])===sets([l]) ? '前回比 '+deltaText(weight([l]),weight([prev]))+' kg' : prev?'前回 '+sets([prev])+'セット':'比較の基準';
      return `<div class="v6-row"><div><b>${safe(ex.name)}</b><small>${safe(focus)}</small>${baseline(l)}</div><span>${safe(change)}</span></div>`;
    }).join('');
    return `<details class="v6-review"><summary>${md(day)} の振り返り<span>本番 ${sets(list)} セット</span></summary>${tips}<p>同じフォーム・重量区分・セット数の前回と負荷量を比較。マシンの違いは考慮していません。</p></details>`;
  }
  function week(end){
    const start=C.addDays(end,-6), entries=span(start,end);
    const meals7=Array.from({length:7},(_,i)=>mealEatenOn(C.addDays(start,i))).filter(x=>x.rowsOn.length);
    const body=bw.filter(x=>x.date>=start&&x.date<=end&&!x.ref&&+x.kg>0);
    const mean=(rows,f)=>rows.length?rows.reduce((n,r)=>n+f(r),0)/rows.length:null;
    return {entries,days:new Set(entries.map(l=>l.date)).size,food:meals7.length,
      kcal:mean(meals7,x=>x.kcal),protein:mean(meals7,x=>x.proteinG),
      kg:mean(body,x=>+x.kg),fat:mean(body.filter(x=>+x.bf>0),x=>+x.bf),body:body.length};
  }
  function report(end){
    const a=week(end),b=week(C.addDays(end,-7));
    const focus=C.focusOf(settings.coach);
    const targets=l=>C.cfgFor(exObj(l.exId),settings.coach||{},logs).targets;
    const forTarget=(entries,t)=>entries.filter(l=>exObj(l.exId)&&targets(l).includes(t));
    const rows=focus.map(t=>{
      const entries=forTarget(a.entries,t);
      const n=sets(entries),old=sets(forTarget(b.entries,t));
      const byName=new Map();
      for(const l of entries) {
        const name=exName(l.exId);
        byName.set(name,(byName.get(name)||0)+actual(l).length);
      }
      const names=[...byName].map(([name,k])=>safe(name)+' × '+k).join('、');
      return `<details class="target97"><summary><b>${safe(t)}</b><span>${n} セット</span><em>${old===n?'±0':diff(n,old)}</em></summary>
        <p>${names||'直近7日の本番記録なし'}<br>前の7日間　${old}セット</p></details>`;
    }).join('');
    const change=(key,unit)=>a[key]==null||b[key]==null?'比較待ち':diff(a[key],b[key])+unit;
    return `<section class="cc-home v6-week"><div class="cc-eyebrow">直近7日間　${md(C.addDays(end,-6))} – ${md(end)}</div>
      <div class="ar-numbers">${metric('トレーニング',a.days,'日')}${metric('本番セット',sets(a.entries),'セット')}${metric('平均摂取量',number(a.kcal),'kcal')}${metric('平均タンパク質',number(a.protein),'g')}${metric('平均体重',number(a.kg),'kg')}${metric('平均体脂肪率',number(a.fat),'%')}</div>
      <p>食事 ${a.food}日分・体重 ${a.body}件の平均。未記録は除外。</p>
      <div class="v6-row"><b>前の7日間との差</b><span>体重 ${change('kg',' kg')}<br>食事 ${change('kcal',' kcal')}</span></div>
      </section><section class="cc-home priority97"><div class="cc-eyebrow">重点${focus.length}部位　／　直近7日間</div><div class="v6-row"><small>タップで種目の内訳</small><span>本番数　　前週差</span></div>${rows}<p>種目から推定。アップとふくらはぎの種目は重点集計から除外。脚と臀筋の両方を使う種目は両方に加算。全体のセット数は重複なし。</p></section>`;
  }
  function silhouette(back,colors){
    const path=(name,d)=>`<path d="${d}" fill="${colors[name]}" stroke="#12332b" stroke-width="1.3"/>`;
    const half=`<path d="M50 24L57 24 59 31 74 36 81 49 84 68 89 86 94 102 90 111 84 106 81 91 73 76 69 61 65 76 69 94 69 116 66 136 68 148 62 175 67 182 56 182 54 152 52 133 50 103Z" fill="#456758"/>
      ${path('肩','M60 33Q78 31 80 51L70 53Q69 40 60 33Z')}
      ${path('腕','M70 54L80 51 83 69 88 86 89 96 84 98 74 77Z')}
      ${back?path('背中','M51 30L60 33 69 46 69 61 62 76 52 68Z')+path('脚','M51 79L64 76Q73 90 66 99L52 98Z'):
      path('胸','M51 37Q68 32 69 51L65 58 51 57Z')+path('腹','M51 59L66 60 63 76 65 83 52 92Z')}
      ${path('脚',back?'M52 100L68 101 65 131 55 132Z':'M52 96L65 85Q72 104 65 131L55 131Z')}
      ${path('脚','M55 137L65 136Q70 149 61 170L57 170Z')}`;
    return `<svg viewBox="0 0 100 188" aria-hidden="true"><ellipse cx="50" cy="15" rx="10" ry="13" fill="#7c9487"/>${half}<g transform="translate(100 0) scale(-1 1)">${half}</g></svg>`;
  }
  function recovery(end){
    const colors={},labels=['直近・高負荷','回復中の目安','候補','間隔あり','記録なし'];
    const palette=['#ff947c','#efc670','#68d9a7','#c7dcd2','#587569'];
    const ck=settings.coach?.checkin;
    const rows=groups.map(g=>{
      const list=logs.filter(l=>l.date<=end&&part(l)===g&&actual(l).length);
      const last=list.map(l=>l.date).sort().at(-1);
      const days=last?C.dayDiff(last,end):null;
      const n=sets(list.filter(l=>l.date===last));
      const sore=ck?.date===end && ck.sore?.includes(g);
      const idx=sore?1:!last?4:days<=1&&n>=6?0:days<=2?1:days<8?2:3;
      colors[g]=palette[idx];
      return `<div class="v6-row"><b><i style="background:${colors[g]}"></i>${g}</b><span>${last?(days?days+'日前':'今日')+'・'+n+'セット':'—'}</span><small>${sore?'筋肉痛あり':labels[idx]}</small></div>`;
    }).join('');
    return `<section class="cc-home v6-map"><div class="cc-eyebrow">部位別の負荷と回復の目安</div><div class="v6-body">${silhouette(false,colors)}${silhouette(true,colors)}</div>${rows}<p>最終日の本番セットと経過日数から推定。今日・昨日に6セット以上で赤、2日前までと筋肉痛ありは黄、3〜7日前は緑。体の回復を測定した値ではありません。</p></section>`;
  }
  // Estimate total reps with the nearest previous sessions at similar load.
  function baseline(l){
    const rows=actual(l);
    if(!rows.length||rows.some(s=>s.bw||!s.w))return '';
    const avg=r=>r.reduce((n,s)=>n+Number(s.w),0)/r.length;
    const sum=r=>r.reduce((n,s)=>n+Number(s.r),0);
    const w=avg(rows);
    const samples=logs.filter(p=>p.exId===l.exId&&p.date<l.date&&C.condOf(p)===C.condOf(l))
      .map(p=>({date:p.date,r:actual(p)})).filter(p=>p.r.length===rows.length && p.r.every(s=>s.w>0&&!s.bw))
      .map(p=>({...p,dist:Math.abs(avg(p.r)-w)/w,age:C.dayDiff(p.date,l.date)}))
      .filter(p=>p.dist<=0.1 && p.age<=180).sort((a,b)=>a.dist-b.dist||a.age-b.age).slice(0,3);
    if(samples.length<3)return '';
    const wt=p=>1/(0.05+p.dist+p.age/1000);
    const pred=Math.round(samples.reduce((n,p)=>n+wt(p)*sum(p.r),0)/samples.reduce((n,p)=>n+wt(p),0));
    return `<small>近い負荷の3記録から予測 ${pred}回・実績 ${sum(rows)}回</small>`;
  }
  function photos(a,b){
    if(!a || !b || a.id===b.id)return '';
    if(a.date>b.date)[a,b]=[b,a];
    const bodyAt=d=>bw.filter(x=>!x.ref&&x.date<=d&&C.dayDiff(x.date,d)<=6&&x.kg>0).sort((x,y)=>x.date.localeCompare(y.date)).at(-1);
    const first=bodyAt(a.date),last=bodyAt(b.date);
    const change=first&&last&&first.date!==last.date ? '体重 '+diff(+last.kg,+first.kg)+' kg'+(first.bf>0&&last.bf>0?' ／ 体脂肪率 '+diff(+last.bf,+first.bf)+' pt':''):'各撮影日までの7日間に別々の体重記録があると差を表示';
    const period=span(C.addDays(a.date,1),b.date);
    return `<div class="v6-compare"><div class="v6-blend"><img alt="前の写真" src="${safe(a.data)}"><img alt="後の写真" src="${safe(b.data)}"></div>
      <input type="range" min="0" max="100" value="50" aria-label="写真の比較位置">
      <div class="v6-row"><span>${md(a.date)} 撮影</span><span>${md(b.date)} 撮影</span></div>
      <p>${safe(change)}<br>比較期間のトレーニング ${new Set(period.map(l=>l.date)).size}日・本番${sets(period)}セット</p>
      <p>同じ角度・距離で撮影すると比べやすくなります。写真はこの端末だけに保存。</p></div>`;
  }
  function outlook(menu){
    if(!menu?.items?.length)return '';
    return `<details class="v6-review v6-next"><summary>次回の候補<span>${safe(menu.part)}・${menu.items.length}種目</span></summary>
      ${menu.items.map(it=>`<div class="v6-row"><div><b>${safe(it.name)}</b><small>${safe(it.reason)}</small></div><span>${it.w==null?'重量未定':it.lt==='bw'?'自重':(it.lt==='one'?'片手':'')+number(it.w)+' kg'}<br>${it.repMin}〜${it.repMax}回</span></div>`).join('')}</details>`;
  }
  function recent(day){
    const last=logs.filter(l=>l.date<day&&actual(l).length).map(l=>l.date).sort().at(-1);
    return last?review(last):'';
  }
  window.AtlasInsights={review,recent,outlook,report,recovery,photos,baseline};
})();
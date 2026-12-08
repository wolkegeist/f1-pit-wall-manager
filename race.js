/* Race engine + race mode UI. Uses window.G (set by index.html) and window.TRACKS. */
(function(){
const N=400;
const CW={1:1.1,2:1.4,3:1.8,4:2.3,5:2.9};
const TY={S:"Soft",M:"Medium",H:"Hard",I:"Intermediate",W:"Wet"};
const TYC={S:"#ff4d4d",M:"#ffd23f",H:"#f2f2f2",I:"#2fd36b",W:"#4aa8ff"};
const MODES={push:["Tấn công",-.28,1.25,-9],bal:["Cân bằng",0,1,1],save:["Giữ lốp",.32,.78,6]};
let R=null, raf=0, lastFrame=0, uiTick=0;
const P=()=>window.G;
const tr=i=>window.TRACKS[i];
const cnum=(t,c)=>c==="S"?t.cmp[2]:c==="M"?t.cmp[1]:c==="H"?t.cmp[0]:0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/* time-fraction tables per track */
const CT={};
function ctab(t){if(CT[t.id])return CT[t.id];const a=[0];for(let i=0;i<N;i++)a.push(a[i]+1/t.v[i]);const tot=a[N];const r=a.map(x=>x/tot);CT[t.id]=r;return r}
function idxAt(t,f){const a=ctab(t);f=((f%1)+1)%1;let lo=0,hi=N;while(hi-lo>1){const mid=(lo+hi)>>1;if(a[mid]<=f)lo=mid;else hi=mid}return lo+(f-a[lo])/((a[lo+1]-a[lo])||1)}
function ptAt(t,x){const i=Math.floor(x)%N,j=(i+1)%N,u=x-Math.floor(x);return [t.p[i][0]+(t.p[j][0]-t.p[i][0])*u,t.p[i][1]+(t.p[j][1]-t.p[i][1])*u]}
/* setup */
function ideal(t){const avg=t.v.reduce((a,b)=>a+b,0)/N;const street=t.sc>=.5;return {df:clamp(Math.round(10-(avg-170)/10),1,10),rh:street?7:clamp(4+Math.round(t.stress/2),1,10),su:clamp(Math.round(3+t.stress),1,10)}}
function setupMatch(t,s){const i=ideal(t);return clamp(Math.round(100-(Math.abs(s.df-i.df)*5+Math.abs(s.rh-i.rh)*3.5+Math.abs(s.su-i.su)*3.5)),40,100)}
/* tyre model */
function wearRate(t,c,mode,df){let w=c==="I"?2.1:c==="W"?1.8:CW[cnum(t,c)];w*= (0.6+t.abr*.12)*(0.7+t.stress*.1)*1.4;w*=MODES[mode][2];w*=1-(df-5)*.02;return w}
const lapPen=w=>w<70?w*.012:.84+(w-70)**2*.004;
function compOff(t,c,wet){if(c==="I")return wet>.4?0+(1-wet)*1.5:2+(.4-wet)*10;if(c==="W")return wet>.75?0:2.5+(.75-wet)*10;return (3-cnum(t,c))*.4+(wet>.25?wet*12:0)}
function basePace(t,perf){return t.base*(1+(95-perf)*.0012)}
/* plan prediction (no traffic) */
function predict(t,laps,plan,perf,df){let tot=0,w=0,si=0,fuel=1;for(let l=1;l<=laps;l++){const st=plan[si];tot+=basePace(t,perf)+compOff(t,st.c,0)+lapPen(w)+fuel*1.6;w+=wearRate(t,st.c,"bal",df);fuel-=1/laps;if(l===st.to&&si<plan.length-1){tot+=t.pit;si++;w=0}}return tot}
function bestPlan(t,laps,perf,df){const C=["S","M","H"];let best=null;const tryP=p=>{if(new Set(p.map(x=>x.c)).size<2)return;const v=predict(t,laps,p,perf,df);if(!best||v<best.v)best={p:p.map(x=>({...x})),v}};
  for(const a of C)for(const b of C){for(let x=Math.ceil(laps*.2);x<=laps*.8;x++)tryP([{c:a,to:x},{c:b,to:laps}])}
  for(const a of C)for(const b of C)for(const c of C){const st=Math.max(1,Math.round(laps/24));for(let x=Math.ceil(laps*.15);x<laps*.6;x+=st)for(let y=x+Math.ceil(laps*.15);y<laps*.88;y+=st)tryP([{c:a,to:x},{c:b,to:y},{c:c,to:laps}])}
  return best}
function tyreLife(t,c,df){return Math.round(70/wearRate(t,c,"bal",df))}
/* ---- race engine ---- */
function newRace(round,opts){
  const g=P(),S=g.S(),t=tr(round);
  const laps=Math.max(5,Math.round(t.laps*opts.len));
  const sel=opts.sel||g.myLine();
  const entries=Object.entries(S.line).flatMap(([tid,ds])=>(tid===S.team?sel:ds).map(id=>({id,tid})));
  const cars=entries.map(e=>{const d=g.D(e.id),mine=e.tid===S.team;const setup=mine?S.setup:ideal(t);const sm=mine?setupMatch(t,setup):88+g.rnd()*8;
    let perf=g.carScore(e.tid)*.64+g.ovr(d)*.36+(sm-90)*.06;if(mine)perf+=S.dept.pit*.05+S.dept.sim*.08;
    const bp=bestPlan(t,laps,perf,setup.df);let plan=mine&&opts.plans&&opts.plans[e.id]?opts.plans[e.id].map(x=>({...x})):bp.p;
    if(!mine&&g.rnd()<.4){plan=plan.map(x=>({...x,to:x.to===laps?laps:clamp(x.to+Math.round(g.gauss()*3),2,laps-2)}))}
    const health=mine?Math.min(...S.comp.map(c=>c.h)):85;
    return {id:e.id,tid:e.tid,mine,code:d.n.split(" ").pop().slice(0,3).toUpperCase(),perf,df:setup.df,cons:d.st[2],plan,si:0,c:plan[0].c,w:0,age:0,used:new Set([plan[0].c]),mode:"bal",ers:100,fuel:1,lap:0,start:0,end:0,cross:[0],last:0,best:0,times:[],pits:0,dnf:false,fin:false,box:null,pen:0,rel:g.T(e.tid)&&S.car[e.tid][5],health,q:0,gp:0}});
  /* qualifying */
  cars.forEach(c=>c.q=c.perf+g.gauss()*1.1-(c.mine?S.gridPen||0:0));
  cars.sort((a,b)=>b.q-a.q);
  cars.forEach((c,i)=>{c.gp=i+1;c.start=i*.22;c.cross[0]=c.start});
  const rainOn=g.rnd()<t.rain*1.3;const rs=Math.round(laps*(.2+g.rnd()*.5));
  const r={round,t,laps,cars,time:0,leadLap:0,sc:0,scEnd:0,wet:0,wetT:0,rain:rainOn?{s:rs,e:rs+Math.round(laps*(.15+g.rnd()*.25)),k:.55+g.rnd()*.45}:null,ev:[],done:false,dry:true,sel:0};
  cars.forEach(c=>nextLap(r,c,true));
  ev(r,"Đèn tắt! "+cars[0].code+" xuất phát từ pole tại GP "+t.gp+".");
  return r;
}
function ev(r,txt,cls){r.ev.unshift({lap:Math.max(1,r.leadLap),txt,cls:cls||""});if(r.ev.length>60)r.ev.pop()}
function nextLap(r,c,first){
  const g=P(),t=r.t;
  let lt=basePace(t,c.perf)+compOff(t,c.c,r.wet)+lapPen(c.w)+c.fuel*1.6+MODES[c.mode][1]+g.gauss()*(.15+(100-c.cons)/100*.6);
  if(c.ers<8)lt+=.35;
  if(first)lt+=2.5+g.gauss()*.6;
  if(c.pitNow){lt+=r.sc?t.pit*.55:t.pit;lt+=c.mine?(3.2-P().S().dept.pit*.18+Math.abs(g.gauss())*.4):(2.4+Math.abs(g.gauss())*.5);c.pitNow=false}
  let end=c.start+lt;
  const ahead=r.cars.filter(o=>o!==c&&!o.dnf&&!o.fin&&o.lap===c.lap&&o.start<=c.start&&o.end>0).sort((a,b)=>b.start-a.start)[0];
  if(r.sc){end=Math.max(c.start+t.base*1.35,ahead?ahead.end+.9:0)}
  else if(ahead&&end<ahead.end+.25&&c.start-ahead.start<1.2){
    const zone=t.zones.length?.12:0;const p=clamp(.22+(ahead.end-end)*.35+zone+(c.mode==="push"&&c.ers>20?.12:0)-(t.ovd-2)*.11,.04,.9);
    if(g.rnd()<p){if(c.lap>0&&!first)ev(r,c.code+" vượt "+ahead.code+" (vòng "+(c.lap+1)+")",c.mine||ahead.mine?"me":"")}else end=ahead.end+.3+g.rnd()*.35}
  c.end=end;c.cur=lt;
}
function crossLine(r,c){
  const g=P(),t=r.t,S=g.S();
  const lt=c.end-c.start;c.lap++;c.cross[c.lap]=c.end;
  if(c.lap>0){c.last=lt;c.times.push(lt);if(!c.best||lt<c.best)c.best=lt}
  c.w+=wearRate(t,c.c,c.mode,c.df)*(r.sc?.35:1)*(r.wet>.4&&"SMH".includes(c.c)?1.6:1);c.age++;c.fuel=Math.max(0,c.fuel-1/r.laps);
  c.ers=clamp(c.ers+MODES[c.mode][3]+(r.sc?10:0),0,100);
  /* leader events */
  if(c.lap>r.leadLap){r.leadLap=c.lap;leaderTick(r)}
  if(r.finished||c.lap>=r.laps){c.fin=true;c.ft=c.end;if(!r.finished){r.finished=true;ev(r,"Cờ ca-rô! "+c.code+" thắng GP "+t.gp+".","me")}checkDone(r);return}
  /* failure */
  const pf=((100-(c.rel||80))/320+.012+(c.mine?(100-c.health)/900:0))/r.laps*(r.cars.length>0?1:1);
  if(g.rnd()<pf){c.dnf=true;c.dnfLap=c.lap;ev(r,c.code+" bỏ cuộc (DNF) ở vòng "+c.lap+".",c.mine?"bad":"");if(!r.sc&&g.rnd()<.5){r.sc=1;r.scEnd=r.leadLap+3;ev(r,"SAFETY CAR được tung ra.","sc")}checkDone(r);return}
  /* pit decisions */
  const left=r.laps-c.lap;let want=null;
  if(c.box){want=c.box;c.box=null}
  else if(!c.mine||c.auto){
    if(r.wet>.45&&"SMH".includes(c.c))want=r.wet>.85?"W":"I";
    else if(r.wet<.22&&"IW".includes(c.c))want=left>t.laps*.35?"M":"S";
    else if(r.scNew&&c.w>28&&left>5&&c.si<c.plan.length-1)want=c.plan[c.si+1].c;
    else if(c.si<c.plan.length-1&&c.lap>=c.plan[c.si].to&&r.wet<.4)want=c.plan[c.si+1].c;
    else if(c.w>92&&left>3)want=left>t.laps*.4?"H":"M";
    else if(left===2&&r.dry&&c.used.size<2&&"SMH".includes(c.c))want=c.c==="S"?"M":"S";
  } else {
    if(c.si<c.plan.length-1&&c.lap>=c.plan[c.si].to&&!(r.wet>.45&&"SMH".includes(c.plan[c.si+1].c)))want=c.plan[c.si+1].c;
  }
  if(want&&left>0){if(c.si<c.plan.length-1&&want===c.plan[c.si+1].c)c.si++;c.c=want;c.w=0;c.age=0;c.used.add(want);c.pits++;c.pitNow=true;ev(r,c.code+" vào pit, lắp "+TY[want]+".",c.mine?"me":"")}
  c.start=c.end;nextLap(r,c,false);
}
function leaderTick(r){
  const g=P(),t=r.t;r.scNew=false;
  if(r.sc&&r.leadLap>=r.scEnd){r.sc=0;ev(r,"Safety Car vào pit, đua tiếp!","sc")}
  else if(!r.sc&&r.leadLap>1&&r.leadLap<r.laps-2&&g.rnd()<t.sc/Math.max(20,r.laps)*.9){r.sc=1;r.scNew=true;r.scEnd=r.leadLap+3;ev(r,"SAFETY CAR: có sự cố trên đường đua.","sc")}
  if(r.rain){const tg=r.leadLap>=r.rain.s&&r.leadLap<r.rain.e?r.rain.k:0;const before=r.wet;r.wet=clamp(r.wet+Math.sign(tg-r.wet)*Math.min(.22,Math.abs(tg-r.wet)),0,1);if(r.wet>.3)r.dry=false;
    if(before<.3&&r.wet>=.3)ev(r,"Trời bắt đầu mưa! Đường trơn, cân nhắc lốp Intermediate.","sc");if(before>.3&&r.wet<=.3)ev(r,"Mưa đã tạnh, đường đang khô dần.","sc")}
}
function checkDone(r){if(r.cars.every(c=>c.dnf||c.fin)){r.done=true;classify(r)}}
function classify(r){
  const fin=r.cars.filter(c=>c.fin).sort((a,b)=>b.lap-a.lap||a.ft-b.ft);
  fin.forEach(c=>{if(r.dry&&c.used.size<2&&[...c.used].every(x=>"SMH".includes(x))){c.dsq=true;ev(r,c.code+" bị loại khỏi kết quả: không dùng đủ 2 loại lốp khô.","bad")}});
  const ok=fin.filter(c=>!c.dsq),out=r.cars.filter(c=>c.dnf).sort((a,b)=>b.dnfLap-a.dnfLap).concat(fin.filter(c=>c.dsq));
  r.order=ok.concat(out);
}
function step(r,dt){
  const until=r.time+dt;
  for(let guard=0;guard<5000;guard++){
    let nx=null;for(const c of r.cars){if(c.dnf||c.fin)continue;if(c.end<=until&&(!nx||c.end<nx.end))nx=c}
    if(!nx)break;r.time=nx.end;crossLine(r,nx);
  }
  r.time=until;
}
function instant(round,opts){const r=newRace(round,Object.assign({len:.25},opts||{}));r.cars.forEach(c=>{if(c.mine)c.auto=true});while(!r.done)step(r,600);return toResult(r)}
function toResult(r){return {gp:r.t.gp,round:r.round,wet:!r.dry,laps:r.laps,rows:r.order.map((c,i)=>({id:c.id,tid:c.tid,pos:c.dnf||c.dsq?null:i+1,dnf:c.dnf,dsq:!!c.dsq,best:c.best,pits:c.pits}))}}
/* ---- UI ---- */
const esc=s=>P().esc(s);
function trackSvg(t,opt){
  const d="M"+t.p.map(p=>p.join(",")).join("L")+"Z";
  const seg=(a,b)=>{let pts=[];for(let i=a;i!==b;i=(i+1)%N)pts.push(t.p[i]);pts.push(t.p[b]);return "M"+pts.map(p=>p.join(",")).join("L")};
  const nrm=i=>{const a=t.p[(i+N-2)%N],b=t.p[(i+2)%N];const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return [dy/l,-dx/l]};
  const cx=t.p.reduce((s,p)=>s+p[0],0)/N,cy=t.p.reduce((s,p)=>s+p[1],0)/N;
  const out=i=>{const n=nrm(i),p=t.p[i];const s=((p[0]-cx)*n[0]+(p[1]-cy)*n[1])>0?1:-1;return [n[0]*s,n[1]*s]};
  let h=`<path d="${d}" fill="none" stroke="#2a323c" stroke-width="30" stroke-linejoin="round"/>`;
  const secC=["#ff5148","#4aa8ff","#ffd23f"],sb=[0,t.sec[0],t.sec[1],0];
  for(let k=0;k<3;k++)h+=`<path d="${seg(sb[k],sb[k+1]===0?N-1:sb[k+1])}" fill="none" stroke="${secC[k]}" stroke-opacity=".55" stroke-width="5" stroke-linejoin="round"/>`;
  t.zones.forEach((z,k)=>{h+=`<path d="${seg(z[0],z[1])}" fill="none" stroke="#2fd36b" stroke-width="14" stroke-opacity=".45" stroke-linecap="round"/>`;const mi=(z[0]+((z[1]-z[0]+N)%N)/2|0)%N,o=out(mi),p=t.p[mi];if(opt.labels)h+=`<text x="${p[0]+o[0]*44}" y="${p[1]+o[1]*44}" class="zl" text-anchor="middle">Overtake ${k+1}</text>`});
  /* pit lane */
  const pl=[];for(let i=-14;i<=10;i++){const j=(i+N)%N,o=out(j);pl.push([t.p[j][0]-o[0]*24,t.p[j][1]-o[1]*24])}
  h+=`<path d="M${pl.map(p=>p.join(",")).join("L")}" fill="none" stroke="#93a0ad" stroke-width="4" stroke-dasharray="8 6"/>`;
  const s0=t.p[0],n0=nrm(0);h+=`<line x1="${s0[0]-n0[0]*22}" y1="${s0[1]-n0[1]*22}" x2="${s0[0]+n0[0]*22}" y2="${s0[1]+n0[1]*22}" stroke="#fff" stroke-width="6"/>`;
  if(opt.labels){t.corners.forEach(c=>{const o=out(c.i),p=t.p[c.i];const lx=p[0]+o[0]*34,ly=p[1]+o[1]*34;h+=`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#e8edf2"/><text x="${lx}" y="${ly}" class="cl" text-anchor="${o[0]>.3?"start":o[0]<-.3?"end":"middle"}" dominant-baseline="middle">T${c.t}${c.n&&opt.names?" "+esc(c.n):""}</text>`});
    [[t.sec[0],"S2"],[t.sec[1],"S3"]].forEach(([i,l])=>{const o=out(i),p=t.p[i];h+=`<text x="${p[0]-o[0]*40}" y="${p[1]-o[1]*40}" class="sl" text-anchor="middle">${l}</text>`});
    h+=`<text x="${s0[0]-out(0)[0]*58}" y="${s0[1]-out(0)[1]*58}" class="sl" text-anchor="middle">Pit</text>`}
  const xs=t.p.map(p=>p[0]),ys=t.p.map(p=>p[1]),pad=90,x0=Math.min(...xs)-pad,y0=Math.min(...ys)-pad,w=Math.max(...xs)-Math.min(...xs)+pad*2,hh=Math.max(...ys)-Math.min(...ys)+pad*2;
  return `<svg viewBox="${x0} ${y0} ${w} ${hh}" style="aspect-ratio:${(w/hh).toFixed(3)}" class="trk" preserveAspectRatio="xMidYMid meet">${h}<g id="cars"></g></svg>`;
}
const fmt=s=>{if(!isFinite(s)||s<=0)return"–";const m=Math.floor(s/60),x=(s%60).toFixed(3);return (m?m+":":"")+(m&&x<10?"0":"")+x};
function view(){
  const g=P(),S=g.S();
  if(S.round>=24)return `<h1>Mùa giải đã kết thúc</h1><p class="sub">Bấm "Đổi đội" để chơi mùa mới.</p>`;
  if(R&&R.phase==="live")return liveView();
  if(R&&R.phase==="done")return doneView();
  return preView();
}
function pre(){const g=P(),S=g.S();if(!R||R.round!==S.round||R.phase==="saved"){const t=tr(S.round);R={phase:"pre",round:S.round,tab:"xe",len:.25,sel:g.myLine().slice(),plans:{},names:true};}return R}
function preView(){
  const g=P(),S=g.S(),st=pre(),t=tr(S.round),idl=ideal(t),sm=setupMatch(t,S.setup);
  const tabs=[["xe","1. Review xe và setup"],["td","2. Chọn tay đua"],["cl","3. Chiến thuật lốp và pit"]];
  let body="";
  if(st.tab==="xe"){body=`<div class="grid"><div class="p c6"><h2>Setup cho ${esc(t.gp)}</h2>
   ${[["df","Lực ép (downforce)","Thấp: nhanh trên thẳng · Cao: bám cua, đỡ mòn lốp"],["rh","Chiều cao gầm","Thấp: nhiều lực ép sàn · Cao: an toàn qua kerb, mặt đường xóc"],["su","Độ cứng hệ treo","Mềm: bám mặt xóc · Cứng: phản hồi nhanh ở cua tốc độ cao"]].map(([k,l,h])=>`<div style="margin:10px 0"><div class="row" style="justify-content:space-between"><label for="su-${k}">${l}</label><span class="num" style="font-size:20px">${S.setup[k]}<span class="mut sm"> / kỹ sư đề xuất ${idl[k]}</span></span></div><input type="range" min="1" max="10" id="su-${k}" data-su="${k}" value="${S.setup[k]}" style="width:100%;padding:0"><span class="sm mut">${h}</span></div>`).join("")}
   <div class="row" style="justify-content:space-between;margin-top:8px"><span>Độ khớp setup: <b class="num ${sm>=85?"g":sm>=70?"y":"r"}" style="font-size:22px">${sm}%</b></span><button data-ra="ideal">Dùng đề xuất kỹ sư</button></div></div>
   <div class="p c6"><h2>Tình trạng linh kiện</h2><div class="scroll"><table><thead><tr><th>Linh kiện</th><th class="n">Độ bền</th><th class="n">Đã dùng</th><th></th></tr></thead><tbody>${S.comp.map((c,i)=>`<tr><td>${c.n}</td><td class="n ${c.h<45?"r":c.h<70?"y":"g"}">${Math.round(c.h)}%</td><td class="n ${c.u>=c.max?"r":""}">${c.u}/${c.max}</td><td><button data-ra="comp" data-k="${i}">Thay (${g.m(c.c)})</button></td></tr>`).join("")}</tbody></table></div>
   <p class="note">Độ bền thấp làm tăng nguy cơ bỏ cuộc. Dùng quá số bộ cho phép bị lùi 10 bậc xuất phát (giá trị giới hạn là của game). ${S.gridPen?`<b class="y">Đang bị phạt lùi ${S.gridPen} bậc.</b>`:""}</p></div>
   ${trackCard(t)}</div>`}
  if(st.tab==="td"){const pool=g.myLine().concat(S.reserve&&!g.teamOf(S.reserve)?[S.reserve]:[]);
   body=`<div class="p"><h2>Chọn 2 tay đua thi đấu</h2><p class="sub">Tay đua dự bị có thể thay một tay đua chính ở chặng này. Đường phố đề cao racecraft và consistency, đường tốc độ cao đề cao pace.</p><div class="scroll"><table><thead><tr><th></th><th>Tay đua</th><th class="n">Pace</th><th class="n">Race</th><th class="n">Cons</th><th class="n">Wet</th><th class="n">Tyre</th><th class="n">Hợp đường đua</th></tr></thead><tbody>${pool.map(id=>{const d=g.D(id),fit=Math.round(t.sc>=.5?(d.st[1]+d.st[2])/2:t.stress>=4?(d.st[0]+d.st[5])/2:d.st[0]);return `<tr><td><input type="checkbox" data-sel="${id}" ${st.sel.includes(id)?"checked":""} style="width:22px;min-height:22px" aria-label="Chọn ${esc(d.n)}"></td><td><span class="tn">${g.av(id,36,S.team)}<span>${esc(d.n)}${d.num?` <span class="mut sm">#${d.num}</span>`:""}${g.myLine().includes(id)?"":' <span class="tag">dự bị</span>'}</span></span></td>${[0,1,2,4,5].map(k=>`<td class="n">${d.st[k]}</td>`).join("")}<td class="n"><b>${fit}</b></td></tr>`}).join("")}</tbody></table></div>
   <div class="row" style="margin-top:12px"><label for="resv" class="sm mut">Tay đua dự bị</label><select id="resv" data-ra="resv">${S.free.map(id=>`<option value="${id}" ${S.reserve===id?"selected":""}>${esc(g.D(id).n)} (${g.ovr(g.D(id))})</option>`).join("")}</select></div></div>`}
  if(st.tab==="cl"){const laps=Math.max(5,Math.round(t.laps*st.len));
   body=`<div class="grid"><div class="p c4"><h2>Dữ liệu lốp ${esc(t.gp)}</h2><table><thead><tr><th>Lốp</th><th>Hợp chất</th><th class="n">Tuổi thọ*</th></tr></thead><tbody>${["S","M","H"].map(c=>`<tr><td><span class="ty" style="--c:${TYC[c]}">${c}</span> ${TY[c]}</td><td>C${cnum(t,c)}</td><td class="n">${tyreLife(t,c,S.setup.df)} vòng</td></tr>`).join("")}</tbody></table>
   <div class="sb"><span>Mài mòn mặt đường</span><div class="bar"><i style="width:${t.abr*20}%;background:var(--yel)"></i></div><b>${t.abr}</b></div><div class="sb"><span>Ứng suất lốp</span><div class="bar"><i style="width:${t.stress*20}%;background:var(--red)"></i></div><b>${t.stress}</b></div>
   <p class="note">*Số vòng tới khi mòn 70%, ở chế độ cân bằng và setup hiện tại. Mất ${t.pit} giây mỗi lần vào pit. Khả năng Safety Car ${Math.round(t.sc*100)}%, mưa ${Math.round(t.rain*100)}%.</p>
   <label for="len" class="sm mut">Độ dài chặng</label> <select id="len" data-ra="len">${[[.25,"25% (sim nhanh)"],[.5,"50%"],[1,"100% (đủ vòng)"]].map(([v,l])=>`<option value="${v}" ${st.len==v?"selected":""}>${l} · ${Math.max(5,Math.round(t.laps*v))} vòng</option>`).join("")}</select><p class="sm mut">Ở tốc độ 1x cả chặng xem trong khoảng 1,5 phút.</p></div>
   <div class="p c8">${st.sel.map(id=>planEditor(id,t,laps)).join("")}</div></div>`}
  return `<h1>GP ${esc(t.gp)} · chặng ${S.round+1}/24</h1><p class="sub">${esc(t.name)}${t.date?" · "+t.date:""} · ${t.km} km · ${t.laps} vòng</p>
  <div class="row" style="margin-bottom:14px">${tabs.map(([k,l])=>`<button data-ra="tab" data-k="${k}" class="${st.tab===k?"on":""}" style="${st.tab===k?"border-color:var(--grn);color:var(--grn)":""}">${l}</button>`).join("")}<span style="flex:1"></span><button data-ra="quick">Mô phỏng nhanh</button><button class="pri" data-ra="start" ${st.sel.length!==2?"disabled":""}>Bắt đầu đua ▸</button></div>${body}`;
}
function trackCard(t){return `<div class="p c12"><div class="row" style="justify-content:space-between"><h2>Bản đồ ${esc(t.name)}</h2><label class="row sm"><input type="checkbox" data-ra="names" ${R.names?"checked":""} style="width:20px;min-height:20px"> Hiện tên khúc cua</label></div><div class="mapw">${trackSvg(t,{labels:true,names:R.names})}</div><p class="note">Đường đua vẽ từ tọa độ thật (bộ dữ liệu f1-circuits, MIT). Số và vị trí khúc cua, vùng vượt, sector được tính từ hình học đường đua nên chỉ gần đúng.</p></div>`}
function planEditor(id,t,laps){const g=P(),S=g.S(),d=g.D(id);const perf=g.carScore(S.team)*.64+g.ovr(d)*.36;
  if(!R.plans[id]||R.plans[id][R.plans[id].length-1].to!==laps)R.plans[id]=bestPlan(t,laps,perf,S.setup.df).p;
  const pl=R.plans[id],v=predict(t,laps,pl,perf,S.setup.df),b=bestPlan(t,laps,perf,S.setup.df);
  return `<div class="node"><div class="row" style="justify-content:space-between"><h3>${esc(d.n)}</h3><span class="sm">Dự kiến <b class="num" style="font-size:18px">${fmt(v)}</b> <span class="${v-b.v<1?"g":"y"}">(${v-b.v<.05?"tối ưu":"+"+(v-b.v).toFixed(1)+" s so với tối ưu"})</span></span></div>
  <div class="stint">${pl.map((s,i)=>{const from=i?pl[i-1].to+1:1;return `<div class="st" style="flex:${s.to-from+1};--c:${TYC[s.c]}"><span>${s.c} · ${s.to-from+1}v</span></div>`}).join("")}</div>
  <div class="row" style="margin-top:8px">${pl.map((s,i)=>`<span class="row sm"><select data-pc="${id}" data-i="${i}" aria-label="Lốp stint ${i+1}">${["S","M","H"].map(c=>`<option ${s.c===c?"selected":""}>${c}</option>`).join("")}</select>${i<pl.length-1?`<span class="mut">pit vòng</span><input type="number" min="1" max="${laps-1}" value="${s.to}" data-pl="${id}" data-i="${i}" style="width:5em">`:""}</span>`).join("")}</div>
  <div class="row" style="margin-top:8px"><button data-ra="stops" data-k="${id}" data-n="1">1 stop</button><button data-ra="stops" data-k="${id}" data-n="2">2 stop</button><button data-ra="stops" data-k="${id}" data-n="3">3 stop</button><button data-ra="best" data-k="${id}">Chiến thuật tối ưu</button></div>
  ${new Set(pl.map(x=>x.c)).size<2?'<div class="alert r">Phải dùng ít nhất 2 loại lốp khô nếu đua khô, nếu không sẽ bị loại khỏi kết quả.</div>':""}</div>`}
function liveView(){const t=R.r.t;return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1 style="margin:0">GP ${esc(t.gp)}</h1><div class="row" id="lbar"></div></div>
 <div class="live"><div class="p mapp"><div class="row" id="flag" style="justify-content:space-between;margin-bottom:6px"></div><div class="mapw">${trackSvg(t,{labels:true,names:R.names})}</div></div>
 <div class="p tower"><h2>Bảng thời gian</h2><div class="scroll" id="tower"></div></div></div>
 <div class="live2"><div class="p" id="tele"></div><div class="p" id="evs"></div></div>`}
function doneView(){const g=P(),r=R.r,res=toResult(r);return `<h1>Kết quả GP ${esc(r.t.gp)}</h1><p class="sub">${r.laps} vòng${r.dry?"":" · có mưa"}. Điểm và tiền thưởng sẽ được cộng khi lưu.</p><div class="p"><div class="scroll"><table><thead><tr><th class="n">Pos</th><th>Tay đua</th><th>Đội</th><th class="n">Pit</th><th class="n">Vòng nhanh nhất</th><th class="n">Điểm</th></tr></thead><tbody>${res.rows.map((x,i)=>`<tr class="${x.tid===g.S().team?"me":""}"><td class="n">${x.pos||(x.dsq?"DSQ":"DNF")}</td><td><span class="tn">${g.av(x.id,26,x.tid)}${esc(g.D(x.id).n)}</span></td><td>${g.tname(x.tid)}</td><td class="n">${x.pits}</td><td class="n">${fmt(x.best)}</td><td class="n">${x.pos&&x.pos<=10?[25,18,15,12,10,8,6,4,2,1][x.pos-1]:0}</td></tr>`).join("")}</tbody></table></div><div class="row" style="margin-top:12px"><button class="pri" data-ra="save">Lưu kết quả và về Tổng quan</button></div></div>`}
function mount(){
  if(!R)return;
  if(R.phase==="live"){cancelAnimationFrame(raf);lastFrame=performance.now();raf=requestAnimationFrame(frame);drawLive(true)}
}
function startLive(){const g=P(),S=g.S();
  R.r=newRace(S.round,{len:R.len,sel:R.sel,plans:R.plans});R.phase="live";R.speed=1;R.paused=false;R.selCar=R.r.cars.find(c=>c.mine).id;
  const est=R.r.laps*R.r.t.base;R.k=est/90;S.gridPen=0;g.render()}
function frame(now){
  if(!R||R.phase!=="live"||!document.getElementById("cars"))return;
  const dt=Math.min(.1,(now-lastFrame)/1000);lastFrame=now;
  if(!R.paused){step(R.r,dt*R.k*R.speed)}
  drawCars();
  if(now-uiTick>300){uiTick=now;drawLive(false)}
  if(R.r.done){R.phase="done";P().render();return}
  raf=requestAnimationFrame(frame);
}
function carPos(c){const r=R.r;if(c.fin)return null;const f=c.dnf?.5:clamp((r.time-c.start)/((c.end-c.start)||1),-.03,.999);return idxAt(r.t,f)}
function drawCars(){
  const r=R.r,gEl=document.getElementById("cars");if(!gEl)return;
  if(!gEl.childElementCount){gEl.innerHTML=r.cars.map(c=>`<g id="car-${c.id}"><circle r="${c.mine?15:11}" fill="${P().T(c.tid).col}" stroke="${c.mine?"#fff":"#0a0c0f"}" stroke-width="${c.mine?4:3}"/>${c.mine?`<text y="-24" text-anchor="middle" class="cc">${c.code}</text>`:""}</g>`).join("")}
  r.cars.forEach(c=>{const el=document.getElementById("car-"+c.id);if(!el)return;const x=carPos(c);if(x==null||c.dnf){el.style.display=c.dnf?"none":"none";return}el.style.display="";const p=ptAt(r.t,x);el.setAttribute("transform",`translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`)});
}
function prog(r,c){if(c.fin)return 1e7-c.ft;if(c.dnf)return -1e3+(c.dnfLap||0);return c.lap+clamp((r.time-c.start)/((c.end-c.start)||1),-.05,1)}
function order(r){return r.cars.slice().sort((a,b)=>prog(r,b)-prog(r,a))}
function drawLive(full){
  const g=P(),r=R.r,t=r.t,o=order(r),lead=o[0];
  const lb=document.getElementById("lbar");if(!lb)return;
  lb.innerHTML=`<span class="num" style="font-size:22px">Vòng ${Math.min(r.laps,Math.max(1,lead.lap+1))}/${r.laps}</span>${[.5,1,2,4].map(s=>`<button data-ra="spd" data-k="${s}" style="${R.speed===s?"border-color:var(--grn);color:var(--grn)":""}">${s}x</button>`).join("")}<button data-ra="pause">${R.paused?"Tiếp tục":"Tạm dừng"}</button><button data-ra="skip">Tới kết quả</button>`;
  document.getElementById("flag").innerHTML=`<span class="tag ${r.sc?"y":"g"}">${r.sc?"SAFETY CAR":"Cờ xanh"}</span><span class="tag ${r.wet>.3?"pu":""}">${r.wet>.6?"Mưa lớn":r.wet>.3?"Mưa nhẹ":r.wet>0?"Ẩm ướt":"Khô ráo"} · độ ướt ${Math.round(r.wet*100)}%</span><span class="sm mut">${t.zones.length} vùng Overtake · S1 đỏ, S2 xanh, S3 vàng</span>`;
  const lt0=lead.last||r.t.base,pl=prog(r,lead);const gap=c=>{if(c===lead)return "Leader";if(c.dnf)return "DNF";const d=pl-prog(r,c);if(d>=1)return "+"+Math.floor(d)+" vòng";return "+"+Math.max(0,d*lt0).toFixed(1)};
  document.getElementById("tower").innerHTML=`<table class="tw"><tbody>${o.map((c,i)=>`<tr class="${c.mine?"me":""} ${R.selCar===c.id?"selr":""}" data-ra="selcar" data-k="${c.id}"><td class="n">${i+1}</td><td><span class="tn" style="gap:5px">${g.av(c.id,20,c.tid)}${c.code}</span>${c.gp-(i+1)>0?` <span class="g sm">▲${c.gp-(i+1)}</span>`:c.gp-(i+1)<0?` <span class="r sm">▼${i+1-c.gp}</span>`:""}</td><td class="n">${gap(c)}</td><td><span class="ty" style="--c:${TYC[c.c]}">${c.c}</span> <span class="sm mut">${c.age}</span></td><td class="n sm">${c.pits}</td></tr>`).join("")}</tbody></table>`;
  drawTele(o);
  document.getElementById("evs").innerHTML=`<h2>Diễn biến</h2>${r.ev.slice(0,12).map(e=>`<p class="sm ev ${e.cls}" style="margin:3px 0"><span class="mut">V${e.lap}</span> ${esc(e.txt)}</p>`).join("")}`;
}
function drawTele(o){
  const g=P(),r=R.r,t=r.t,c=r.cars.find(x=>x.id===R.selCar)||r.cars[0],el=document.getElementById("tele");if(!el)return;
  const pos=o.indexOf(c)+1,ahead=o[pos-2],behind=o[pos];
  if(!c.mine){el.innerHTML=`<div class="tn" style="margin-bottom:6px">${g.av(c.id,44,c.tid)}<h2 style="margin:0">${esc(g.D(c.id).n)}</h2></div><p class="sm">${g.tname(c.tid)}</p><p class="sub">Đội đối thủ: chỉ có dữ liệu timing công khai. Chọn tay đua của đội để xem telemetry đầy đủ.</p><table><tbody><tr><td>Vị trí</td><td class="n">P${pos}</td></tr><tr><td>Lốp</td><td class="n">${TY[c.c]} · ${c.age} vòng</td></tr><tr><td>Vòng gần nhất</td><td class="n">${fmt(c.last)}</td></tr><tr><td>Vòng nhanh nhất</td><td class="n">${fmt(c.best)}</td></tr><tr><td>Số lần pit</td><td class="n">${c.pits}</td></tr></tbody></table><div class="row" style="margin-top:10px">${r.cars.filter(x=>x.mine).map(x=>`<button data-ra="selcar" data-k="${x.id}">Xem ${x.code}</button>`).join("")}</div>`;return}
  const xi=carPos(c)||0,i=Math.floor(xi)%N,sp=t.v[i]*(1+(5-c.df)*.006)*(r.sc?.55:1)*(r.wet>.3?.88:1);
  const acc=t.v[(i+1)%N]-t.v[(i+N-1)%N];const thr=acc>1?100:acc<-2?0:70,brk=acc<-2?Math.min(100,Math.round(-acc*6)):0;
  const wf=[1.06,1.02,.97,.95].map(k=>clamp(c.w*k,0,100));const temp=Math.round(92+(c.mode==="push"?9:c.mode==="save"?-6:0)+c.w*.08-(r.sc?12:0));
  const gA=ahead&&!ahead.dnf?Math.max(0,(c.cross[Math.min(c.lap,ahead.lap)]-ahead.cross[Math.min(c.lap,ahead.lap)])):null,gB=behind&&!behind.dnf?Math.max(0,(behind.cross[Math.min(c.lap,behind.lap)]-c.cross[Math.min(c.lap,behind.lap)])):null;
  const next=c.si<c.plan.length-1?c.plan[c.si+1]:null;
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="margin:0" class="tn">${g.av(c.id,36,c.tid)}Telemetry ${esc(g.D(c.id).n)}</h2><div class="row">${r.cars.filter(x=>x.mine).map(x=>`<button data-ra="selcar" data-k="${x.id}" style="${x===c?"border-color:var(--grn);color:var(--grn)":""}">${x.code}</button>`).join("")}</div></div>
  <div class="tele"><div><div class="big">${Math.round(sp)}<span class="sm mut"> km/h</span></div><div class="sb"><span>Ga</span><div class="bar"><i style="width:${thr}%"></i></div><b>${thr}</b></div><div class="sb"><span>Phanh</span><div class="bar"><i style="width:${brk}%;background:var(--red)"></i></div><b>${brk}</b></div><div class="sb"><span>Pin ERS</span><div class="bar"><i style="width:${c.ers}%;background:var(--blu)"></i></div><b>${Math.round(c.ers)}</b></div><div class="sb"><span>Nhiên liệu</span><div class="bar"><i style="width:${c.fuel*100}%;background:var(--mut)"></i></div><b>${Math.round(c.fuel*100)}</b></div></div>
  <div><div class="wheels">${["FL","FR","RL","RR"].map((k,j)=>`<div class="wh" style="--w:${100-wf[j]}%;--c:${wf[j]>70?"var(--red)":wf[j]>45?"var(--yel)":"var(--grn)"}"><b>${Math.round(100-wf[j])}%</b><span>${k}</span></div>`).join("")}</div><p class="sm" style="margin:6px 0 0"><span class="ty" style="--c:${TYC[c.c]}">${c.c}</span> ${TY[c.c]}${"SMH".includes(c.c)?" (C"+cnum(t,c.c)+")":""} · ${c.age} vòng · ${temp}°C</p></div>
  <div class="sm"><table><tbody><tr><td>Vị trí</td><td class="n"><b>P${pos}</b></td></tr><tr><td>Cách xe trước</td><td class="n">${gA==null?"–":"+"+gA.toFixed(1)}</td></tr><tr><td>Xe sau</td><td class="n">${gB==null?"–":"-"+gB.toFixed(1)}</td></tr><tr><td>Vòng gần nhất</td><td class="n">${fmt(c.last)}</td></tr><tr><td>Nhanh nhất</td><td class="n pu">${fmt(c.best)}</td></tr><tr><td>Kế hoạch</td><td class="n">${next?"pit V"+c.plan[c.si].to+" → "+next.c:"không pit nữa"}</td></tr></tbody></table></div></div>
  <div class="fig sm2" id="lapfig"></div>
  <div class="row" style="margin-top:8px"><span class="sm mut">Chế độ:</span>${Object.entries(MODES).map(([k,v])=>`<button data-ra="mode" data-k="${k}" style="${c.mode===k?"border-color:var(--grn);color:var(--grn)":""}">${v[0]}</button>`).join("")}<span style="flex:1"></span>${c.box?`<span class="tag pu">Sẽ vào pit lắp ${c.box}</span><button data-ra="unbox">Huỷ</button>`:["S","M","H","I","W"].map(x=>`<button data-ra="box" data-k="${x}" title="Vào pit cuối vòng này"><span class="ty" style="--c:${TYC[x]}">${x}</span> Box</button>`).join("")}</div>
  ${r.wet>.3&&"SMH".includes(c.c)?'<div class="alert r">Đường ướt mà xe đang đi lốp khô: nên gọi vào pit lắp Intermediate.</div>':""}${c.w>70?'<div class="alert y">Lốp đã mòn quá 70%, sắp rơi vào "cliff", tốc độ sẽ tụt mạnh.</div>':""}`;
  const fig=document.getElementById("lapfig");if(fig&&c.times.length>1){const W=fig.clientWidth||300,H=fig.clientHeight||120,ts=c.times.slice(-30),mn=Math.min(...ts),mx=Math.max(...ts.filter(x=>x<mn+12));const y=v=>H-18-(Math.min(v,mx)-mn)/((mx-mn)||1)*(H-34);fig.innerHTML=`<svg viewBox="0 0 ${W} ${H}"><text x="4" y="12">Thời gian vòng (${ts.length} vòng gần nhất)</text><polyline fill="none" stroke="#2fd36b" stroke-width="2" points="${ts.map((v,k)=>(8+k*(W-16)/Math.max(1,ts.length-1)).toFixed(1)+","+y(v).toFixed(1)).join(" ")}"/><text x="${W-4}" y="${H-4}" text-anchor="end">${fmt(mn)} nhanh nhất</text></svg>`}
}
/* events */
document.addEventListener("click",e=>{const b=e.target.closest("[data-ra]");if(!b)return;const a=b.dataset.ra,k=b.dataset.k,g=P(),S=g.S();
  if(a==="tab"){R.tab=k;g.render()}
  else if(a==="ideal"){Object.assign(S.setup,ideal(tr(S.round)));g.render()}
  else if(a==="comp"){const c=S.comp[k];g.spend(c.c,"Linh kiện","Thay "+c.n,()=>{c.h=100;c.u++;if(c.u>c.max){S.gridPen=(S.gridPen||0)+10;g.toast("Vượt số bộ cho phép: lùi 10 bậc xuất phát")}})}
  else if(a==="stops"){const n=+b.dataset.n,t=tr(S.round),laps=Math.max(5,Math.round(t.laps*R.len));const seq=n===1?["M","H"]:n===2?["S","M","H"]:["S","M","S","H"];R.plans[k]=seq.map((c,i)=>({c,to:i===seq.length-1?laps:Math.round(laps*(i+1)/seq.length)}));g.render()}
  else if(a==="best"){delete R.plans[k];g.render()}
  else if(a==="start"){startLive()}
  else if(a==="quick"){const res=instant(S.round,{len:R.len,sel:R.sel,plans:R.plans});res.rows.forEach(()=>0);R.phase="saved";S.gridPen=0;g.applyResult(res,false);location.hash="tong-quan"}
  else if(a==="spd"){R.speed=+k;drawLive()}
  else if(a==="pause"){R.paused=!R.paused;drawLive()}
  else if(a==="skip"){R.r.cars.forEach(c=>{if(c.mine)c.auto=true});while(!R.r.done)step(R.r,600);R.phase="done";cancelAnimationFrame(raf);g.render()}
  else if(a==="selcar"){R.selCar=k;drawLive()}
  else if(a==="mode"){const c=R.r.cars.find(x=>x.id===R.selCar);c.mode=k;drawLive()}
  else if(a==="box"){const c=R.r.cars.find(x=>x.id===R.selCar);c.box=k;drawLive()}
  else if(a==="unbox"){const c=R.r.cars.find(x=>x.id===R.selCar);c.box=null;drawLive()}
  else if(a==="save"){const res=toResult(R.r);R.phase="saved";g.applyResult(res,false);location.hash="tong-quan"}
});
document.addEventListener("change",e=>{const el=e.target,g=P();if(!g||!R)return;const S=g.S();
  if(el.dataset.su){S.setup[el.dataset.su]=+el.value;g.render()}
  else if(el.dataset.sel){const id=el.dataset.sel;if(el.checked){R.sel.push(id);if(R.sel.length>2)R.sel.shift()}else R.sel=R.sel.filter(x=>x!==id);g.render()}
  else if(el.dataset.ra==="resv"){S.reserve=el.value;g.render()}
  else if(el.dataset.ra==="len"){R.len=+el.value;R.plans={};g.render()}
  else if(el.dataset.ra==="names"){R.names=el.checked;g.render()}
  else if(el.dataset.pc){R.plans[el.dataset.pc][+el.dataset.i].c=el.value;g.render()}
  else if(el.dataset.pl){const p=R.plans[el.dataset.pl],i=+el.dataset.i;const lo=i?p[i-1].to+1:1,hi=p[i+1].to-1;p[i].to=clamp(Math.round(+el.value)||lo,lo,hi);g.render()}
});
window.RACE={instant,view,mount,ideal,stop(){cancelAnimationFrame(raf)}};
})();

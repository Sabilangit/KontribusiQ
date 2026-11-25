(()=>{const m=document.getElementById("mn"),l=document.getElementById("lk");
m.addEventListener("click",()=>{const o=l.classList.toggle("open");m.setAttribute("aria-expanded",o)});
l.addEventListener("click",e=>{if(e.target.closest("a")){l.classList.remove("open");m.setAttribute("aria-expanded","false")}});
const $=id=>document.getElementById(id);
// progres scroll
const pg=$("pg");const onS=()=>{const h=document.documentElement;pg.style.transform="scaleX("+(h.scrollTop/((h.scrollHeight-h.clientHeight)||1))+")"};
addEventListener("scroll",onS,{passive:true});onS();
// nav aktif
const secs=[...document.querySelectorAll("main section[id]")],lks=[...document.querySelectorAll("a.l")];
const so=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)lks.forEach(a=>a.classList.toggle("act",a.getAttribute("href")==="#"+e.target.id))}),{rootMargin:"-45% 0px -50% 0px"});
secs.forEach(x=>so.observe(x));
// glow & tilt hero
const hero=document.querySelector(".hero"),mock=document.querySelector(".mock");
if(matchMedia("(hover:hover)").matches&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
hero.addEventListener("mousemove",e=>{const r=hero.getBoundingClientRect();hero.style.setProperty("--mx",e.clientX-r.left+"px");hero.style.setProperty("--my",e.clientY-r.top+"px");
const m=mock.getBoundingClientRect(),x=(e.clientX-m.left-m.width/2)/m.width,y=(e.clientY-m.top-m.height/2)/m.height;
mock.style.transform="perspective(900px) rotateY("+x*7+"deg) rotateX("+-y*7+"deg)"});
hero.addEventListener("mouseleave",()=>mock.style.transform="")}
// mockup tugas interaktif
const P=[100,100,55],rows=[...document.querySelectorAll(".row[data-i]")];let shown=85;
function tween(to){const f=shown,t0=performance.now();(function st(t){const k=Math.min((t-t0)/500,1);$("tot").textContent=Math.round(f+(to-f)*k);if(k<1)requestAnimationFrame(st);else shown=to})(t0)}
let hw2=false;function draw(){rows.forEach((r,i)=>{r.querySelector("u").style.width=P[i]+"%";const t=r.querySelector(".tag");t.textContent=P[i]>=100?"Selesai":P[i]==0?"Belum":"Dikerjakan";t.classList.toggle("d",P[i]<100)});const av=Math.round(P.reduce((a,b)=>a+b)/3);tween(av);if(av===100&&!hw2)setTimeout(()=>window.party&&window.party(),200);hw2=av===100}
rows.forEach(r=>{const go=()=>{const i=+r.dataset.i;P[i]=P[i]>=100?0:Math.min(P[i]+25,100);draw()};r.addEventListener("click",go);r.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go()}})});
// kalkulator skor
const S=[1,2,3].map(n=>$("s"+n));let sv=80;
function calc(){S.forEach((s,i)=>{s.style.setProperty("--v",s.value+"%");$("o"+(i+1)).textContent=s.value+"%"});
const v=Math.round(.4*S[0].value+.2*S[1].value+.4*S[2].value);$("sc").textContent=v;$("scb").style.width=v+"%"}
S.forEach(s=>s.addEventListener("input",calc));calc();
// ===== EFEK KURSOR =====
const fine=matchMedia("(hover:hover)").matches&&!matchMedia("(prefers-reduced-motion:reduce)").matches;
if(fine){
const B=document.body,dot=document.createElement("div"),ring=document.createElement("div"),cv=document.createElement("canvas"),cx=cv.getContext("2d");
dot.className="cur-d";ring.className="cur-r";cv.id="fx";B.append(dot,ring,cv);B.classList.add("cc");
let mx=-100,my=-100,rx=-100,ry=-100,W,H,D=Math.min(devicePixelRatio||1,2);const pts=[];
const rs=()=>{W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D;cx.setTransform(D,0,0,D,0,0)};rs();addEventListener("resize",rs);
const spark=(x,y,n,pw,c,g)=>{for(let i=0;i<n;i++){const a=Math.random()*6.28,v=(.4+Math.random())*pw;pts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(g?1.2:0),l:1,s:2+Math.random()*3,c,g})}};
window.kqSpark=spark;addEventListener("mousemove",e=>{mx=e.clientX;my=e.clientY;dot.style.transform="translate("+mx+"px,"+my+"px)";
const t=e.target;
if(t.closest(".cta"))spark(mx,my,1,1.2,Math.random()<.5?"255,255,255":"140,190,255",1);
const el=t.closest(".card,.b,.calc");if(el){const r=el.getBoundingClientRect();el.style.setProperty("--x",mx-r.left+"px");el.style.setProperty("--y",my-r.top+"px")}
const bt=t.closest(".btn");document.querySelectorAll(".btn").forEach(b=>{if(b!==bt)b.style.transform=""});
if(bt){const r=bt.getBoundingClientRect();bt.style.transform="translate("+(mx-r.left-r.width/2)*.25+"px,"+(my-r.top-r.height/2)*.35+"px)"}
let lab="",h=false;
if(t.closest(".row")){lab="Klik";h=1}else if(t.closest("input[type=range]")){lab="Geser";h=1}else if(t.closest(".btn.p")){lab="Yuk!";h=1}else if(t.closest("a,button")){lab="Buka";h=1}
ring.classList.toggle("h",!!h);if(ring.textContent!==lab)ring.textContent=lab});
document.addEventListener("mouseleave",()=>{dot.style.opacity=ring.style.opacity=0});document.addEventListener("mouseenter",()=>{dot.style.opacity=ring.style.opacity=""});
addEventListener("mousedown",e=>{ring.classList.add("d");spark(e.clientX,e.clientY,18,4,"22,104,227");spark(e.clientX,e.clientY,8,6,"59,139,255");
const b=e.target.closest(".btn");if(b){const r=b.getBoundingClientRect(),z=Math.max(r.width,r.height)*2.2,p=document.createElement("span");p.className="rp";p.style.cssText="width:"+z+"px;height:"+z+"px;left:"+(e.clientX-r.left-z/2)+"px;top:"+(e.clientY-r.top-z/2)+"px";b.append(p);setTimeout(()=>p.remove(),650)}});
addEventListener("mouseup",()=>ring.classList.remove("d"));
document.addEventListener("mouseout",e=>{if(!e.relatedTarget)document.querySelectorAll(".btn").forEach(b=>b.style.transform="")});
// konstelasi hero
const hc=document.createElement("canvas");hc.id="hc";hero.prepend(hc);const hx=hc.getContext("2d");let hw,hh,hm={x:-999,y:-999},vis=true,N=[];
const hs=()=>{hw=hc.width=hero.clientWidth;hh=hc.height=hero.clientHeight;N=Array.from({length:Math.min(70,Math.round(hw/20))},()=>({x:Math.random()*hw,y:Math.random()*hh,vx:(Math.random()-.5)*.35,vy:(Math.random()-.5)*.35}))};hs();addEventListener("resize",hs);
hero.addEventListener("mousemove",e=>{const r=hero.getBoundingClientRect();hm.x=e.clientX-r.left;hm.y=e.clientY-r.top});hero.addEventListener("mouseleave",()=>hm.x=hm.y=-999);
new IntersectionObserver(e=>vis=e[0].isIntersecting).observe(hero);
// loop
(function loop(){rx+=(mx-rx)*.16;ry+=(my-ry)*.16;ring.style.transform="translate("+rx+"px,"+ry+"px)";
cx.clearRect(0,0,W,H);
for(let i=pts.length-1;i>=0;i--){const p=pts[i];p.x+=p.vx;p.y+=p.vy;p.vx*=.96;p.vy*=.96;if(p.g)p.vy+=.03;p.l-=.022;if(p.l<=0){pts.splice(i,1);continue}
cx.fillStyle="rgba("+p.c+","+p.l+")";cx.beginPath();cx.arc(p.x,p.y,p.s*p.l,0,6.28);cx.fill()}
if(vis){hx.clearRect(0,0,hw,hh);for(let i=0;i<N.length;i++){const a=N[i];a.x+=a.vx;a.y+=a.vy;if(a.x<0||a.x>hw)a.vx*=-1;if(a.y<0||a.y>hh)a.vy*=-1;
const dx=hm.x-a.x,dy=hm.y-a.y,d=Math.hypot(dx,dy);if(d<170){a.x+=dx*.012;a.y+=dy*.012;hx.strokeStyle="rgba(22,104,227,"+(.45*(1-d/170))+")";hx.beginPath();hx.moveTo(a.x,a.y);hx.lineTo(hm.x,hm.y);hx.stroke()}
hx.fillStyle="rgba(22,104,227,.45)";hx.beginPath();hx.arc(a.x,a.y,2,0,6.28);hx.fill();
for(let j=i+1;j<N.length;j++){const b=N[j],e=Math.hypot(a.x-b.x,a.y-b.y);if(e<110){hx.strokeStyle="rgba(59,139,255,"+(.22*(1-e/110))+")";hx.beginPath();hx.moveTo(a.x,a.y);hx.lineTo(b.x,b.y);hx.stroke()}}}}
requestAnimationFrame(loop)})();
}
// ===== INTERAKSI TAMBAHAN =====
const party=()=>{if(!window.kqSpark)return;let n=0;const t=setInterval(()=>{for(let i=0;i<3;i++)kqSpark(Math.random()*innerWidth,-10+Math.random()*80,6,3,["22,104,227","59,139,255","140,190,255"][i%3],1);if(++n>14)clearInterval(t)},90)};
window.party=party;
// huruf headline bereaksi pada kursor
const hs2=document.querySelector("h1 span");
if(hs2){const tx=hs2.textContent;hs2.setAttribute("aria-label",tx);hs2.style.background="none";hs2.style.webkitTextFillColor="initial";hs2.style.color="";hs2.textContent="";
const L=[...tx].map((c,i,a)=>{const e=document.createElement("span");e.className="ch";e.setAttribute("aria-hidden","true");e.textContent=c;e.style.color="rgb("+Math.round(22+(59-22)*i/a.length)+","+Math.round(104+(139-104)*i/a.length)+","+Math.round(227+(255-227)*i/a.length)+")";hs2.append(e);return e});
if(fine)addEventListener("mousemove",e=>{if(e.clientY>hero.getBoundingClientRect().bottom)return;L.forEach(l=>{const r=l.getBoundingClientRect(),d=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2),t=Math.max(0,1-d/130);l.style.transform=t?"translateY("+-t*14+"px) scale("+(1+t*.25)+")":""})})}
// tilt kartu
if(fine)document.querySelectorAll(".card").forEach(c=>{c.addEventListener("mousemove",e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform="perspective(700px) rotateY("+x*9+"deg) rotateX("+-y*9+"deg) translateY(-6px)"});c.addEventListener("mouseleave",()=>c.style.transform="")});
// papan kanban
const T=[["Riset kebutuhan","A",0],["Rancangan sistem","B",0],["Dokumentasi","C",1],["Uji coba","A",1],["Presentasi","B",0]],NM=["Belum dimulai","Sedang dikerjakan","Selesai"],kb=$("kb");let was=false;
function kbd(){kb.innerHTML="";NM.forEach((nm,s)=>{const col=document.createElement("div");col.className="col";col.innerHTML='<h3>'+nm+' <em>'+T.filter(t=>t[2]===s).length+'</em></h3>';
col.ondragover=e=>{e.preventDefault();col.classList.add("over")};col.ondragleave=()=>col.classList.remove("over");
col.ondrop=e=>{e.preventDefault();const i=e.dataTransfer.getData("t");if(i!==""){T[i][2]=s;kbd()}};
T.forEach((t,i)=>{if(t[2]!==s)return;const c=document.createElement("div");c.className="chip";c.draggable=true;c.tabIndex=0;c.innerHTML='<span class="av">'+t[1]+'</span>'+t[0];
c.ondragstart=e=>{e.dataTransfer.setData("t",i);c.classList.add("drag")};c.ondragend=()=>c.classList.remove("drag");
const go=()=>{t[2]=(t[2]+1)%3;kbd()};c.onclick=go;c.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go()}};col.append(c)});kb.append(col)});
const d=T.filter(t=>t[2]===2).length;$("kbt").textContent=d===T.length?"Semua tugas selesai!":d+" dari "+T.length+" selesai";$("kbb").style.width=d/T.length*100+"%";$("kbs").classList.toggle("done",d===T.length);
if(d===T.length&&!was)party();was=d===T.length}
kbd();
// tab peran
const R=[["Mahasiswa / Anggota","Fokus pada tugas yang menjadi tanggung jawabmu.",["Melihat tugas yang menjadi tanggung jawab","Mencatat perkembangan pekerjaan","Menilai rekan satu kelompok"]],
["Ketua Kelompok","Mengatur jalannya proyek dari awal sampai akhir.",["Membuat proyek dan menambah anggota","Membagikan tugas","Memantau progres dan laporan kelompok"]],
["Dosen","Meninjau proses kerja, bukan hanya hasil akhirnya.",["Memantau pekerjaan kelompok","Meninjau laporan kontribusi","Keputusan nilai akhir tetap pada dosen"]]];
const tb=[...document.querySelectorAll(".tb")];
function role(i){tb.forEach((b,j)=>b.setAttribute("aria-selected",i===j));const p=$("pn"),r=R[i];p.style.animation="none";p.offsetWidth;p.style.animation="";
p.innerHTML="<h3>"+r[0]+"</h3><p>"+r[1]+"</p><ul class='role-list'>"+r[2].map((x,k)=>"<li class='role-item'>"+x+"</li>").join("")+"</ul>"}
tb.forEach((b,i)=>b.addEventListener("click",()=>role(i)));role(0);
// pesta hero ikut berpesta saat semua tugas selesai
document.getElementById("yr").textContent=new Date().getFullYear();
const els=document.querySelectorAll(".rv");
if(!("IntersectionObserver"in window)){els.forEach(e=>e.classList.add("in"));return}
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.12});
els.forEach((e,i)=>{e.style.transitionDelay=(i%3)*80+"ms";io.observe(e)})})();

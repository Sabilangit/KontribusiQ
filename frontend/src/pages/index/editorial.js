(()=>{document.querySelectorAll("[data-st]").forEach(e=>{e.style.cssText=e.dataset.st});const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),H=document.documentElement;
$("#yr").textContent=new Date().getFullYear();
const mq=matchMedia("(max-width:860px)"),rm=matchMedia("(prefers-reduced-motion:reduce)");
let inited=false,paused=false;
const navBtn=$("#navBtn"),mobNav=$("#mobNav"),mot=$("#mot"),motMob=$("#motMob");
const setNav=open=>{if(!mobNav||!navBtn)return;mobNav.hidden=!open;navBtn.setAttribute("aria-expanded",String(open));navBtn.setAttribute("aria-label",open?"Tutup menu navigasi":"Buka menu navigasi")};
if(navBtn&&mobNav){
  navBtn.addEventListener("click",e=>{e.stopPropagation();setNav(mobNav.hidden)});
  mobNav.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>setNav(false)));
  document.addEventListener("click",e=>{if(!mobNav.hidden&&!mobNav.contains(e.target)&&!navBtn.contains(e.target))setNav(false)});
  addEventListener("keydown",e=>{if(e.key==="Escape"&&!mobNav.hidden){setNav(false);navBtn.focus()}});
}
const flat=()=>{const f=mq.matches||rm.matches;H.classList.toggle("flat",f);H.classList.toggle("p3",!f);if(!mq.matches&&mobNav&&!mobNav.hidden)setNav(false);if(inited){requestAnimationFrame(()=>mvt(Math.max(0,cur2)));frame()}};flat();mq.addEventListener("change",flat);rm.addEventListener("change",flat);
// kata pada pernyataan
const st=$("#stm");st.innerHTML=st.textContent.split(" ").map(w=>'<span class="wd">'+w+"</span>").join(" ");const wd=$$(".wd");
// tab peran
$$(".tb").forEach((b,i)=>b.addEventListener("click",()=>{$$(".tb").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-selected",String(on))});$("#tb").className="t"+b.dataset.t;mvt(i);if(H.classList.contains("p3")){const r=$("#peran").getBoundingClientRect(),top=r.top+scrollY,h=r.height-innerHeight;scrollTo({top:top+h*(i/2.6+.01),behavior:"smooth"})}else{cur2=i;pos=tgt=i}}));$("#tb").className="t0";
// reveal
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.01,rootMargin:"0px 0px -24px 0px"});
$$(".rv").forEach((e,i)=>{e.style.transitionDelay=(i%3)*90+"ms";io.observe(e)});
setTimeout(()=>$$(".ln").forEach((l,i)=>setTimeout(()=>l.classList.add("in"),i*140)),80);
// satu loop scroll (rAF) dengan fase READ -> WRITE
const cnt=$("#cnt"),bar=$("#bar"),skE=$$(".cm"),skEl=$("#skor"),ctaEl=$(".cta"),peranEl=$("#peran"),pin=$("#alur"),stp=$$(".stp"),rail=$("#rail");const st3=$("#st3"),cube=$("#cube");let tk=false,cur2=-1;const pms=$$(".pa"),pm=$("#pm"),tbs=$$(".tb"),bxs=$$(".bx"),world=$("#world");
let cpos=0,ctgt=0,cix=-1,tbi=null,hx=0,pos=0,tgt=0,wy=-30,twy=-30,bh=[.001,.001,.001],tbh=[.001,.001,.001],run=false;
const nav=$(".hd nav"),ind=document.createElement("i"),hd=$(".hd");ind.className="ind";nav.prepend(ind);const nl=$$(".hd nav a:not(.bt)"),navIds=["masalah","skor","alur","peran","faq"];let hovL=null,actL=null;
const mv=a=>{if(!a){ind.style.opacity=0;return}ind.style.opacity=1;ind.style.width=a.offsetWidth+"px";ind.style.transform="translateX("+a.offsetLeft+"px)"};
nl.forEach(a=>{a.addEventListener("mouseenter",()=>{hovL=a;mv(a)});a.addEventListener("mouseleave",()=>{hovL=null;mv(actL)})});
hd.addEventListener("mousemove",e=>{const r=hd.getBoundingClientRect();hd.style.setProperty("--sx",(e.clientX-r.left)/r.width*100+"%")});

function apply(){pms.forEach((el,i)=>{const d=i-pos,ad=Math.abs(d);el.style.transform="translateX("+(d>=0?d*56:d*42)+"%) translateZ("+(-ad*240)+"px) rotateY("+(-d*38)+"deg) scale("+(1-ad*.1)+")";el.style.opacity=ad<.5?1:Math.max(0,1-ad*.82);el.style.setProperty("--dm",Math.min(.78,ad*.75));el.style.zIndex=10-Math.round(ad*3);el.style.pointerEvents=ad<.5?"auto":"none";el.style.setProperty("--fy",(-26+hx*60-d*30)+"deg")});
const ix=Math.min(2,Math.max(0,Math.round(pos)));if(ix!==cur2){cur2=ix;pms.forEach((el,i)=>el.classList.toggle("act",i===ix));tbs.forEach((b,i)=>{const on=i===ix;b.classList.toggle("on",on);b.setAttribute("aria-selected",String(on))});mvt(ix);$("#tb").className="t"+ix}
cube.style.transform="rotateX(-18deg) rotateY("+cpos+"deg)";const ci=Math.min(3,Math.max(0,Math.round(-cpos/90)));if(ci!==cix){cix=ci;stp.forEach((el,i)=>el.classList.toggle("on",i===ci))}
world.style.transform="rotateX(-22deg) rotateY("+wy+"deg)";bxs.forEach((b,i)=>b.style.setProperty("--sy",bh[i].toFixed(4)))}
function anim(){const k=rm.matches||paused||H.classList.contains("flat")?1:.1;pos+=(tgt-pos)*k;wy+=(twy-wy)*k;cpos+=(ctgt-cpos)*(rm.matches||paused?1:.075);let m=Math.abs(tgt-pos)+Math.abs(twy-wy)+Math.abs(ctgt-cpos);for(let i=0;i<3;i++){bh[i]+=(tbh[i]-bh[i])*k;m+=Math.abs(tbh[i]-bh[i])}apply();if(m>.005)requestAnimationFrame(anim);else run=false}
const kick=()=>{if(!run){run=true;requestAnimationFrame(anim)}};apply();

const hov=matchMedia("(hover:hover)").matches;
const L3=[...$$(".iss>div"),...$$(".fq details")].map((el,i)=>({el,i,k:el.matches(".iss>div")?0:1,tx:0,ty:0}));
L3.forEach(o=>o.el.classList.remove("rv"));
function render3(o,vh,r){const el=o.el;if(rm.matches||paused||H.classList.contains("flat")){el.style.transform="";el.style.opacity=1;return}
const p=o.k?cl((vh*1.05-r.top)/(vh*.22)):cl((vh*.98-r.top)/(vh*.45)),q=1-p;
el.style.transformOrigin=o.k?"50% 50%":"50% 0%";
el.style.transform=(o.k?"perspective(1100px) translateY("+q*24+"px) rotateX("+-q*10+"deg)":"perspective(1200px) translateY("+q*50+"px) rotateX("+-q*75+"deg) translateZ("+-q*140+"px)")+" rotateX("+o.ty*-4+"deg) rotateY("+o.tx*5+"deg)";
el.style.opacity=.15+.85*cl(p*1.4)}

function frame(){tk=false;
// FASE 1: READ (tanpa DOM write)
const vh=innerHeight,sy=scrollY,max=Math.max(1,H.scrollHeight-vh),pc=cl(sy/max);
const fl2=H.classList.contains("flat"),isp3=H.classList.contains("p3");
const stR=st.getBoundingClientRect(),s0=skEl.getBoundingClientRect(),c0=ctaEl.getBoundingClientRect();
const p2=isp3?peranEl.getBoundingClientRect():null,pr=!fl2?pin.getBoundingClientRect():null;
const navRects=navIds.map(id=>$("#"+id).getBoundingClientRect());
const l3Rects=L3.map(o=>o.el.getBoundingClientRect());
let navTarget=null;
for(let i=0;i<navIds.length;i++){const nr=navRects[i];if(nr.top<vh*.4&&nr.bottom>vh*.4)navTarget=nl[i]}
const navBox=navTarget&&navTarget!==actL&&!hovL?{w:navTarget.offsetWidth,x:navTarget.offsetLeft}:null;

// FASE 2: WRITE (tanpa DOM read)
cnt.textContent=Math.round(pc*100)+" %";bar.style.transform="scaleX("+pc+")";
const p=cl((vh*.82-stR.top)/(stR.height+vh*.25)),n=Math.round(p*wd.length);wd.forEach((w,i)=>w.classList.toggle("on",i<n));
const sp=cl((vh*.9-s0.top)/(vh*.9)),instantSkor=fl2||rm.matches||paused;
skE.forEach((c,i)=>{const q=instantSkor?1:cl(sp*1.5-i*.18),v=+c.dataset.w;c.querySelector("strong").textContent=Math.round(v*q)+"%";c.querySelector("u").style.transform="scaleX("+(v*q/40)+")";tbh[i]=Math.max(.001,q)});
const ek=cl((vh-s0.top)/(vh*.75));skEl.style.clipPath=fl2||paused?"":"inset("+(1-ek)*5+"vw round "+(1-ek)*44+"px)";
ctaEl.style.setProperty("--qr",fl2||paused?"0deg":(1-cl((vh-c0.top)/(vh*1.1)))*100+"deg");
const on=(r,y)=>r.top<y&&r.bottom>y,dkNav=on(s0,60)||on(c0,60);
hd.classList.toggle("dk",dkNav);if(mobNav)mobNav.classList.toggle("dk",dkNav);cnt.classList.toggle("dk",on(s0,vh-30)||on(c0,vh-30));
if(p2){const pp=cl(-p2.top/(p2.height-vh)),t=Math.min(pp*2.6,2),r=Math.round(t);tgt=r+(t-r)*.55;pm.style.setProperty("--gy",pp*260+"px")}
twy=paused?-30:-42+sp*84;kick();
L3.forEach((o,i)=>render3(o,vh,l3Rects[i]));
hd.classList.toggle("sm",sy>40);
if(navTarget!==actL){actL=navTarget;if(!hovL){if(!navTarget)ind.style.opacity=0;else{ind.style.opacity=1;ind.style.width=navBox.w+"px";ind.style.transform="translateX("+navBox.x+"px)"}}}
const hp=cl(sy/vh);st3.style.setProperty("--g",(64+hp*130)+"px");st3.style.setProperty("--rz",(-38+sy*.05)+"deg");
if(pr){const pp=cl(-pr.top/(pr.height-vh)),xc=Math.min(pp*4,3),r=Math.round(xc);ctgt=-(r+(xc-r)*.55)*90;rail.style.transform="scaleX("+pp+")"}}

// jeda/lanjutkan animasi
const syncMot=()=>{H.classList.toggle("paused",paused);[mot,motMob].forEach(b=>{if(!b)return;b.classList.toggle("on",paused);b.setAttribute("aria-pressed",String(paused));b.setAttribute("aria-label",paused?"Lanjutkan animasi":"Jeda animasi")});if(motMob)motMob.textContent=paused?"Lanjutkan animasi":"Jeda animasi";if(inited)frame()};
[mot,motMob].forEach(b=>b&&b.addEventListener("click",()=>{paused=!paused;syncMot()}));

// judul: kata terbalik 3D saat muncul
const sp=n=>[...n.childNodes].forEach(c=>{if(c.nodeType===3){const f=document.createDocumentFragment();c.textContent.split(/(\s+)/).forEach(w=>{if(!w)return;if(/^\s+$/.test(w))f.append(" ");else{const e=document.createElement("span");e.className="fw";e.textContent=w;f.append(e)}});c.replaceWith(f)}else if(c.nodeType===1)sp(c)});
$$(".pr h2,.sk h2,.fq h2,.cta h2").forEach(h=>{sp(h);h.querySelectorAll(".fw").forEach((w,i)=>w.style.transitionDelay=i*55+"ms");io.observe(h)});
// miring 3D tumpukan hero mengikuti kursor
const hero=$("#start");if(hov)hero.addEventListener("mousemove",e=>{if(paused)return;const r=hero.getBoundingClientRect();st3.style.setProperty("--rx",((e.clientX-r.left)/r.width-.5)*18+"deg");st3.style.setProperty("--ry",((e.clientY-r.top)/r.height-.5)*-14+"deg")});

if(hov)L3.forEach(o=>{o.el.addEventListener("mousemove",e=>{if(paused)return;const r=o.el.getBoundingClientRect();o.tx=((e.clientX-r.left)/r.width-.5)*2;o.ty=((e.clientY-r.top)/r.height-.5)*2;o.el.style.transition="none";render3(o,innerHeight,r)});
o.el.addEventListener("mouseleave",()=>{o.tx=o.ty=0;o.el.style.transition="transform .5s cubic-bezier(.16,1,.3,1)";render3(o,innerHeight,o.el.getBoundingClientRect());setTimeout(()=>o.el.style.transition="",520)})});
// FAQ: buka/tutup dengan lipatan 3D
$$(".fq details").forEach(d=>{const sm=d.querySelector("summary"),p=d.querySelector("p");sm.addEventListener("click",e=>{e.preventDefault();
if(d.open){p.classList.add("fold");setTimeout(()=>{d.open=false;p.classList.remove("fold")},430)}else{$$(".fq details[open]").forEach(o=>o!==d&&o.querySelector("summary").click());d.open=true}})});
// tombol magnetik + riak
$$(".bt").forEach(b=>{if(hov&&!rm.matches){b.addEventListener("mousemove",e=>{if(paused)return;const r=b.getBoundingClientRect();b.style.transform="translate("+(e.clientX-r.left-r.width/2)*.18+"px,"+(e.clientY-r.top-r.height/2)*.3+"px)"});b.addEventListener("mouseleave",()=>b.style.transform="")}
b.addEventListener("click",e=>{const r=b.getBoundingClientRect(),z=Math.max(r.width,r.height)*2,sp=document.createElement("span");sp.className="rp";sp.style.cssText="width:"+z+"px;height:"+z+"px;left:"+(e.clientX-r.left-z/2)+"px;top:"+(e.clientY-r.top-z/2)+"px";b.append(sp);setTimeout(()=>sp.remove(),620)})});

// ===== v6: karakter 3D + kontrol segmented =====
const sh=(h,f)=>{const n=parseInt(h.slice(1),16);return"rgb("+[16,8,0].map(k=>Math.min(255,Math.round(((n>>k)&255)*f))).join(",")+")"};
function bx(w,h,d,c){const e=document.createElement("div");e.className="b3";e.style.width=w+"px";e.style.height=h+"px";
[[w,h,"translateZ("+d/2+"px)",1,0,0],[w,h,"rotateY(180deg) translateZ("+d/2+"px)",.7,0,0],[d,h,"rotateY(90deg) translateZ("+w/2+"px)",.86,(w-d)/2,0],[d,h,"rotateY(-90deg) translateZ("+w/2+"px)",.8,(w-d)/2,0],[w,d,"rotateX(90deg) translateZ("+h/2+"px)",1.1,0,(h-d)/2],[w,d,"rotateX(-90deg) translateZ("+h/2+"px)",.6,0,(h-d)/2]]
.forEach(f=>{const q=document.createElement("i");q.style.cssText="width:"+f[0]+"px;height:"+f[1]+"px;transform:"+f[2]+";left:"+f[4]+"px;top:"+f[5]+"px;background:"+sh(c,f[3]);e.append(q)});return e}
function pt(g,b,x,y,sw,dl,z){const w=document.createElement("div");w.className="pt"+(sw?" sw":"");w.style.left=x+"px";w.style.top=y+"px";if(sw)w.style.animationDelay=dl+"s";if(z)b.style.transform="translateZ("+z+"px)";w.append(b);g.append(w);return w}
const at=(w,b,x,y,z)=>{b.style.left=x+"px";b.style.top=y+"px";b.style.transform="translateZ("+z+"px)";w.append(b)};
function fig(i){const C=[["#5b8cff","#12306b"],["#1f5eff","#0c1526"],["#0c1526","#2a3a58"]][i],sk="#eaf1ff",ink="#0c1526",g=document.createElement("div");g.className="fg3";
pt(g,bx(46,56,26,C[0]),-23,42);const hd=pt(g,bx(40,40,40,sk),-20,0);hd.firstChild.firstChild.innerHTML="<u></u><u></u>";
pt(g,bx(20,52,22,C[1]),-22,98,1,-.65);pt(g,bx(20,52,22,C[1]),2,98,1,0);
pt(g,bx(14,50,14,C[0]),-37,44,1,0);const ra=pt(g,bx(14,50,14,C[0]),23,44,1,-.65);
if(i===0){pt(g,bx(42,12,42,ink),-21,-8);pt(g,bx(36,44,14,"#1f5eff"),-18,46,0,0,-20);at(ra,bx(22,5,16,"#eaf1ff"),-4,44,14)}
if(i===1){pt(g,bx(44,10,44,"#1f5eff"),-22,-9);pt(g,bx(30,4,18,"#1f5eff"),-15,-2,0,0,28);at(ra,bx(4,80,4,"#9fb4d9"),5,-32,10);at(ra,bx(30,18,2,"#1f5eff"),9,-32,10)}
if(i===2){pt(g,bx(60,6,60,ink),-30,-13);pt(g,bx(36,10,36,ink),-18,-7);pt(g,bx(4,22,4,"#6b97ff"),26,-10);pt(g,bx(30,7,2,ink),-15,15,0,0,21);pt(g,bx(8,26,2,"#1f5eff"),-4,46,0,0,14);at(ra,bx(3,72,3,"#9fb4d9"),5,-14,10)}
return g}
pms.forEach((el,i)=>{el.insertAdjacentHTML("afterbegin",'<span class="rb">PERAN 0'+(i+1)+"</span>");el.append(fig(i))});
tbi=document.createElement("i");tbi.className="tbi";$(".tabs").prepend(tbi);
function mvt(i){if(!tbi)return;const b=tbs[i];tbi.style.width=b.offsetWidth+"px";tbi.style.transform="translateX("+b.offsetLeft+"px)"}
$(".tabs").addEventListener("keydown",e=>{const k=e.key;if(!["ArrowLeft","ArrowRight","Home","End"].includes(k))return;const curIdx=tbs.findIndex(b=>b===document.activeElement);if(curIdx<0)return;e.preventDefault();const next=k==="Home"?0:k==="End"?tbs.length-1:(curIdx+(k==="ArrowRight"?1:-1)+tbs.length)%tbs.length;tbs[next].focus();tbs[next].click()});
addEventListener("resize",()=>requestAnimationFrame(()=>mvt(Math.max(0,cur2))));addEventListener("load",()=>mvt(Math.max(0,cur2)));mvt(Math.max(0,cur2));
if(hov)pm.addEventListener("mousemove",e=>{if(paused)return;const r=pm.getBoundingClientRect();hx=(e.clientX-r.left)/r.width-.5;apply()});

// ===== MUSIK (sintesis Web Audio, tanpa file) =====
const Music=(()=>{let eb=0,an,abuf,sg,c,m,f,dl,iv=null,on=false,st=0,nx=0,nz=null;const hz=n=>440*Math.pow(2,(n-69)/12),E=60/84/2,CH=[[50,57,61,66],[47,54,57,62],[43,50,54,59],[45,52,57,59]];
function osc(ty,fr,t,a,h,d,pk,dest,det){const o=c.createOscillator(),g=c.createGain();o.type=ty;o.frequency.value=fr;if(det)o.detune.value=det;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.setValueAtTime(pk,t+a+h);g.gain.exponentialRampToValueAtTime(.0001,t+a+h+d);o.connect(g);g.connect(dest);o.start(t);o.stop(t+a+h+d+.1)}
function play(s,t){const ch=CH[Math.floor(s/24)%4];
if(s%24===0){ch.forEach((n,i)=>{osc("triangle",hz(n),t,2,3,4,.07,f,i*3);osc("sawtooth",hz(n),t,2.4,3,4,.018,f,-6+i*4)});osc("sine",hz(ch[0]-12),t,.08,5,3,.2,m,0)}
const pool=ch.map(n=>n+12).concat(ch.map(n=>n+24));if(Math.random()>.22)osc("triangle",hz(pool[(s*3+(s>>3))%pool.length]),t,.01,0,.9,.14,f,0);
if(s%2===0){const b=c.createBufferSource(),g=c.createGain(),h=c.createBiquadFilter();b.buffer=nz;h.type="highpass";h.frequency.value=6500;g.gain.setValueAtTime(.03,t);g.gain.exponentialRampToValueAtTime(.0001,t+.05);b.connect(h);h.connect(g);g.connect(m);b.start(t,Math.random()*.8,.06)}}
function init(){c=new(window.AudioContext||window.webkitAudioContext)();m=c.createGain();m.gain.value=0;f=c.createBiquadFilter();f.type="lowpass";f.frequency.value=900;f.Q.value=.6;dl=c.createDelay(1);dl.delayTime.value=E*3;const fb=c.createGain(),wet=c.createGain();fb.gain.value=.38;wet.gain.value=.4;f.connect(m);f.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(wet);wet.connect(m);const comp=c.createDynamicsCompressor();comp.threshold.value=-8;comp.knee.value=6;comp.ratio.value=12;comp.attack.value=.003;comp.release.value=.2;m.connect(comp);comp.connect(c.destination);sg=c.createGain();sg.gain.value=0;sg.connect(comp);an=c.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.75;an.minDecibels=-80;an.maxDecibels=-10;abuf=new Uint8Array(an.frequencyBinCount);f.connect(an);nz=c.createBuffer(1,c.sampleRate,c.sampleRate);const d=nz.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
document.addEventListener("visibilitychange",()=>{if(!c)return;if(document.hidden)c.suspend();else if(on)c.resume()});
/* ===== LAGU SENDIRI: isi path file di bawah (harus di dalam folder public/). Kosongkan "" untuk memakai musik sintesis saja. ===== */
/* VOL_MAIN = volume musik latar (1 = 100%, 1.5 = 150%, dibatasi limiter agar tidak pecah). */
const LAGU="audio/windburn.mp3",VOL_MAIN=1.5;let au=null,failed=false,cb=null,lvl=VOL_MAIN,muted=false;try{muted=localStorage.getItem("kq-muted")==="1"}catch(e){}
const emit=()=>{if(cb)cb()};
const useSong=()=>!!LAGU&&!failed;
function tg(){if(!c)return;const t=c.currentTime;if(au&&useSong()){sg.gain.cancelScheduledValues(t);sg.gain.setTargetAtTime(on?lvl:0,t,.7)}else{m.gain.cancelScheduledValues(t);m.gain.setTargetAtTime(on?.9*lvl:0,t,.7)}}
function sStart(){try{if(!c)init();c.resume();if(!iv){nx=c.currentTime+.1;st=0;iv=setInterval(()=>{while(nx<c.currentTime+.4){play(st,nx);nx+=E;st++}},100)}on=true;tg()}catch(e){on=false}emit()}
function sStop(){if(!c)return;on=false;tg();emit();setTimeout(()=>{if(!on&&iv){clearInterval(iv);iv=null}},1400)}
function unlock(){try{if(!c)init();if(c.state!=="running")c.resume()}catch(e){}}
function fallback(){failed=true;if(au){try{au.pause()}catch(e){}au=null}if(sg&&c)sg.gain.value=0;on=false;sStart()}
function watch(){setTimeout(()=>{if(!on)return;if(useSong()&&au){if(c.state!=="running"||au.paused||au.currentTime<.05)fallback()}else if(c&&c.state!=="running"){c.resume().then(()=>{if(c.state!=="running"){on=false;emit()}}).catch(()=>{on=false;emit()})}},1800)}
const api={start(){unlock();if(!useSong()){sStart();watch();return}
if(!au){au=new Audio(LAGU);au.loop=true;au.preload="none";au.addEventListener("error",()=>{if(au)fallback()});try{au._s=c.createMediaElementSource(au);au._s.connect(sg);au._s.connect(an)}catch(e){}}
on=true;emit();au.play().then(()=>{if(au)tg()}).catch(()=>{if(au)fallback()});tg();watch()},
stop(){if(useSong()&&au){const a=au;on=false;tg();emit();setTimeout(()=>{if(!on)a.pause()},900);return}sStop()},
stopNow(){on=false;if(c){const t=c.currentTime;if(sg){sg.gain.cancelScheduledValues(t);sg.gain.setValueAtTime(0,t)}if(m){m.gain.cancelScheduledValues(t);m.gain.setValueAtTime(0,t)}}if(au){try{au.pause()}catch(e){}}if(iv){clearInterval(iv);iv=null}emit()},
setLevel(v){lvl=v;tg()},boost(){lvl=VOL_MAIN;if(!muted&&!on)api.start();else tg()},
auto(){if(muted||on||H.classList.contains("vid-lock"))return;try{if(!c)init();c.resume()}catch(e){}const go=()=>{if(!muted&&!on&&!H.classList.contains("vid-lock"))api.start()};
setTimeout(()=>{if(c&&c.state==="running")go();else{const ev=["pointerdown","keydown","touchstart"],h=e=>{if(H.classList.contains("vid-lock")||(e&&e.target&&e.target.closest&&e.target.closest("#playVidBtn,#playVidMob,#vidModal")))return;ev.forEach(x=>removeEventListener(x,h,true));go()};ev.forEach(x=>addEventListener(x,h,true));emit()}},250)},
setMuted(b){muted=b;try{localStorage.setItem("kq-muted",b?"1":"0")}catch(e){}},
bright(p){if(!useSong()&&c)f.frequency.setTargetAtTime(700+p*2300,c.currentTime,.5)},
onchange(fn){cb=fn},energy(){if(!on||!an)return 0;an.getByteFrequencyData(abuf);let s=0;for(let i=1;i<7;i++)s+=abuf[i];const r=s/6/255;if(!eb)eb=r;eb+=(r-eb)*.015;return Math.max(0,Math.min(1,(r-eb)*7+.3))},get on(){return on},get muted(){return muted},get level(){return lvl},get state(){return au?"lagu":(c?c.state:"none")}};
document.addEventListener("visibilitychange",()=>{if(au){if(document.hidden)au.pause();else if(on)au.play().catch(()=>{})}});
return api})();
window.KQMusic=Music;
const mus=$("#mus"),syncMus=()=>{mus.classList.toggle("on",Music.on);mus.setAttribute("aria-pressed",String(Music.on));mus.setAttribute("aria-label",Music.on?"Matikan musik":"Putar musik")};
Music.onchange(()=>syncMus());mus.addEventListener("click",()=>{if(Music.on){Music.setMuted(true);Music.stop()}else{Music.setMuted(false);Music.start()}syncMus()});
addEventListener("scroll",()=>Music.bright(cl(scrollY/Math.max(1,H.scrollHeight-innerHeight))),{passive:true});
Music.setLevel(1.5);Music.auto();

// ===== PEMUTAR VIDEO INTRO FULLSCREEN (OPSIONAL) =====
const vidModal=$("#vidModal"),vidEl=$("#vidEl"),vidSkip=$("#vidSkip"),vidErr=$("#vidErr"),vidErrClose=$("#vidErrClose"),playVidBtn=$("#playVidBtn"),playVidMob=$("#playVidMob");
if(vidModal&&vidEl&&vidSkip){
  let vidState="closed",vidScrollY=0,vidTrigger=null,vidWasMusic=false,vidCloseTimer=null,vidRaf1=0,vidRaf2=0;
  const isVidActive=()=>vidState!=="closed";
  const showVidErr=()=>{if(vidState==="closed"||vidState==="closing")return;vidEl.hidden=true;if(vidErr){vidErr.hidden=false;if(vidErrClose)vidErrClose.focus({preventScroll:true})}};
  const openVideo=trigger=>{
    if(vidState!=="closed")return;
    vidState="opening";
    if(mobNav&&!mobNav.hidden)setNav(false);
    vidScrollY=scrollY;
    vidTrigger=trigger||document.activeElement;
    vidWasMusic=Music.on;
    if(Music.on){Music.stopNow();syncMus()}
    if(vidErr)vidErr.hidden=true;
    vidEl.hidden=false;
    H.classList.add("vid-lock");
    vidModal.classList.remove("is-open","is-closing");
    vidModal.hidden=false;
    if(rm.matches){vidModal.classList.add("is-open");vidState="open"}
    else{vidRaf1=requestAnimationFrame(()=>{vidRaf2=requestAnimationFrame(()=>{if(vidState==="opening"){vidModal.classList.add("is-open");vidState="open"}})})}
    vidEl.muted=false;
    vidEl.volume=1;
    try{vidEl.currentTime=0}catch(e){}
    const p=vidEl.play();
    if(p&&typeof p.catch==="function")p.catch(()=>showVidErr());
    vidSkip.focus({preventScroll:true});
  };
  const closeVideo=()=>{
    if(vidState!=="open"&&vidState!=="opening")return;
    vidState="closing";
    cancelAnimationFrame(vidRaf1);cancelAnimationFrame(vidRaf2);
    vidEl.pause();
    vidEl.muted=true;
    try{vidEl.currentTime=0}catch(e){}
    vidModal.classList.remove("is-open");
    vidModal.classList.add("is-closing");
    const finish=()=>{
      if(vidCloseTimer){clearTimeout(vidCloseTimer);vidCloseTimer=null}
      vidModal.hidden=true;
      vidModal.classList.remove("is-closing");
      if(vidErr)vidErr.hidden=true;
      vidEl.hidden=false;
      H.classList.remove("vid-lock");
      scrollTo({top:vidScrollY,behavior:"instant"});
      vidState="closed";
      const target=vidTrigger&&vidTrigger.isConnected&&!vidTrigger.closest("[hidden]")?vidTrigger:playVidBtn;
      if(target&&typeof target.focus==="function")target.focus({preventScroll:true});
      if(vidWasMusic&&!Music.muted){Music.start();syncMus()}
    };
    if(rm.matches)finish();
    else vidCloseTimer=setTimeout(finish,340);
  };
  [playVidBtn,playVidMob].forEach(btn=>btn&&btn.addEventListener("click",()=>openVideo(btn)));
  vidSkip.addEventListener("click",closeVideo);
  if(vidErrClose)vidErrClose.addEventListener("click",closeVideo);
  vidEl.addEventListener("ended",closeVideo);
  vidEl.addEventListener("error",showVidErr);
  const vidSrc=vidEl.querySelector("source");
  if(vidSrc)vidSrc.addEventListener("error",showVidErr);
  addEventListener("keydown",e=>{
    if(!isVidActive())return;
    if(e.key==="Escape"){e.preventDefault();closeVideo();return}
    if(e.key==="Tab"){
      const focusables=[vidSkip,vidErr&&!vidErr.hidden?vidErrClose:null].filter(Boolean);
      if(!focusables.length)return;
      const idx=focusables.indexOf(document.activeElement);
      e.preventDefault();
      focusables[(idx+(e.shiftKey?-1:1)+focusables.length)%focusables.length].focus();
    }
  });
}

const req=()=>{if(!tk){tk=true;requestAnimationFrame(frame)}};addEventListener("scroll",req,{passive:true});addEventListener("resize",req);inited=true;frame();
if("serviceWorker"in navigator){addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js").catch(()=>{})})}})();

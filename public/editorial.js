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
const HAS_GSAP=typeof window.gsap!=="undefined",HAS_FLIP=HAS_GSAP&&typeof window.Flip!=="undefined";if(HAS_FLIP)window.gsap.registerPlugin(window.Flip);
const ZN=!!$("#tim"),znEl=$("#tim"),znGate=$("#znGate"),znGateBtn=$("#znGateBtn"),znReveal=$("#znReveal"),znRevealIn=znReveal?znReveal.querySelector(".zn-reveal-in"):null,znStg=$(".zn-stg"),znClose=$("#znClose"),znHeading=$("#zn-h"),znCanvas=$("#znCanvas"),znFlash=$("#znFlash"),znDragGhost=$("#znDragGhost"),znDragImg=$("#znDragImg"),znDragTxt=$("#znDragTxt"),znDuo=$("#znDuo"),znSpeed=$("#znSpeed"),znP1=$("#znP1"),znP2=$("#znP2"),znPickP1=$("#znPickP1"),znPickP2=$("#znPickP2"),znP1Mega=$("#znP1Mega"),znP2Mega=$("#znP2Mega"),znP1Ghost=$("#znP1Ghost"),znP2Ghost=$("#znP2Ghost"),znP1GhostImg=$("#znP1GhostImg"),znP2GhostImg=$("#znP2GhostImg"),znP1Char=$("#znP1Char"),znP2Char=$("#znP2Char"),znP1Img=$("#znP1Img"),znP2Img=$("#znP2Img"),znP1Plate=$("#znP1Plate"),znP2Plate=$("#znP2Plate"),znP1Pop=$("#znP1Pop"),znP2Pop=$("#znP2Pop"),znP1Quote=$("#znP1Quote"),znP2Quote=$("#znP2Quote"),znP1Tags=$("#znP1Tags"),znP2Tags=$("#znP2Tags"),znP1Name=$("#znP1Name"),znP2Name=$("#znP2Name"),znP1Role=$("#znP1Role"),znP2Role=$("#znP2Role"),znP1Sig=$("#znP1Sig"),znP2Sig=$("#znP2Sig"),znP1SigUse=$("#znP1SigUse"),znP2SigUse=$("#znP2SigUse"),znClashX=$("#znClashX"),znComboTitle=$("#znComboTitle"),znComboDesc=$("#znComboDesc"),znComboTags=$("#znComboTags"),znSquadBtn=$("#znSquadBtn"),znAll4=$("#znAll4"),znSquadStamp=$("#znSquadStamp"),znSquadQuote=$("#znSquadQuote"),znSquad=$("#znSquad"),znSwap=$("#znSwap"),znRand=$("#znRand"),znSlots=$$(".zn-slot"),znSqCards=$$(".zn-sq-card");
const znData=[
  {short:"NAILA",code:"LEAD",col:"#174ae6",tint:"rgba(23,74,230,.1)",rgb:[.09,.29,.9],name:"Naila Fauziah Hasanah",role:"Product & Project Lead",quote:"“Berawal dari drama kerja kelompok…”",img:"img/team/anggota-01.png",alt:"Potret Naila Fauziah Hasanah",sig:"#zn-sig-1",tags:["Product Vision","Alur Kolaborasi","Evaluasi Tim"]},
  {short:"RIDHO",code:"DEV",col:"#4338ca",tint:"rgba(67,56,202,.1)",rgb:[.26,.22,.79],name:"Ahmad Ridho Ramadhan",role:"Software Engineer",quote:"“Ide tumbuh saat kode pertama jalan.”",img:"img/team/anggota-02.png",alt:"Potret Ahmad Ridho Ramadhan",sig:"#zn-sig-2",tags:["Backend & API","Sistem Skor 40/20/40","Ekspor PDF & Excel"]},
  {short:"SABIL",code:"UI",col:"#0e7490",tint:"rgba(14,116,144,.1)",rgb:[.055,.455,.565],name:"Sabil Ahmad",role:"UI/UX & Visual Designer",quote:"“Kontribusi harus mudah dibaca.”",img:"img/team/anggota-03.png",alt:"Potret Sabil Ahmad",sig:"#zn-sig-3",tags:["Design System","Tipografi & Tema","Tampilan Editorial"]},
  {short:"RAIHAN",code:"UX",col:"#1d4ed8",tint:"rgba(29,78,216,.1)",rgb:[.114,.306,.847],name:"Muhammad Raihan Suryadani",role:"UI/UX & Interaction Designer",quote:"“Detail kecil menentukan kepercayaan.”",img:"img/team/anggota-04.png",alt:"Potret Muhammad Raihan Suryadani",sig:"#zn-sig-4",tags:["Mikro-Interaksi","Aksesibilitas","Alur Responsif"]}
];
const znCombos={
  "0-1":{title:"IDE × KODE",desc:"Biar kerja kelompok nggak cuma wacana, idenya langsung dibikin jadi sistem skor 40/20/40.",tags:[{t:"Product Vision",href:"#masalah"},{t:"Skor 40/20/40",href:"#skor"}]},
  "0-2":{title:"ALUR × VISUAL",desc:"Alur proyeknya dirapikan bareng biar siapa ngerjain apa kelihatan jelas dari awal.",tags:[{t:"Alur Kolaborasi",href:"#alur"},{t:"Design System",href:"#peran"}]},
  "0-3":{title:"ARAH × GERAK",desc:"Cek progres dan nilai tim dibuat simpel, jadi nggak ada lagi drama tebak-tebakan.",tags:[{t:"Evaluasi Tim",href:"#skor"},{t:"Mikro-Interaksi",href:"#alur"}]},
  "1-2":{title:"DATA × RAPI",desc:"Logika backend ketemu tampilan bersih, data ribet jadi enak dibaca siapa saja.",tags:[{t:"Backend & API",href:"demo.html"},{t:"Tipografi & Tema",href:"#peran"}]},
  "1-3":{title:"CEPAT × HALUS",desc:"Hitung nilai sampai unduh laporan jalan sat-set, setiap klik langsung terasa responsnya.",tags:[{t:"Ekspor Laporan",href:"#faq"},{t:"Alur Responsif",href:"#peran"}]},
  "2-3":{title:"RAPI × NYAMAN",desc:"Dari tata letak sampai detail tombol dibuat nyaman dipakai di laptop maupun HP.",tags:[{t:"Tampilan Editorial",href:"#start"},{t:"Aksesibilitas",href:"#faq"}]}
};
let znOpen=false,znAnimating=false,znRevealTl=null,znResizeCanvas=null,znStopCanvas=null,znP1Idx=0,znP2Idx=1,znTurn=0,znSquadMode=false,znDragEndTime=0,znClashTl=null,znCanvasDraw=null,znGrid={mx:.5,my:.5,tx:.5,ty:.5,hover:0,tHover:0,vel:0,dark:0,tDark:0,focusX:.5,tFocusX:.5,r:.09,g:.29,b:.9,tr:.09,tg:.29,tb:.9};
function openZnSection(opts){
  if(!ZN)return;
  const o=opts||{};
  if(znOpen&&!znAnimating){
    if(o.scroll)znEl.scrollIntoView({behavior:rm.matches?"auto":"smooth",block:"start"});
    if(o.focus&&znHeading)znHeading.focus({preventScroll:true});
    return;
  }
  if(znRevealTl){znRevealTl.kill();znRevealTl=null}
  if(znClashTl){znClashTl.kill();znClashTl=null}
  if(HAS_GSAP)window.gsap.killTweensOf([znEl,znRevealIn,znGate,znStg,znP1Char,znP2Char]);
  znOpen=true;
  znEl.classList.remove("is-canvas-ready","is-zn-animating");
  if(znGateBtn)znGateBtn.setAttribute("aria-expanded","true");
  if(znReveal){znReveal.removeAttribute("inert");znReveal.setAttribute("aria-hidden","false")}
  if(znHeading)znHeading.classList.add("in");
  if(o.instant||rm.matches||paused||!HAS_GSAP){
    if(znGate)znGate.hidden=true;
    znEl.dataset.znState="open";
    znAnimating=false;
    if(HAS_GSAP)window.gsap.set([znEl,znRevealIn,znGate,znStg,znP1Char,znP2Char].filter(Boolean),{clearProps:"height,minHeight,transform,opacity"});
    if(znResizeCanvas)znResizeCanvas();
    znEl.classList.add("is-canvas-ready");
    if(znCanvasDraw)znCanvasDraw();
    if(inited)req();
    if(o.scroll)znEl.scrollIntoView({behavior:rm.matches?"auto":"smooth",block:"start"});
    if(o.focus&&znHeading)znHeading.focus({preventScroll:true});
    return;
  }
  const startH=znEl.getBoundingClientRect().height;
  if(znGate)znGate.hidden=true;
  znEl.dataset.znState="open";
  window.gsap.set([znEl,znRevealIn].filter(Boolean),{clearProps:"height,minHeight"});
  const endH=znEl.getBoundingClientRect().height;
  const endInnerH=znRevealIn?znRevealIn.getBoundingClientRect().height:0;
  znEl.classList.add("is-zn-animating");
  window.gsap.set(znEl,{height:startH,minHeight:0});
  if(znRevealIn&&endInnerH)window.gsap.set(znRevealIn,{height:endInnerH,minHeight:endInnerH});
  znAnimating=true;
  if(!o.silent&&typeof Music!=="undefined"&&Music.sfx)Music.sfx("select");
  const tl=window.gsap.timeline({
    onComplete:()=>{
      znRevealTl=null;
      znAnimating=false;
      znEl.classList.remove("is-zn-animating");
      window.gsap.set([znEl,znRevealIn].filter(Boolean),{clearProps:"height,minHeight"});
      if(znResizeCanvas)znResizeCanvas();
      znEl.classList.add("is-canvas-ready");
      if(znCanvasDraw)znCanvasDraw();
      if(inited)req();
      if(o.focus&&znHeading)znHeading.focus({preventScroll:true});
    }
  });
  znRevealTl=tl;
  tl.to(znEl,{height:endH,duration:.42,ease:"power3.out"},0);
  if(znStg)tl.fromTo(znStg,{y:18,opacity:0},{y:0,opacity:1,duration:.38,ease:"power3.out",clearProps:"transform,opacity"},.06);
  if(!znSquadMode){
    if(znP1Char)tl.fromTo(znP1Char,{x:-32,opacity:0},{x:0,opacity:1,duration:.42,ease:"power3.out",clearProps:"transform,opacity"},.1);
    if(znP2Char)tl.fromTo(znP2Char,{x:32,opacity:0},{x:0,opacity:1,duration:.42,ease:"power3.out",clearProps:"transform,opacity"},.1);
  }
  tl.call(()=>{reDrawSig(znP1Sig);reDrawSig(znP2Sig)},null,.22);
  if(o.scroll)requestAnimationFrame(()=>znEl.scrollIntoView({behavior:"smooth",block:"start"}));
}
function closeZnSection(opts){
  if(!ZN)return;
  const o=opts||{};
  if(!znOpen&&!znAnimating)return;
  if(znRevealTl){znRevealTl.kill();znRevealTl=null}
  if(znClashTl){znClashTl.kill();znClashTl=null}
  if(HAS_GSAP)window.gsap.killTweensOf([znEl,znRevealIn,znGate,znStg,znP1Char,znP2Char]);
  closeZnPops();
  if(znAll4){znAll4.classList.remove("has-sq-hover");znSqCards.forEach(c=>c.classList.remove("is-hot"))}
  znEl.classList.remove("is-canvas-ready","is-zn-animating");
  if(znStopCanvas)znStopCanvas();
  znOpen=false;
  if(znGateBtn)znGateBtn.setAttribute("aria-expanded","false");
  if(znReveal){znReveal.setAttribute("inert","");znReveal.setAttribute("aria-hidden","true")}
  if(o.instant||rm.matches||paused||!HAS_GSAP){
    znEl.dataset.znState="closed";
    if(znGate)znGate.hidden=false;
    znAnimating=false;
    if(HAS_GSAP)window.gsap.set([znEl,znRevealIn,znGate].filter(Boolean),{clearProps:"height,minHeight,transform,opacity"});
    if(inited)req();
    if(o.focus!==false&&znGateBtn)znGateBtn.focus({preventScroll:true});
    return;
  }
  const startH=znEl.getBoundingClientRect().height;
  znEl.dataset.znState="closed";
  if(znGate)znGate.hidden=false;
  window.gsap.set([znEl,znRevealIn].filter(Boolean),{clearProps:"height,minHeight"});
  const endH=znEl.getBoundingClientRect().height;
  window.gsap.set(znEl,{height:startH,minHeight:0});
  znAnimating=true;
  if(!o.silent&&typeof Music!=="undefined"&&Music.sfx)Music.sfx("hover");
  const tl=window.gsap.timeline({
    onComplete:()=>{
      znRevealTl=null;
      znAnimating=false;
      window.gsap.set(znEl,{clearProps:"height,minHeight"});
      if(inited)req();
      if(o.focus!==false&&znGateBtn)znGateBtn.focus({preventScroll:true});
    }
  });
  znRevealTl=tl;
  tl.to(znEl,{height:endH,duration:.32,ease:"power3.out"},0);
  if(znGate)tl.fromTo(znGate,{opacity:0},{opacity:1,duration:.22,ease:"power3.out",clearProps:"opacity"},.08);
}
function setZnTurn(side){
  znTurn=side?1:0;
  if(znP1)znP1.classList.toggle("is-turn",znTurn===0);
  if(znP2)znP2.classList.toggle("is-turn",znTurn===1);
  if(znPickP1){znPickP1.classList.toggle("on",znTurn===0);znPickP1.setAttribute("aria-pressed",String(znTurn===0))}
  if(znPickP2){znPickP2.classList.toggle("on",znTurn===1);znPickP2.setAttribute("aria-pressed",String(znTurn===1))}
}
const reDrawSig=el=>{if(el&&!rm.matches&&!paused){el.classList.remove("is-drawing");void el.offsetWidth;el.classList.add("is-drawing")}};
const arrowTagSvg='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17L17 7M9 7h8v8"/></svg>';
const closeZnPops=()=>{
  [[znP1Pop,znP1Plate],[znP2Pop,znP2Plate]].forEach(([p,pl])=>{
    if(p)p.hidden=true;
    if(pl)pl.setAttribute("aria-expanded","false");
  });
};
function toggleZnPop(side){
  const pop=side===0?znP1Pop:znP2Pop,plate=side===0?znP1Plate:znP2Plate;
  if(!pop||!plate)return;
  const open=pop.hidden;
  closeZnPops();
  if(open){
    pop.hidden=false;
    plate.setAttribute("aria-expanded","true");
    if(HAS_GSAP&&!rm.matches&&!paused)window.gsap.fromTo(pop,{y:10,opacity:0},{y:0,opacity:1,duration:.24,ease:"power2.out",clearProps:"transform,opacity"});
    if(typeof Music!=="undefined"&&Music.sfx)Music.sfx("hover");
  }
}
const syncZnRosterTags=()=>{
  let ex=3;
  znSlots.forEach((b,i)=>{
    const p1=i===znP1Idx,p2=i===znP2Idx,sq=znSquadMode&&!p1&&!p2,slotNo=p1?1:(p2?2:(sq?ex++:0));
    b.classList.toggle("is-p1",slotNo===1);b.classList.toggle("is-p2",slotNo===2);
    b.classList.toggle("is-p3",slotNo===3);b.classList.toggle("is-p4",slotNo===4);
    b.setAttribute("aria-pressed",String(slotNo>0));
    const tag=b.querySelector(".zn-slot-tag");if(tag)tag.textContent=slotNo?znData[i].code:"";
  });
};
function renderZnDuo(opts){
  if(!ZN)return;
  const o=opts||{},d1=znData[znP1Idx],d2=znData[znP2Idx];
  const key=[Math.min(znP1Idx,znP2Idx),Math.max(znP1Idx,znP2Idx)].join("-");
  const combo=znCombos[key]||znCombos["0-1"];
  closeZnPops();
  if(znDuo){
    znDuo.style.setProperty("--p1-col",d1.col);znDuo.style.setProperty("--p1-tint",d1.tint);
    znDuo.style.setProperty("--p2-col",d2.col);znDuo.style.setProperty("--p2-tint",d2.tint);
  }
  if(znPickP1)znPickP1.textContent=d1.code;
  if(znPickP2)znPickP2.textContent=d2.code;
  if(znP1Mega)znP1Mega.textContent=d1.short;
  if(znP1Img){znP1Img.src=d1.img;znP1Img.alt=d1.alt}
  if(znP1GhostImg)znP1GhostImg.src=d1.img;
  if(znP1Name)znP1Name.textContent=d1.name;
  if(znP1Role)znP1Role.textContent=d1.role;
  if(znP1SigUse)znP1SigUse.setAttribute("href",d1.sig);
  if(znP1Quote)znP1Quote.textContent=d1.quote;
  if(znP1Tags){znP1Tags.setAttribute("aria-label","Fokus "+d1.name);znP1Tags.innerHTML=d1.tags.map(t=>"<li>"+t+"</li>").join("")}
  if(znP2Mega)znP2Mega.textContent=d2.short;
  if(znP2Img){znP2Img.src=d2.img;znP2Img.alt=d2.alt}
  if(znP2GhostImg)znP2GhostImg.src=d2.img;
  if(znP2Name)znP2Name.textContent=d2.name;
  if(znP2Role)znP2Role.textContent=d2.role;
  if(znP2SigUse)znP2SigUse.setAttribute("href",d2.sig);
  if(znP2Quote)znP2Quote.textContent=d2.quote;
  if(znP2Tags){znP2Tags.setAttribute("aria-label","Fokus "+d2.name);znP2Tags.innerHTML=d2.tags.map(t=>"<li>"+t+"</li>").join("")}
  if(znComboTitle)znComboTitle.textContent=combo.title;
  if(znComboDesc)znComboDesc.textContent=combo.desc;
  if(znComboTags)znComboTags.innerHTML=combo.tags.map(tg=>'<li><a class="zn-tag-link" href="'+tg.href+'">'+tg.t+arrowTagSvg+"</a></li>").join("");
  const cRgb=o.focusRgb||(znTurn===0?d1.rgb:d2.rgb);
  znGrid.tr=cRgb[0];znGrid.tg=cRgb[1];znGrid.tb=cRgb[2];
  syncZnRosterTags();
  reDrawSig(znP1Sig);reDrawSig(znP2Sig);
  if(znClashTl){znClashTl.kill();znClashTl=null}
  if(!o.instant&&HAS_GSAP&&!rm.matches&&!paused){
    const tl=window.gsap.timeline();znClashTl=tl;
    if(znEl){znEl.classList.remove("is-shaking");void znEl.offsetWidth;znEl.classList.add("is-shaking");setTimeout(()=>znEl.classList.remove("is-shaking"),240)}
    if(znFlash)tl.fromTo(znFlash,{opacity:0},{opacity:.78,duration:.11,yoyo:true,repeat:1,ease:"power2.out"},0);
    if(znSpeed)tl.fromTo(znSpeed,{opacity:0,scale:.95},{opacity:.9,scale:1.05,duration:.2,yoyo:true,repeat:1,ease:"power2.out"},0);
    if(znP1Char)tl.fromTo(znP1Char,{x:-74,opacity:0},{x:0,opacity:1,duration:.46,ease:"power3.out",clearProps:"transform,opacity"},0);
    if(znP2Char)tl.fromTo(znP2Char,{x:74,opacity:0},{x:0,opacity:1,duration:.46,ease:"power3.out",clearProps:"transform,opacity"},0);
    if(znP1Ghost)tl.fromTo(znP1Ghost,{x:-105,opacity:0},{x:-16,opacity:.24,duration:.54,ease:"power3.out",clearProps:"opacity"},.04);
    if(znP2Ghost)tl.fromTo(znP2Ghost,{x:105,opacity:0},{x:16,opacity:.24,duration:.54,ease:"power3.out",clearProps:"opacity"},.04);
    if(znClashX)tl.fromTo(znClashX,{scale:2.1,rotate:-18},{scale:1,rotate:0,duration:.42,ease:"back.out(1.8)",clearProps:"transform"},0);
  }
  znGrid.vel=Math.min(1.5,znGrid.vel+1.15);
  if(znCanvasDraw)znCanvasDraw();
  if(!o.silent&&typeof Music!=="undefined"&&Music.sfx)Music.sfx(o.sfx||"lock");
}
function setZnSquad(open,silent){
  if(!ZN||!znAll4||!znDuo)return;
  znSquadMode=!!open;
  closeZnPops();
  znDuo.hidden=znSquadMode;znAll4.hidden=!znSquadMode;
  if(znSquad){znSquad.classList.toggle("on",znSquadMode);znSquad.setAttribute("aria-pressed",String(znSquadMode))}
  if(!znSquadMode){znAll4.classList.remove("has-sq-hover");znSqCards.forEach(c=>c.classList.remove("is-hot"))}
  syncZnRosterTags();
  if(znSquadMode&&!silent&&!rm.matches&&!paused){
    if(znEl){znEl.classList.remove("is-shaking");void znEl.offsetWidth;znEl.classList.add("is-shaking");setTimeout(()=>znEl.classList.remove("is-shaking"),240)}
    if(HAS_GSAP){
      if(znFlash)window.gsap.fromTo(znFlash,{opacity:0},{opacity:.8,duration:.12,yoyo:true,repeat:1,ease:"power2.out",overwrite:"auto"});
      if(znSqCards.length)window.gsap.fromTo(znSqCards,{y:36,opacity:0},{y:0,opacity:1,duration:.46,stagger:.055,ease:"back.out(1.3)",clearProps:"transform,opacity"});
      if(znSquadStamp)window.gsap.fromTo(znSquadStamp,{scale:2,rotate:-14,opacity:0},{scale:1,rotate:-6,opacity:1,duration:.38,ease:"back.out(1.8)",clearProps:"transform,opacity"});
    }
    znAll4.querySelectorAll(".zn-sig").forEach(reDrawSig);
    znGrid.vel=Math.min(1.5,znGrid.vel+1.2);
    if(znCanvasDraw)znCanvasDraw();
    if(typeof Music!=="undefined"&&Music.sfx)Music.sfx("lock");
  }
}
function assignZnSide(side,idx){
  if(!ZN)return;
  const k=((idx%znData.length)+znData.length)%znData.length;
  if(znSquadMode)setZnSquad(false,true);
  if(side===0){
    if(k===znP2Idx)znP2Idx=znP1Idx;
    znP1Idx=k;setZnTurn(1);
  }else{
    if(k===znP1Idx)znP1Idx=znP2Idx;
    znP2Idx=k;setZnTurn(0);
  }
  renderZnDuo({sfx:"lock",focusRgb:znData[k].rgb});
}
function swapZnDuo(){
  if(!ZN)return;
  if(znSquadMode)setZnSquad(false,true);
  const t=znP1Idx;znP1Idx=znP2Idx;znP2Idx=t;
  renderZnDuo({sfx:"select"});
}
function pickZnMember(idx){
  if(!ZN)return;
  const k=((idx%znData.length)+znData.length)%znData.length;
  if(znSquadMode){assignZnSide(0,k);return}
  if((znTurn===0&&k===znP2Idx)||(znTurn===1&&k===znP1Idx)){swapZnDuo();return}
  if((znTurn===0&&k===znP1Idx)||(znTurn===1&&k===znP2Idx)){renderZnDuo({sfx:"lock",focusRgb:znData[k].rgb});return}
  assignZnSide(znTurn,k);
}
function randomizeZnDuo(){
  if(!ZN)return;
  if(znSquadMode)setZnSquad(false,true);
  const pairs=[];
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)if(a!==b&&(a!==znP1Idx||b!==znP2Idx))pairs.push([a,b]);
  const pick=pairs[Math.floor(Math.random()*pairs.length)];
  znP1Idx=pick[0];znP2Idx=pick[1];
  renderZnDuo({sfx:"rand"});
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
const nav=$(".hd nav"),ind=document.createElement("i"),hd=$(".hd");ind.className="ind";nav.prepend(ind);const nl=$$(".hd nav a:not(.bt)"),navIds=["masalah","skor","alur","peran","faq","tim"];let hovL=null,actL=null;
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
const syncMot=()=>{H.classList.toggle("paused",paused);[mot,motMob].forEach(b=>{if(!b)return;b.classList.toggle("on",paused);b.setAttribute("aria-pressed",String(paused));b.setAttribute("aria-label",paused?"Lanjutkan animasi":"Jeda animasi")});if(motMob)motMob.textContent=paused?"Lanjutkan animasi":"Jeda animasi";if(paused){if(znClashTl){znClashTl.progress(1).kill();znClashTl=null}if(znRevealTl){znRevealTl.progress(1).kill();znRevealTl=null}if(HAS_GSAP&&ZN){window.gsap.killTweensOf([znEl,znRevealIn,znGate,znStg,znP1Char,znP2Char,znP1Ghost,znP2Ghost,znSpeed,znFlash,znClashX,znSquadStamp,...znSqCards]);window.gsap.set([znEl,znRevealIn].filter(Boolean),{clearProps:"height,minHeight"})}if(znEl)znEl.classList.remove("is-zn-animating");znAnimating=false;if(znOpen&&znResizeCanvas){znResizeCanvas();if(znEl)znEl.classList.add("is-canvas-ready")}}if(znCanvasDraw)znCanvasDraw();if(inited)frame()};
[mot,motMob].forEach(b=>b&&b.addEventListener("click",()=>{paused=!paused;syncMot()}));

// judul: kata terbalik 3D saat muncul
const sp=n=>[...n.childNodes].forEach(c=>{if(c.nodeType===3){const f=document.createDocumentFragment();c.textContent.split(/(\s+)/).forEach(w=>{if(!w)return;if(/^\s+$/.test(w))f.append(" ");else{const e=document.createElement("span");e.className="fw";e.textContent=w;f.append(e)}});c.replaceWith(f)}else if(c.nodeType===1)sp(c)});
$$(".pr h2,.sk h2,.fq h2,.cta h2,.zn-hd h2").forEach(h=>{sp(h);h.querySelectorAll(".fw").forEach((w,i)=>w.style.transitionDelay=i*55+"ms");io.observe(h)});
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
addEventListener("resize",()=>{requestAnimationFrame(()=>{mvt(Math.max(0,cur2))});req()});addEventListener("load",()=>{req();mvt(Math.max(0,cur2))});if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{req()});mvt(Math.max(0,cur2));
if(hov)pm.addEventListener("mousemove",e=>{if(paused)return;const r=pm.getBoundingClientRect();hx=(e.clientX-r.left)/r.width-.5;apply()});

// ===== MUSIK (sintesis Web Audio, tanpa file) =====
const Music=(()=>{let eb=0,an,abuf,sg,fx,c,m,f,dl,iv=null,on=false,st=0,nx=0,nz=null;const hz=n=>440*Math.pow(2,(n-69)/12),E=60/84/2,CH=[[50,57,61,66],[47,54,57,62],[43,50,54,59],[45,52,57,59]];
function osc(ty,fr,t,a,h,d,pk,dest,det){const o=c.createOscillator(),g=c.createGain();o.type=ty;o.frequency.value=fr;if(det)o.detune.value=det;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.setValueAtTime(pk,t+a+h);g.gain.exponentialRampToValueAtTime(.0001,t+a+h+d);o.connect(g);g.connect(dest);o.start(t);o.stop(t+a+h+d+.1)}
function play(s,t){const ch=CH[Math.floor(s/24)%4];
if(s%24===0){ch.forEach((n,i)=>{osc("triangle",hz(n),t,2,3,4,.07,f,i*3);osc("sawtooth",hz(n),t,2.4,3,4,.018,f,-6+i*4)});osc("sine",hz(ch[0]-12),t,.08,5,3,.2,m,0)}
const pool=ch.map(n=>n+12).concat(ch.map(n=>n+24));if(Math.random()>.22)osc("triangle",hz(pool[(s*3+(s>>3))%pool.length]),t,.01,0,.9,.14,f,0);
if(s%2===0){const b=c.createBufferSource(),g=c.createGain(),h=c.createBiquadFilter();b.buffer=nz;h.type="highpass";h.frequency.value=6500;g.gain.setValueAtTime(.03,t);g.gain.exponentialRampToValueAtTime(.0001,t+.05);b.connect(h);h.connect(g);g.connect(m);b.start(t,Math.random()*.8,.06)}}
function init(){c=new(window.AudioContext||window.webkitAudioContext)();m=c.createGain();m.gain.value=0;f=c.createBiquadFilter();f.type="lowpass";f.frequency.value=900;f.Q.value=.6;dl=c.createDelay(2);dl.delayTime.value=E*3;const fb=c.createGain(),wet=c.createGain();fb.gain.value=.38;wet.gain.value=.4;f.connect(m);f.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(wet);wet.connect(m);const comp=c.createDynamicsCompressor();comp.threshold.value=-8;comp.knee.value=6;comp.ratio.value=12;comp.attack.value=.003;comp.release.value=.2;m.connect(comp);comp.connect(c.destination);sg=c.createGain();sg.gain.value=0;sg.connect(comp);fx=c.createGain();fx.gain.value=.9;fx.connect(comp);an=c.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.75;an.minDecibels=-80;an.maxDecibels=-10;abuf=new Uint8Array(an.frequencyBinCount);f.connect(an);nz=c.createBuffer(1,c.sampleRate,c.sampleRate);const d=nz.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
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
sfx(kind){if(!on||muted||!c||c.state!=="running")return;const t=c.currentTime,out=fx||m;if(kind==="hover")osc("triangle",740,t,.004,.012,.032,.028,out,0);else if(kind==="select"){osc("sine",523,t,.005,.018,.075,.045,out,0);osc("triangle",784,t+.03,.005,.025,.1,.035,out,0)}else if(kind==="lock"){osc("sine",130,t,.005,.04,.16,.11,out,0);[523,659,1046].forEach((fr,i)=>osc("triangle",fr,t+i*.028,.008,.07,.24,.04,out,0))}else if(kind==="rand"){[440,587,880].forEach((fr,i)=>osc("triangle",fr,t+i*.045,.005,.02,.08,.032,out,0))}},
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

if(ZN){
  renderZnDuo({instant:true,silent:true});
  setZnTurn(0);
  if(znGateBtn)znGateBtn.addEventListener("click",()=>openZnSection({scroll:true,focus:true}));
  if(znClose)znClose.addEventListener("click",()=>closeZnSection({focus:true}));
  $$('a[href="#tim"]').forEach(a=>a.addEventListener("click",e=>{
    e.preventDefault();
    if(znOpen)znEl.scrollIntoView({behavior:rm.matches?"auto":"smooth",block:"start"});
    else openZnSection({scroll:true,focus:true});
  }));
  if(location.hash==="#tim")openZnSection({instant:true,silent:true,scroll:false,focus:false});
  addEventListener("hashchange",()=>{if(location.hash==="#tim")openZnSection({scroll:true,focus:true})});
  znSlots.forEach((b,k)=>{
    b.addEventListener("click",()=>{if(performance.now()-znDragEndTime<150)return;pickZnMember(k)});
    b.addEventListener("pointerdown",e=>{
      if(e.button!==0&&e.pointerType==="mouse")return;
      if(mq.matches||H.classList.contains("flat")||znSquadMode||!znP1||!znP2||!znDragGhost)return;
      const sx=e.clientX,sy=e.clientY,d=znData[k];
      let moved=false,dropSide=null;
      const onMove=ev=>{
        if(!moved&&Math.hypot(ev.clientX-sx,ev.clientY-sy)>8){
          moved=true;
          if(znDragImg){znDragImg.src=d.img}
          if(znDragTxt){znDragTxt.textContent=d.short}
          znDragGhost.hidden=false;
          znP1.classList.add("is-drop-ready");znP2.classList.add("is-drop-ready");
        }
        if(!moved)return;
        znDragGhost.style.left=ev.clientX+"px";znDragGhost.style.top=ev.clientY+"px";
        const r1=znP1.getBoundingClientRect(),r2=znP2.getBoundingClientRect();
        const hit1=ev.clientX>=r1.left&&ev.clientX<=r1.right&&ev.clientY>=r1.top&&ev.clientY<=r1.bottom;
        const hit2=ev.clientX>=r2.left&&ev.clientX<=r2.right&&ev.clientY>=r2.top&&ev.clientY<=r2.bottom;
        dropSide=hit1?0:(hit2?1:null);
        znP1.classList.toggle("is-drop-over",dropSide===0);
        znP2.classList.toggle("is-drop-over",dropSide===1);
      };
      const onUp=()=>{
        removeEventListener("pointermove",onMove);
        removeEventListener("pointerup",onUp);
        removeEventListener("pointercancel",onUp);
        if(moved){
          znDragEndTime=performance.now();
          znDragGhost.hidden=true;
          znP1.classList.remove("is-drop-ready","is-drop-over");
          znP2.classList.remove("is-drop-ready","is-drop-over");
          if(dropSide!==null)assignZnSide(dropSide,k);
        }
      };
      addEventListener("pointermove",onMove);
      addEventListener("pointerup",onUp);
      addEventListener("pointercancel",onUp);
    });
  });

  if(znP1Plate)znP1Plate.addEventListener("click",e=>{e.stopPropagation();toggleZnPop(0)});
  if(znP2Plate)znP2Plate.addEventListener("click",e=>{e.stopPropagation();toggleZnPop(1)});
  document.addEventListener("click",e=>{
    if((znP1Pop&&!znP1Pop.hidden)||(znP2Pop&&!znP2Pop.hidden)){
      if(!e.target.closest(".zn-fpop")&&!e.target.closest(".zn-fplate"))closeZnPops();
    }
  });

  znSqCards.forEach((c,k)=>{
    c.addEventListener("click",()=>pickZnMember(k));
    const litSq=sfxOn=>{
      if(!znAll4)return;
      znAll4.classList.add("has-sq-hover");
      znSqCards.forEach(x=>x.classList.toggle("is-hot",x===c));
      if(znSquadQuote)znSquadQuote.textContent=znData[k].short+" · "+znData[k].quote;
      reDrawSig(c.querySelector(".zn-sig"));
      const r=znData[k].rgb;znGrid.tr=r[0];znGrid.tg=r[1];znGrid.tb=r[2];
      if(znCanvasDraw)znCanvasDraw();
      if(sfxOn&&typeof Music!=="undefined"&&Music.sfx)Music.sfx("hover");
    };
    c.addEventListener("mouseenter",()=>litSq(true));
    c.addEventListener("focus",()=>litSq(false));
  });
  if(znAll4)znAll4.addEventListener("mouseleave",()=>{
    znAll4.classList.remove("has-sq-hover");
    znSqCards.forEach(x=>x.classList.remove("is-hot"));
  });

  if(znPickP1)znPickP1.addEventListener("click",e=>{e.stopPropagation();setZnTurn(0);if(typeof Music!=="undefined"&&Music.sfx)Music.sfx("hover")});
  if(znPickP2)znPickP2.addEventListener("click",e=>{e.stopPropagation();setZnTurn(1);if(typeof Music!=="undefined"&&Music.sfx)Music.sfx("hover")});
  if(znP1)znP1.addEventListener("click",e=>{if(e.target.closest("button,.zn-fpop"))return;setZnTurn(0)});
  if(znP2)znP2.addEventListener("click",e=>{if(e.target.closest("button,.zn-fpop"))return;setZnTurn(1)});
  if(znSwap)znSwap.addEventListener("click",swapZnDuo);
  if(znRand)znRand.addEventListener("click",randomizeZnDuo);
  if(znSquad)znSquad.addEventListener("click",()=>setZnSquad(!znSquadMode,false));
  if(znSquadBtn)znSquadBtn.addEventListener("click",()=>setZnSquad(true,false));

  addEventListener("keydown",e=>{
    if(H.classList.contains("vid-lock")||!znOpen)return;
    if(e.key==="Escape"){
      if((znP1Pop&&!znP1Pop.hidden)||(znP2Pop&&!znP2Pop.hidden)){closeZnPops();return}
      if(znSquadMode){setZnSquad(false,true);return}
      if(znEl.contains(document.activeElement)){closeZnSection({focus:true});return}
    }
    if((e.key!=="ArrowLeft"&&e.key!=="ArrowRight")||znSquadMode)return;
    if(/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||""))return;
    const r=znEl.getBoundingClientRect();if(r.top>innerHeight*.6||r.bottom<innerHeight*.4)return;
    e.preventDefault();
    const step=e.key==="ArrowRight"?1:-1,other=znTurn===0?znP2Idx:znP1Idx;
    let next=((znTurn===0?znP1Idx:znP2Idx)+step+4)%4;
    if(next===other)next=(next+step+4)%4;
    if(znTurn===0)znP1Idx=next;else znP2Idx=next;
    renderZnDuo({sfx:"select"});
  });

  if(hov){
    const g1x=HAS_GSAP&&znP1Ghost?window.gsap.quickTo(znP1Ghost,"x",{duration:.45,ease:"power3.out"}):null;
    const g2x=HAS_GSAP&&znP2Ghost?window.gsap.quickTo(znP2Ghost,"x",{duration:.45,ease:"power3.out"}):null;
    let lastX=0,lastY=0;
    znEl.addEventListener("mousemove",e=>{
      const r=znEl.getBoundingClientRect(),nx=cl((e.clientX-r.left)/Math.max(1,r.width)),ny=cl((e.clientY-r.top)/Math.max(1,r.height));
      const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;
      znGrid.tx=nx;znGrid.ty=ny;znGrid.tHover=1;znGrid.vel=Math.min(1.5,znGrid.vel+Math.hypot(dx,dy)*.012);
      if(!paused&&!rm.matches){
        const px=nx-.5;
        if(g1x)g1x(-16+px*-14);
        if(g2x)g2x(16+px*14);
      }
    });
    znEl.addEventListener("mouseleave",()=>{
      znGrid.tHover=0;
      if(g1x)g1x(-16);if(g2x)g2x(16);
    });
  }

  // WebGL2/WebGL GLSL Magnetic Blueprint Grid (fallback Canvas 2D)
  (()=>{
    if(!znCanvas)return;
    let gl=null,prog=null,locs=null,ctx2d=null,raf=0,visible=false,w=0,h=0,dpr=1;
    const resize=()=>{
      dpr=Math.min(2,window.devicePixelRatio||1);
      w=Math.max(1,Math.round(znEl.clientWidth*dpr));
      h=Math.max(1,Math.round(znEl.clientHeight*dpr));
      if(znCanvas.width!==w||znCanvas.height!==h){znCanvas.width=w;znCanvas.height=h}
      if(gl)gl.viewport(0,0,w,h);
    };
    znResizeCanvas=resize;
    znStopCanvas=()=>{if(raf){cancelAnimationFrame(raf);raf=0}};
    const initGL=()=>{
      const g=znCanvas.getContext("webgl2",{antialias:false,alpha:false,powerPreference:"low-power"})||znCanvas.getContext("webgl",{antialias:false,alpha:false,powerPreference:"low-power"});
      if(!g)return false;
      const vsSrc="attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}";
      const fsSrc="precision mediump float;uniform vec2 u_res;uniform vec2 u_mouse;uniform float u_hover;uniform float u_vel;uniform float u_dark;uniform float u_focusX;uniform float u_energy;uniform vec3 u_accent;void main(){vec2 uv=gl_FragCoord.xy/u_res;vec2 p=gl_FragCoord.xy;vec2 m=vec2(u_mouse.x*u_res.x,(1.0-u_mouse.y)*u_res.y);vec2 d=p-m;float dist=length(d);float rad=min(u_res.x,u_res.y)*0.36;float lens=exp(-dot(d,d)/max(1.0,rad*rad));float pull=lens*(18.0+min(u_vel,1.5)*20.0)*u_hover;vec2 wp=p-(d/max(dist,1.0))*pull*smoothstep(0.0,26.0,dist);vec2 g1=abs(fract(wp/24.0-0.5)-0.5)*24.0;float l1=1.0-smoothstep(0.0,1.35,min(g1.x,g1.y));vec2 g2=abs(fract(wp/96.0-0.5)-0.5)*96.0;float l2=1.0-smoothstep(0.0,1.5,min(g2.x,g2.y));float cx=(1.0-smoothstep(0.0,1.5,g2.y))*(1.0-smoothstep(4.5,6.0,g2.x));float cy=(1.0-smoothstep(0.0,1.5,g2.x))*(1.0-smoothstep(4.5,6.0,g2.y));float cross=clamp(cx+cy,0.0,1.0);float vFade=smoothstep(0.0,0.14,uv.y)*smoothstep(1.0,0.86,uv.y);vec2 sp=vec2(u_focusX*u_res.x,u_res.y*0.45);float spot=exp(-dot(p-sp,p-sp)/max(1.0,pow(u_res.x*0.28,2.0)));float cg=lens*u_hover;vec3 bg=mix(vec3(0.957,0.969,0.988),vec3(0.047,0.082,0.149),u_dark);vec3 gc=mix(mix(vec3(0.122,0.369,1.0),u_accent,0.55),mix(vec3(0.420,0.592,1.0),u_accent,0.35),u_dark);float la=(l1*(0.045+0.07*cg)+l2*(0.105+0.16*cg)+cross*(0.18+0.35*cg))*vFade*mix(1.0,1.25+u_energy*0.25,u_dark);vec3 col=mix(bg,gc,clamp(la,0.0,0.85));float glow=(spot*0.09+cg*(0.08+u_vel*0.04))*vFade*mix(1.0,1.6,u_dark);col=mix(col,mix(u_accent,vec3(0.42,0.59,1.0),u_dark*0.5),clamp(glow,0.0,0.35));gl_FragColor=vec4(col,1.0);}";
      const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);return g.getShaderParameter(o,g.COMPILE_STATUS)?o:null};
      const vs=sh(g.VERTEX_SHADER,vsSrc),fs=sh(g.FRAGMENT_SHADER,fsSrc);
      if(!vs||!fs)return false;
      const p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p);
      if(!g.getProgramParameter(p,g.LINK_STATUS))return false;
      const buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);
      const a=g.getAttribLocation(p,"a_pos");g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
      g.useProgram(p);
      gl=g;prog=p;
      locs={res:g.getUniformLocation(p,"u_res"),mouse:g.getUniformLocation(p,"u_mouse"),hover:g.getUniformLocation(p,"u_hover"),vel:g.getUniformLocation(p,"u_vel"),dark:g.getUniformLocation(p,"u_dark"),focusX:g.getUniformLocation(p,"u_focusX"),energy:g.getUniformLocation(p,"u_energy"),accent:g.getUniformLocation(p,"u_accent")};
      return true;
    };
    if(!initGL())ctx2d=znCanvas.getContext("2d");
    const draw=()=>{
      if(!znOpen||znAnimating){raf=0;return}
      const s=znGrid,k=rm.matches||paused?1:.12;
      s.mx+=(s.tx-s.mx)*k;s.my+=(s.ty-s.my)*k;s.hover+=(s.tHover-s.hover)*k;s.dark+=(s.tDark-s.dark)*k;s.focusX+=(s.tFocusX-s.focusX)*k;
      s.r+=(s.tr-s.r)*k;s.g+=(s.tg-s.g)*k;s.b+=(s.tb-s.b)*k;s.vel*=.9;
      const en=typeof Music!=="undefined"&&Music.energy?Music.energy():0;
      if(gl&&prog){
        gl.uniform2f(locs.res,w,h);gl.uniform2f(locs.mouse,s.mx,s.my);gl.uniform1f(locs.hover,s.hover);gl.uniform1f(locs.vel,s.vel);
        gl.uniform1f(locs.dark,s.dark);gl.uniform1f(locs.focusX,s.focusX);gl.uniform1f(locs.energy,en);gl.uniform3f(locs.accent,s.r,s.g,s.b);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }else if(ctx2d){
        ctx2d.fillStyle=s.dark>.5?"#0c1526":"#f4f7fc";ctx2d.fillRect(0,0,w,h);
        const step=48*dpr,mx=s.mx*w,my=s.my*h,rad=Math.min(w,h)*.32;
        ctx2d.strokeStyle=s.dark>.5?"rgba(107,151,255,.14)":"rgba(31,94,255,.09)";ctx2d.lineWidth=dpr;
        const warp=(px,py)=>{const dx=px-mx,dy=py-my,d2=dx*dx+dy*dy,f=Math.exp(-d2/(rad*rad))*16*s.hover,dist=Math.max(1,Math.sqrt(d2));return[px-(dx/dist)*f,py-(dy/dist)*f]};
        ctx2d.beginPath();
        for(let x=0;x<=w;x+=step){for(let y=0;y<=h;y+=step/2){const[wx,wy]=warp(x,y);if(y===0)ctx2d.moveTo(wx,wy);else ctx2d.lineTo(wx,wy)}}
        for(let y=0;y<=h;y+=step){for(let x=0;x<=w;x+=step/2){const[wx,wy]=warp(x,y);if(x===0)ctx2d.moveTo(wx,wy);else ctx2d.lineTo(wx,wy)}}
        ctx2d.stroke();
      }
      const moving=Math.abs(s.tx-s.mx)+Math.abs(s.ty-s.my)+Math.abs(s.tHover-s.hover)+Math.abs(s.tDark-s.dark)+Math.abs(s.tFocusX-s.focusX)+s.vel>.004||s.hover>.02||en>.02;
      if(visible&&znOpen&&!znAnimating&&!paused&&!rm.matches&&moving)raf=requestAnimationFrame(draw);else raf=0;
    };
    znCanvasDraw=()=>{if(znOpen&&!znAnimating&&!raf)raf=requestAnimationFrame(draw)};
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{if(!znOpen||znAnimating)return;resize();znCanvasDraw()}).observe(znEl);
    if(znOpen){resize();znEl.classList.add("is-canvas-ready")}
    const cObs=new IntersectionObserver(es=>{visible=es.some(e=>e.isIntersecting);if(visible&&znOpen&&!znAnimating)znCanvasDraw();else if(raf){cancelAnimationFrame(raf);raf=0}},{threshold:.05});
    cObs.observe(znEl);
    znEl.addEventListener("mousemove",()=>{if(visible&&znOpen&&!znAnimating&&!paused&&!rm.matches&&!raf)znCanvasDraw()},{passive:true});
  })();
}
const req=()=>{if(!tk){tk=true;requestAnimationFrame(frame)}};addEventListener("scroll",req,{passive:true});addEventListener("resize",req);inited=true;frame();
if("serviceWorker"in navigator){addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js").catch(()=>{})})}})();

/* ============================================================
   Eignungstest-Plattform · Controller
   Ablauf:  Übersicht → Prüfer-Login → Bewerberdaten → Test → Bericht
   Inhalte kommen aus data/tests.json (Manifest) + data/<test>.json.
   Fragetypen liegen in questionTypes.js (Registry QTYPES).
   ============================================================ */
"use strict";

/* ---------- Zustand ---------- */
let CONFIG=null, MANIFEST=null;
let TEST=null, ITEMS=[], TEILE={}, TEIL_ORDER=[], TOTAL=0;
let responses=[], idx=0;
let candidate={ vorname:"", nachname:"", datum:"", stelle:"" };
let startTime=0, endTime=0;
let pendingTestId=null;
let onlyFlagged=false, collapsed=false;

const AUTH_KEY="eignungstest_examiner";
const SCREENS=["s-overview","s-login","s-candidate","s-quiz","s-result"];
function show(id){ SCREENS.forEach(s=>{ const e=el(s); if(e) e.classList.toggle("active", s===id); }); window.scrollTo({top:0,behavior:"smooth"}); }

/* ---------- Laden ---------- */
async function loadJSON(url){
  const r=await fetch(url,{cache:"no-store"});
  if(!r.ok) throw new Error(url+" (HTTP "+r.status+")");
  return r.json();
}

async function boot(){
  try{
    CONFIG = await loadJSON("data/config.json").catch(()=> ({}));
    MANIFEST = await loadJSON("data/tests.json");
    renderPlatform();
    renderOverview();
    renderAuthStatus();
    show("s-overview");
  }catch(err){ showFatal(err); }
}

function showFatal(err){
  const isFile = location.protocol==="file:";
  const hint = isFile
    ? "Beim Öffnen per Doppelklick (file://) blockiert der Browser das Laden der JSON-Dateien. Bitte über einen lokalen Server (z. B. „python3 -m http.server\") oder die GitHub-Pages-URL öffnen."
    : "Die Daten konnten nicht geladen werden. Bitte prüfe data/tests.json und data/config.json.";
  const c=document.querySelector("#s-overview .card");
  if(c) c.innerHTML='<div class="kicker">Fehler beim Laden</div>'+
    '<h1 style="font-size:26px;line-height:1.15;margin:14px 0 12px">Plattform nicht verfügbar</h1>'+
    '<p class="lede">'+esc(hint)+'</p>'+
    '<p class="note">Technisch: '+esc(String((err&&err.message)||err))+'</p>';
  show("s-overview");
}

/* ---------- Übersicht ---------- */
function renderPlatform(){
  const p=(CONFIG&&CONFIG.platform)||{};
  el("pf-title").textContent = p.title || "Eignungstest-Plattform";
  el("pf-subtitle").textContent = p.subtitle || "";
  el("pf-intro").textContent = p.intro || "";
}

function renderOverview(){
  const grid=el("tiles"); grid.innerHTML="";
  const tests=(MANIFEST&&MANIFEST.tests)||[];
  tests.forEach(t=>{
    const avail = t.available!==false;
    const tile=document.createElement(avail ? "button" : "div");
    tile.className="tile"+(avail?"":" soon");
    if(avail){ tile.type="button"; tile.addEventListener("click", ()=> onPickTest(t.id)); }
    const accent=t.accent||"#7C6BFF";
    tile.innerHTML =
      '<span class="ticon" style="background:'+esc(accent)+'22;color:'+esc(accent)+';border-color:'+esc(accent)+'55">'+esc(t.icon||"?")+'</span>'+
      '<span class="tbody"><span class="ttitle">'+esc(t.title||t.id)+'</span>'+
      '<span class="tsub">'+esc(t.subtitle||"")+'</span></span>'+
      (avail ? '<span class="tgo">→</span>' : '<span class="tsoon">in Vorbereitung</span>');
    grid.appendChild(tile);
  });
}

function renderAuthStatus(){
  const box=el("auth-status");
  if(isAuthed()){
    box.innerHTML='<span class="auth-on">● Prüfer angemeldet</span> <button class="linkbtn" id="btn-logout">abmelden</button>';
    el("btn-logout").addEventListener("click", logout);
  } else {
    box.innerHTML='<span class="auth-off">🔒 Zum Starten eines Tests ist eine Prüfer-Anmeldung nötig</span>';
  }
}

/* ---------- Prüfer-Login (leichter Riegel, keine echte Sicherheit) ---------- */
function isAuthed(){ try{ return sessionStorage.getItem(AUTH_KEY)==="1"; }catch(e){ return false; } }

function onPickTest(id){
  pendingTestId=id;
  if(isAuthed()) proceedToCandidate(id);
  else { el("login-error").textContent=""; el("login-pass").value=""; show("s-login"); setTimeout(()=>el("login-pass").focus(),50); }
}

async function doLogin(){
  const pass=el("login-pass").value;
  const auth=(CONFIG&&CONFIG.auth)||{};
  let ok=false;
  try{
    if(auth.sha256){ ok = (await sha256Hex(pass)) === String(auth.sha256).toLowerCase(); }
    else if(auth.passcode){ ok = pass===auth.passcode; }
    else ok = true;
  }catch(e){
    if(auth.passcode) ok = pass===auth.passcode;
    else { el("login-error").textContent="Passcode-Prüfung nicht möglich – bitte über https oder http://localhost öffnen."; return; }
  }
  if(ok){
    try{ sessionStorage.setItem(AUTH_KEY,"1"); }catch(e){}
    el("login-pass").value=""; el("login-error").textContent="";
    renderAuthStatus();
    if(pendingTestId) proceedToCandidate(pendingTestId); else show("s-overview");
  } else {
    el("login-error").textContent="Falscher Passcode.";
  }
}

function logout(){ try{ sessionStorage.removeItem(AUTH_KEY); }catch(e){} renderAuthStatus(); }

/* ---------- Test laden ---------- */
async function proceedToCandidate(id){
  try{
    await loadTest(id);
    renderCandidate();
    show("s-candidate");
  }catch(err){ showFatal(err); }
}

async function loadTest(id){
  const entry=((MANIFEST&&MANIFEST.tests)||[]).find(t=>t.id===id);
  if(!entry) throw new Error("Test '"+id+"' nicht im Manifest.");
  if(entry.available===false || !entry.file) throw new Error("Test '"+id+"' ist noch nicht verfügbar.");
  TEST = await loadJSON("data/"+entry.file);
  TEST._entry = entry;
  setupTest(TEST);
}

function setupTest(test){
  ITEMS = Array.isArray(test.items) ? test.items : [];
  const sections = Array.isArray(test.sections) ? test.sections : [];
  TEIL_ORDER = sections.map(s=>s.key);
  TEILE={}; sections.forEach(s=>{ TEILE[s.key]="Teil "+s.key+" · "+s.name; });
  TOTAL = ITEMS.length;
}

function testDisplayTitle(){
  if(!TEST) return "";
  const t=(TEST.title||"")+(TEST.titleAccent?(" "+TEST.titleAccent):"");
  return t.trim() || (TEST._entry&&TEST._entry.title) || TEST.id || "Test";
}

/* ---------- Bewerberdaten ---------- */
function renderCandidate(){
  el("cand-test-title").textContent = testDisplayTitle();
  el("cand-meta").textContent = TOTAL+" Aufgaben · "+ITEMS.filter(objType).length+" automatisch bewertet · "+ITEMS.filter(i=>!objType(i)).length+" offen";
  if(!el("cand-datum").value) el("cand-datum").value = todayISO();
  el("cand-error").textContent="";
}
function objType(it){ return it.type!=="text"; }

function startTest(){
  const vorname=el("cand-vorname").value.trim();
  const nachname=el("cand-nachname").value.trim();
  if(!vorname || !nachname){ el("cand-error").textContent="Bitte Vor- und Nachnamen eingeben."; return; }
  candidate = { vorname, nachname, datum: el("cand-datum").value || todayISO(), stelle: el("cand-stelle").value.trim() };
  startTime=Date.now(); endTime=0;
  idx=0; initResponses(); buildSegbar();
  renderQuestion(); show("s-quiz");
}

function initResponses(){ responses = ITEMS.map(it => (QTYPES[it.type] ? QTYPES[it.type].init(it) : null)); }

/* ---------- Segmentleiste ---------- */
function buildSegbar(){ const bar=el("segbar"); bar.innerHTML=""; for(let i=0;i<TOTAL;i++){ const s=document.createElement("div"); s.className="seg"; bar.appendChild(s); } }
function updateSegbar(){
  [...el("segbar").children].forEach((s,i)=>{
    s.className="seg";
    const h=QTYPES[ITEMS[i].type];
    if(h && h.isComplete(ITEMS[i],responses[i]) && i!==idx) s.classList.add("done");
    if(i===idx) s.classList.add("now");
  });
}

/* ---------- Bilder ---------- */
function imageHtml(it){
  if(!it.image) return "";
  return '<figure class="q-image"><img src="'+esc(it.image)+'" alt="'+esc(it.imageAlt||"")+'" loading="lazy"></figure>';
}

/* ---------- Frage rendern ---------- */
function renderQuestion(){
  const it=ITEMS[idx], h=QTYPES[it.type];
  el("q-code").textContent=it.code;
  el("q-type").textContent=(h&&h.label)||it.type;
  el("q-teil").textContent=TEILE[it.teil]||("Teil "+it.teil);
  el("q-title").textContent=it.title;
  el("q-pos").textContent="Aufgabe "+(idx+1)+" / "+TOTAL;
  const lvl=el("q-level");
  if(it.level){ lvl.textContent=it.level; lvl.style.display=""; } else { lvl.style.display="none"; }

  const body=el("q-body"); body.innerHTML="";
  const qp=document.createElement("p"); qp.className="qtext"; qp.textContent=it.q; body.appendChild(qp);
  if(it.image){ const fig=document.createElement("div"); fig.innerHTML=imageHtml(it); body.appendChild(fig.firstChild); }

  const ctx={ mount:body, value:responses[idx], set:v=>{ responses[idx]=v; }, refresh:refreshNext };
  if(h) h.render(ctx, it);

  el("btn-back").style.visibility = idx===0 ? "hidden" : "visible";
  el("btn-next").textContent = idx===TOTAL-1 ? "Auswerten" : "Weiter";
  refreshNext(); updateSegbar();
}
function refreshNext(){ const it=ITEMS[idx], h=QTYPES[it.type]; el("btn-next").disabled = !(h && h.isComplete(it,responses[idx])); }

function next(){
  const it=ITEMS[idx], h=QTYPES[it.type];
  if(!(h && h.isComplete(it,responses[idx]))) return;
  if(idx===TOTAL-1){ renderResult(); show("s-result"); return; }
  idx++; renderQuestion();
}
function back(){ if(idx>0){ idx--; renderQuestion(); } }

/* ---------- Bewertung ---------- */
function statusOf(frac){ if(frac>=0.999) return "full"; if(frac>0) return "part"; return "none"; }
function scoreAll(){ return ITEMS.map((it,i)=> (QTYPES[it.type] ? QTYPES[it.type].score(it,responses[i]) : null)); }

/* ---------- OpenLearn-Verweis ---------- */
function learnLink(it){
  if(!it.learn) return "";
  const url = typeof it.learn==="string" ? it.learn : it.learn.url;
  if(!url) return "";
  const label = (typeof it.learn==="object" && it.learn.label) || "Passende Lerneinheit öffnen";
  return '<a class="learn-link" href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(label)+' →</a>';
}

/* ---------- Ergebnisbericht ---------- */
function renderResult(){
  endTime=Date.now();
  const scores=scoreAll();
  let earned=0,max=0,openCount=0;
  const per={}; TEIL_ORDER.forEach(t=>per[t]={e:0,m:0,open:0});
  ITEMS.forEach((it,i)=>{
    if(!per[it.teil]) per[it.teil]={e:0,m:0,open:0};
    if(scores[i]!==null){ earned+=scores[i]; max++; per[it.teil].e+=scores[i]; per[it.teil].m++; }
    else { openCount++; per[it.teil].open++; }
  });
  const pct = max ? Math.round(earned/max*100) : 0;

  renderReportMeta(pct, earned, max, openCount);

  animateRing(pct);
  el("r-pct").textContent = pct+"%";
  el("r-big").textContent = (+earned.toFixed(2))+" / "+max+" Punkte";
  el("r-note").textContent = "objektiver Teil (automatisch bewertet)";
  el("r-open").innerHTML = "<b>"+openCount+"</b> offene Aufgaben · manuell bewerten";

  let note;
  if(pct>=92) note="1 (sehr gut)"; else if(pct>=81) note="2 (gut)";
  else if(pct>=67) note="3 (befriedigend)"; else if(pct>=50) note="4 (ausreichend)";
  else if(pct>=30) note="5 (mangelhaft)"; else note="6 (ungenügend)";
  let v;
  if(pct>=80) v="Starke objektive Leistung – die Grundlagen sitzen. Im Gespräch lohnt der Blick auf die offenen Aufgaben, um die Tiefe zu prüfen.";
  else if(pct>=55) v="Solide Basis mit klaren Ansatzpunkten. Die markierten Aufgaben zeigen, wo Wiederholung am meisten bringt.";
  else v="Noch einige Lücken. Die Übersicht zeigt, wo am besten anzusetzen ist.";
  el("r-verdict").textContent = v+"  Richtnote (nur objektiver Teil, zur Orientierung): "+note+".";

  const bd=el("r-breakdown"); bd.innerHTML="";
  TEIL_ORDER.forEach(t=>{
    const {e,m,open}=per[t]; const p=m?Math.round(e/m*100):0;
    const row=document.createElement("div"); row.className="brow";
    const openTxt = open? " · "+open+" offen" : "";
    row.innerHTML='<div class="lbl"><b>Teil '+esc(t)+'</b></div>'+
      '<div class="track"><div class="fill" style="width:0%"></div></div>'+
      '<div class="val">'+(m? (+e.toFixed(2))+"/"+m : "–")+openTxt+'</div>';
    bd.appendChild(row);
    requestAnimationFrame(()=>{ row.querySelector(".fill").style.width=p+"%"; });
  });

  const grid=el("r-qgrid"); grid.innerHTML="";
  ITEMS.forEach((it,i)=>{
    const cls = scores[i]===null ? "open" : statusOf(scores[i]);
    const cell=document.createElement("button"); cell.type="button"; cell.className="qcell "+cls; cell.textContent=i+1;
    const stTxt = cls==="full"?"voll richtig":cls==="part"?"teilweise":cls==="none"?"falsch":"offen";
    cell.title="Aufgabe "+(i+1)+" · "+it.code+" · "+stTxt;
    cell.addEventListener("click", ()=>jumpTo(i));
    grid.appendChild(cell);
  });

  const focus=el("r-focus");
  const flagged=ITEMS.map((it,i)=>({it,i,s:scores[i]})).filter(x=> x.s===null || x.s<0.999);
  if(flagged.length===0){
    focus.className="focus allgood";
    focus.innerHTML='<div class="f-title">Schwerpunkte fürs Gespräch</div><ul><li><span class="fq">Alles im objektiven Teil richtig und keine offenen Aufgaben übrig.</span></li></ul>';
  } else {
    focus.className="focus";
    const items=flagged.map(x=>{
      const cls = x.s===null ? "open" : statusOf(x.s);
      const kind = cls==="open"?"offen":cls==="part"?"teilw.":"falsch";
      return '<li><span class="fnum '+cls+'">'+(x.i+1)+'</span><span class="fq"><b>'+esc(x.it.code)+'</b> · '+esc(shortTitle(x.it))+' <span style="color:var(--ink-faint)">('+kind+')</span></span></li>';
    }).join("");
    focus.innerHTML='<div class="f-title">Falsch/offen · '+flagged.length+'</div><ul>'+items+'</ul>';
  }

  buildReview(scores);
  applyFilter();
}

function renderReportMeta(pct, earned, max, openCount){
  const name=[candidate.vorname,candidate.nachname].filter(Boolean).join(" ")||"—";
  const rows=[
    ["Bewerber", name],
    ["Stelle / Ausbildungsberuf", candidate.stelle||"—"],
    ["Datum", formatDateDE(candidate.datum)||"—"],
    ["Test", testDisplayTitle()],
    ["Bearbeitungszeit", formatDuration(endTime-startTime)],
    ["Ergebnis (objektiv)", (+earned.toFixed(2))+" / "+max+" Pkt · "+pct+" %"],
    ["Offene Aufgaben", openCount+" (manuell zu bewerten)"]
  ];
  el("report-meta").innerHTML='<div class="rm-title">Ergebnisbericht</div><div class="rm-grid">'+
    rows.map(r=>'<div class="rm-k">'+esc(r[0])+'</div><div class="rm-v">'+esc(r[1])+'</div>').join("")+'</div>';
}

function shortTitle(it){ return it.title.replace(/^Aufgabe\s*\d+\s*·\s*/,"").replace(/\s*\(Ergänzung\)$/,""); }

function animateRing(pct){
  const ring=el("r-ring");
  const reduce=window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduce){ ring.style.setProperty("--p",pct); return; }
  let cur=0; const step=()=>{ cur+=Math.max(1,(pct-cur)*0.15); if(cur>=pct)cur=pct; ring.style.setProperty("--p",cur.toFixed(1)); if(cur<pct) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- Review-Karten ---------- */
function buildReview(scores){
  const rev=el("r-review"); rev.innerHTML="";
  ITEMS.forEach((it,i)=>{
    const r=responses[i], h=QTYPES[it.type], frac=scores[i];
    const cls = frac===null ? "open" : statusOf(frac);
    const statTxt = cls==="full"?"richtig":cls==="part"?"teilweise":cls==="none"?"falsch":"offen · manuell";
    const wrap=document.createElement("div"); wrap.className="rev"; wrap.dataset.status=cls;
    let html='<div class="rtop"><span class="chip">'+esc(it.code)+'</span><span class="chip-type">'+((h&&h.label)||it.type)+'</span>';
    if(it.level) html+='<span class="chip-level">'+esc(it.level)+'</span>';
    html+='<span class="rstat '+cls+'" style="margin-left:auto">'+statTxt+'</span></div>';
    html+='<div class="rbody"><div class="qtitle" style="margin-top:0">'+esc(it.title)+'</div>';
    html+='<p class="rq">'+esc(it.q)+'</p>';
    if(it.prompt) html+='<p class="qsub" style="white-space:pre-wrap">'+esc(it.prompt)+'</p>';
    if(it.image) html+=imageHtml(it);
    if(h) html+=h.review(it,r);
    if(cls!=="full") html+=learnLink(it);
    html+='</div>';
    wrap.innerHTML=html;
    rev.appendChild(wrap);
  });
}

/* ---------- Springen / Filter / Einklappen ---------- */
function jumpTo(i){
  const card=el("r-review").children[i]; if(!card) return;
  card.classList.remove("hidden","collapsed");
  card.scrollIntoView({behavior:"smooth",block:"center"});
  card.style.transition="box-shadow .3s ease"; card.style.boxShadow="0 0 0 2px var(--accent)";
  setTimeout(()=>{ card.style.boxShadow=""; },1100);
}
function applyFilter(){
  [...el("r-review").children].forEach(card=>{ card.classList.toggle("hidden", onlyFlagged && card.dataset.status==="full"); });
}
function toggleFilter(){
  onlyFlagged=!onlyFlagged;
  el("btn-filter").textContent = onlyFlagged ? "alle anzeigen" : "nur offene & falsche";
  el("btn-filter").classList.toggle("active",onlyFlagged);
  applyFilter();
}
function toggleReview(){
  collapsed=!collapsed;
  document.querySelectorAll(".rev").forEach(r=>r.classList.toggle("collapsed",collapsed));
  el("btn-toggle").textContent = collapsed ? "alle ausklappen" : "alle einklappen";
}

/* ---------- Druck / Reset ---------- */
function printReport(){ window.print(); }
function toOverview(){
  onlyFlagged=false; collapsed=false;
  el("btn-toggle").textContent="alle einklappen";
  el("btn-filter").textContent="nur offene & falsche"; el("btn-filter").classList.remove("active");
  renderAuthStatus();
  show("s-overview");
}

/* ---------- Tastatur ---------- */
document.addEventListener("keydown", e=>{
  if(!el("s-quiz").classList.contains("active")) return;
  const ae=document.activeElement, tag=ae&&ae.tagName;
  const typing = tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT";
  const onButton = tag==="BUTTON";
  const it=ITEMS[idx];
  if(!typing && (it.type==="single"||it.type==="multi") && ["1","2","3","4","5","6","7","8"].includes(e.key)){
    const i=+e.key-1, opts=el("q-body").querySelectorAll(".opt");
    if(i<opts.length){ opts[i].click(); e.preventDefault(); }
  } else if(e.key==="Enter"){
    if(onButton||tag==="TEXTAREA") return;
    const h=QTYPES[it.type];
    if(h && h.isComplete(it,responses[idx])){ next(); e.preventDefault(); }
  } else if(e.key==="ArrowLeft" && !typing){ back(); }
});

/* ---------- Init ---------- */
el("btn-login").addEventListener("click", doLogin);
el("login-pass").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); doLogin(); } });
el("btn-login-back").addEventListener("click", ()=>{ pendingTestId=null; show("s-overview"); });
el("btn-cand-start").addEventListener("click", startTest);
el("btn-cand-back").addEventListener("click", ()=> show("s-overview"));
el("btn-next").addEventListener("click", next);
el("btn-back").addEventListener("click", back);
el("btn-print").addEventListener("click", printReport);
el("btn-overview").addEventListener("click", toOverview);
el("btn-toggle").addEventListener("click", toggleReview);
el("btn-filter").addEventListener("click", toggleFilter);

boot();

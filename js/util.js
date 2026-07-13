/* ============================================================
   Eignungstest-Plattform · Hilfsfunktionen
   Wird als erstes geladen; von questionTypes.js und app.js genutzt.
   ============================================================ */
"use strict";

const el = id => document.getElementById(id);
const LETTERS = ["A","B","C","D","E","F","G","H"];

/* HTML-sicher ausgeben */
function esc(s){ const d=document.createElement("div"); d.textContent = s==null ? "" : s; return d.innerHTML; }

/* Zahl-/Textantwort mit akzeptierten Loesungen vergleichen (Komma/Punkt & Gross/Klein tolerant) */
function matchNum(val, inp){
  if(val==null) return false;
  const v = String(val).trim().toLowerCase().replace(",", ".");
  return (inp.accept||[]).some(a=>{
    const A = String(a).trim().toLowerCase();
    if(v===A) return true;
    const nv=parseFloat(v), na=parseFloat(A);
    return !isNaN(nv) && !isNaN(na) && Math.abs(nv-na) < 1e-9;
  });
}

/* Dauer in ms -> "m:ss" oder "h:mm:ss" */
function formatDuration(ms){
  if(!ms || ms<0) ms=0;
  const s=Math.round(ms/1000), h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=s%60;
  const pad=n=>String(n).padStart(2,"0");
  return h>0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/* Heutiges Datum als ISO (yyyy-mm-dd) fuer <input type=date> */
function todayISO(){
  const d=new Date(), pad=n=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

/* ISO -> deutsches Datum (dd.mm.yyyy) */
function formatDateDE(iso){
  if(!iso) return "";
  const p=String(iso).split("-");
  return (p.length===3) ? `${p[2]}.${p[1]}.${p[0]}` : iso;
}

/* SHA-256 als Hex-String (fuer den Pruefer-Passcode). Nur in sicheren Kontexten
   verfuegbar (https bzw. http://localhost) – auf GitHub Pages und lokalem Server gegeben. */
async function sha256Hex(text){
  if(!(window.crypto && crypto.subtle)) throw new Error("crypto.subtle nicht verfügbar (kein sicherer Kontext)");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

/* ============================================================
   Eignungstest-Plattform · Fragetyp-Registry
   ------------------------------------------------------------
   Jeder Fragetyp ist ein Eintrag in QTYPES mit:
     label       Anzeigename
     init(it)    Startwert der Antwort
     render(ctx,it)   baut die Eingabe in ctx.mount
                 ctx = { mount, value, set(v), refresh() }
                 - Array-Antworten in ctx.value direkt ändern + ctx.refresh()
                 - Einzelwerte via ctx.set(v)
     isComplete(it, r) -> bool   (darf man "Weiter"?)
     score(it, r)      -> Zahl 0..1  oder null (=manuell/offen)
     review(it, r)     -> HTML-Schnipsel mit Antwort + Lösung

   Neuen Typ ergänzen: hier einen Eintrag hinzufügen. App-Logik bleibt unberührt.
   ============================================================ */
"use strict";

/* interne Helfer */
function _choiceRender(ctx, it, multi){
  const box = document.createElement("div"); box.className="options";
  it.options.forEach((opt,i)=>{
    const selected = multi ? (ctx.value||[]).includes(i) : ctx.value===i;
    const b = document.createElement("button");
    b.type="button"; b.className="opt"+(multi?" multi":"")+(selected?" sel":"");
    b.innerHTML = '<span class="tag">'+LETTERS[i]+'</span><span class="txt">'+esc(opt)+'</span>';
    b.addEventListener("click", ()=>{
      if(multi){
        const arr = ctx.value;                 // Array-Referenz
        const p = arr.indexOf(i);
        if(p>=0) arr.splice(p,1); else arr.push(i);
        b.classList.toggle("sel");
      } else {
        ctx.set(i);
        [...box.children].forEach((c,ci)=>c.classList.toggle("sel", ci===i));
      }
      ctx.refresh();
    });
    box.appendChild(b);
  });
  ctx.mount.appendChild(box);
}

function _choiceReview(it, r, multi){
  const chosen  = multi ? new Set(r) : new Set(r===null||r===undefined ? [] : [r]);
  const correct = multi ? new Set(it.correct) : new Set([it.correct]);
  const list = it.options.map((opt,oi)=>{
    const isC=correct.has(oi), isSel=chosen.has(oi);
    let c="", mark="";
    if(isC){ c="correct"; mark = isSel ? "deine Wahl ✓" : "richtig"; }
    else if(isSel){ c="wrong"; mark="deine Wahl ✗"; }
    return '<div class="ri '+c+'"><span class="rtag">'+LETTERS[oi]+'</span><span>'+esc(opt)+'</span>'+(mark?'<span class="mark">'+mark+'</span>':"")+'</div>';
  }).join("");
  return '<div class="rlist">'+list+'</div><p class="expl"><b>Warum:</b> '+esc(it.expl)+'</p>';
}

const QTYPES = {

  single: {
    label:"Multiple Choice",
    init: ()=> null,
    render:(ctx,it)=> _choiceRender(ctx,it,false),
    isComplete:(it,r)=> r!==null && r!==undefined,
    score:(it,r)=> r===it.correct ? 1 : 0,
    review:(it,r)=> _choiceReview(it,r,false)
  },

  multi: {
    label:"Mehrfachauswahl",
    init: ()=> [],
    render:(ctx,it)=> _choiceRender(ctx,it,true),
    isComplete:(it,r)=> Array.isArray(r) && r.length>0,
    score:(it,r)=>{
      const s=new Set(r||[]), c=new Set(it.correct);
      if(s.size!==c.size) return 0;
      for(const x of c) if(!s.has(x)) return 0;
      return 1;
    },
    review:(it,r)=> _choiceReview(it,r,true)
  },

  numeric: {
    label:"Rechenaufgabe",
    init:(it)=> it.inputs.map(()=> ""),
    render(ctx,it){
      const grid=document.createElement("div"); grid.className="numgrid";
      it.inputs.forEach((inp,k)=>{
        const row=document.createElement("div"); row.className="numrow"+(inp.bonus?" bonus":"");
        const lab=document.createElement("label"); lab.textContent=inp.label;
        const f=document.createElement("input"); f.type="text"; f.className="field";
        f.value=ctx.value[k]||""; f.placeholder=inp.ph||""; f.setAttribute("inputmode","text");
        f.addEventListener("input", ()=>{ ctx.value[k]=f.value; ctx.refresh(); });
        row.appendChild(lab); row.appendChild(f); grid.appendChild(row);
      });
      ctx.mount.appendChild(grid);
    },
    isComplete:(it,r)=> it.inputs.every((inp,k)=> inp.bonus || (r[k]||"").trim()!==""),
    score:(it,r)=>{
      let got=0,tot=0;
      it.inputs.forEach((inp,k)=>{ if(inp.bonus) return; tot++; if(matchNum(r[k],inp)) got++; });
      return tot ? got/tot : 0;
    },
    review(it,r){
      const list = it.inputs.map((inp,k)=>{
        const val=(r[k]||"").trim(), ok=matchNum(val,inp);
        if(inp.bonus){
          return '<div class="ri '+(ok?'correct':'')+'"><span class="rtag">⭐</span><span>'+esc(inp.label)+' → deine Antwort: '+(val?esc(val):"—")+' <span style="color:var(--ink-faint)">(richtig: '+esc(inp.accept[0])+')</span></span><span class="mark">Bonus</span></div>';
        }
        return '<div class="ri '+(ok?'correct':'wrong')+'"><span class="rtag">'+LETTERS[k]+'</span><span>'+esc(inp.label)+' → deine Antwort: '+(val?esc(val):"—")+'</span><span class="mark">'+(ok?"✓":"✗ ("+esc(inp.accept[0])+")")+'</span></div>';
      }).join("");
      return '<div class="rlist">'+list+'</div><p class="expl"><b>Rechenweg:</b> '+esc(it.expl)+'</p>';
    }
  },

  match: {
    label:"Zuordnung",
    init:(it)=> it.terms.map(()=> ""),
    render(ctx,it){
      const wrap=document.createElement("div"); wrap.className="matchwrap";
      const dl=document.createElement("ul"); dl.className="desclist";
      it.descs.forEach((d,i)=>{ const li=document.createElement("li"); li.innerHTML='<b>'+(i+1)+'</b><span>'+esc(d)+'</span>'; dl.appendChild(li); });
      wrap.appendChild(dl);
      const rows=document.createElement("div"); rows.className="matchrows";
      it.terms.forEach((t,k)=>{
        const row=document.createElement("div"); row.className="matchrow";
        const term=document.createElement("span"); term.className="term"; term.textContent=t.t;
        const sel=document.createElement("select"); sel.className="sel-in";
        sel.innerHTML='<option value="">– Nr. –</option>'+it.descs.map((_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'</option>').join("");
        sel.value=ctx.value[k]||""; if(sel.value) sel.classList.add("set");
        sel.addEventListener("change", ()=>{ ctx.value[k]=sel.value; sel.classList.toggle("set",!!sel.value); ctx.refresh(); });
        row.appendChild(term); row.appendChild(sel); rows.appendChild(row);
      });
      wrap.appendChild(rows); ctx.mount.appendChild(wrap);
    },
    isComplete:(it,r)=> it.terms.every((t,k)=> (r[k]||"")!==""),
    score:(it,r)=>{ let ok=0; it.terms.forEach((t,k)=>{ if(String(r[k])===String(t.c)) ok++; }); return ok/it.terms.length; },
    review(it,r){
      const list=it.terms.map((t,k)=>{
        const val=r[k]||"", ok=String(val)===String(t.c);
        return '<div class="ri '+(ok?'correct':'wrong')+'"><span class="rtag">'+esc(t.t)+'</span><span>deine Zuordnung: '+(val?"Nr. "+esc(val):"—")+'</span><span class="mark">'+(ok?"✓":"✗ (Nr. "+t.c+")")+'</span></div>';
      }).join("");
      return '<div class="rlist">'+list+'</div><p class="expl"><b>Lösung:</b> '+esc(it.expl)+'</p>';
    }
  },

  fill: {
    label:"Lückentext",
    init:(it)=> it.blanks.map(()=> ""),
    render(ctx,it){
      const p=document.createElement("p"); p.className="filltext";
      it.parts.forEach((part,k)=>{
        p.appendChild(document.createTextNode(part));
        if(k < it.blanks.length){
          const sel=document.createElement("select"); sel.className="sel-in";
          sel.innerHTML='<option value="">– wählen –</option>'+it.bank.map(w=>'<option value="'+esc(w)+'">'+esc(w)+'</option>').join("");
          sel.value=ctx.value[k]||""; if(sel.value) sel.classList.add("set");
          sel.addEventListener("change", ()=>{ ctx.value[k]=sel.value; sel.classList.toggle("set",!!sel.value); ctx.refresh(); });
          p.appendChild(sel);
        }
      });
      ctx.mount.appendChild(p);
    },
    isComplete:(it,r)=> it.blanks.every((b,k)=> (r[k]||"")!==""),
    score:(it,r)=>{ let ok=0; it.blanks.forEach((b,k)=>{ if((r[k]||"")===b) ok++; }); return ok/it.blanks.length; },
    review(it,r){
      const list=it.blanks.map((b,k)=>{
        const val=r[k]||"", ok=val===b;
        return '<div class="ri '+(ok?'correct':'wrong')+'"><span class="rtag">'+(k+1)+'</span><span>deine Wahl: '+(val?esc(val):"—")+'</span><span class="mark">'+(ok?"✓":"✗ ("+esc(b)+")")+'</span></div>';
      }).join("");
      return '<div class="rlist">'+list+'</div><p class="expl"><b>Lösung:</b> '+esc(it.expl)+'</p>';
    }
  },

  text: {
    label:"Offene Aufgabe",
    init: ()=> "",
    render(ctx,it){
      if(it.prompt){ const pr=document.createElement("p"); pr.className="qsub"; pr.style.whiteSpace="pre-wrap"; pr.textContent=it.prompt; ctx.mount.appendChild(pr); }
      const ta=document.createElement("textarea"); ta.className="ta"; ta.value=ctx.value||""; ta.placeholder="Antwort …";
      ta.addEventListener("input", ()=>{ ctx.set(ta.value); });
      ctx.mount.appendChild(ta);
      const hint=document.createElement("div"); hint.className="open-hint";
      hint.textContent = it.noModel ? "Offene Aufgabe – kein richtig/falsch, wird im Gespräch besprochen."
                                    : "Offene Aufgabe – wird nicht automatisch bewertet. Musterlösung folgt in der Auswertung.";
      ctx.mount.appendChild(hint);
    },
    isComplete: ()=> true,
    score: ()=> null,
    review(it,r){
      const val=(r||"").trim();
      let html='<div class="yours '+(val?"":"empty")+'"><span class="yl">Antwort des Bewerbers</span>'+(val?esc(val):"— keine Antwort —")+'</div>';
      html += it.noModel ? '<p class="model">'+esc(it.model)+'</p>' : '<p class="model"><b>Musterlösung:</b> '+esc(it.model)+'</p>';
      return html;
    }
  }

};

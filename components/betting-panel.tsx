"use client";
import {useState} from "react";
import {betLabels,betKinds,maxSips,type Bet,type BetKind,type BetOption,type BetResult} from "../lib/betting";
type Person={id:string,name:string,score:number};
export function BettingEditor({options,onChange}:{options:BetOption[],onChange:(options:BetOption[])=>void}){
 function toggle(kind:BetKind){onChange(options.some(o=>o.kind===kind)?options.filter(o=>o.kind!==kind):[...options,{kind,points:true,sips:false}])}
 function toggleStake(kind:BetKind,which:"points"|"sips"){onChange(options.map(o=>o.kind===kind?{...o,[which]:!o[which]}:o))}
 return <div className="bet-settings round-bet-settings">
  <h3>Vedot ja panokset</h3>
  {betKinds.map(kind=>{const option=options.find(o=>o.kind===kind);return <div className={"bet-editor-option "+(option?"selected":"")} key={kind}>
    <label className="bet-type-label"><input type="checkbox" checked={!!option} onChange={()=>toggle(kind)}/><span>{betLabels[kind]}</span></label>
    {option&&<div className="stake-options"><label><input type="checkbox" checked={option.points} disabled={option.points&&!option.sips} onChange={()=>toggleStake(kind,"points")}/>Pisteet</label><label><input type="checkbox" checked={option.sips} disabled={option.sips&&!option.points} onChange={()=>toggleStake(kind,"sips")}/>Huikat</label></div>}
  </div>})}
  <p className="fine">Yllätys paljastuu vasta, kun kaikki ovat vastanneet. Huikat ovat vapaaehtoisia leikillisiä merkkejä, eivät juomavelvoite.</p>
 </div>
}
export function BettingPanel({options,players,me,initial,busy,onSave,submitted}:{options:BetOption[],players:Person[],me:string,initial:Bet[]|undefined,busy:boolean,onSave:(bets:Bet[])=>void,submitted:boolean}){
 const [draft,setDraft]=useState<Bet[]>(()=>options.map(o=>initial?.find(b=>b.kind===o.kind)||{kind:o.kind,points:0,sips:0,...(o.kind==="worst"?{target:""}:o.kind==="overs"?{target:-1}:{})}));
 const [localError,setLocalError]=useState("");
 const balance=Math.max(0,players.find(p=>p.id===me)?.score||0);
 const totalPoints=draft.reduce((sum,b)=>sum+b.points,0),totalSips=draft.reduce((sum,b)=>sum+b.sips,0);
 const setBet=(kind:BetKind,patch:Partial<Bet>)=>{setDraft(old=>old.map(b=>b.kind===kind?{...b,...patch}:b));setLocalError("")};
 function save(bets:Bet[]){
  const active=bets.filter(b=>b.points>0||b.sips>0);
  if(active.some(b=>(b.kind==="worst"&&!b.target)||(b.kind==="overs"&&(typeof b.target!=="number"||b.target<0)))){setLocalError("Täydennä valintasi.");return;}
  if(bets.some(b=>!Number.isInteger(b.points)||b.points<0||!Number.isInteger(b.sips)||b.sips<0)||active.reduce((sum,b)=>sum+b.points,0)>balance||active.reduce((sum,b)=>sum+b.sips,0)>maxSips){setLocalError("Tarkista panokset. Pistepanos ei saa ylittää saldoa ja huikkamerkkejä voi olla yhteensä enintään 20.");return;}
  setLocalError("");onSave(active);
 }
 const sipEnabled=options.some(o=>o.sips),pointEnabled=options.some(o=>o.points);
 return <div className="bet-panel">
  <h2>Bettauskierros</h2>
  <p className="muted">Arvaus lukittu. Valitse vedot.</p>
  {pointEnabled&&<div className="bet-balance"><span>Pistesaldo</span><strong>{balance} p</strong><small>Oikein: +panos · Väärin: −panos</small></div>}
  {options.map(o=>{const b=draft.find(x=>x.kind===o.kind)!;return <div className={"bet-option "+(b.points||b.sips?"selected":"")} key={o.kind}>
   <div className="bet-choice"><span>{betLabels[o.kind]}</span></div>
   <div className="bet-fields">{o.kind==="worst"&&<label>Pelaaja tai joukkue<select aria-label="Huonoin arvaaja" value={String(b.target||"")} onChange={e=>setBet(o.kind,{target:e.target.value})}><option value="">Valitse nimi</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}{p.id===me?" (sinä)":""}</option>)}</select></label>}
   {o.kind==="overs"&&<label>Ylittäjien määrä<select aria-label="Ylittäjien määrä" value={Number(b.target??-1)} onChange={e=>setBet(o.kind,{target:Number(e.target.value)})}><option value={-1}>Valitse määrä</option>{Array.from({length:players.length+1},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label>}
   <div className="stake-inputs">{o.points&&<label>Pistepanos<input aria-label={"Pistepanos "+betLabels[o.kind]} type="number" min={0} max={balance} disabled={balance===0} value={b.points||""} placeholder="0" onChange={e=>setBet(o.kind,{points:Number(e.target.value)})}/></label>}
   {o.sips&&<label>Huikat<input aria-label={"Huikat "+betLabels[o.kind]} type="number" min={0} max={maxSips} value={b.sips||""} placeholder="0" onChange={e=>setBet(o.kind,{sips:Number(e.target.value)})}/></label>}</div></div>
  </div>})}
  <div className="bet-totals">{pointEnabled&&<span>Pistepanokset <b>{totalPoints} / {balance}</b></span>}{sipEnabled&&<span>Huikat <b>{totalSips} / {maxSips}</b></span>}</div>
  {sipEnabled&&<p className="fine">Huikkamerkit: oikein jaettavaksi, väärin itselle. Vapaaehtoinen leikki, alkoholittomiin juomiin tai pelimerkkeihin.</p>}
  {localError&&<div className="error">{localError}</div>}
  {submitted&&<p className="success-text">Vedot tallennettu. Voit vielä muuttaa niitä.</p>}
  <button className="primary full" disabled={busy||totalPoints+totalSips===0} onClick={()=>save(draft)}>{submitted?"Päivitä vedot":"Lähetä vedot"}</button>
  <button className="secondary full bet-skip" disabled={busy} onClick={()=>{setDraft(old=>old.map(b=>({...b,points:0,sips:0})));save([])}}>Ohita vedot</button>
 </div>
}
export function BetSummary({summary,players,me}:{summary:{results:BetResult[],worst:string[],overCount:number},players:Person[],me?:string}){
 const name=(id:string)=>players.find(p=>p.id===id)?.name||"Tuntematon";
 const results=me?summary.results.filter(b=>b.playerId===me):summary.results;
 return <section className="bet-summary"><h2>Bettauskierroksen tulokset</h2><div className="bet-facts"><div><span>Huonoin arvaus</span><strong>{summary.worst.length?summary.worst.map(name).join(", "):"Ei arvauksia"}</strong></div><div><span>Yli menneet</span><strong>{summary.overCount}</strong></div></div>
 {results.length?results.map((b,i)=><div className="bet-result" key={b.playerId+b.kind+i}><div><b>{name(b.playerId)}</b><small>{betLabels[b.kind]}{b.kind==="worst"?" · "+name(String(b.target)):b.kind==="overs"?" · "+b.target:""} {b.void?"· Mitätön":b.correct?"· Oikein":"· Väärin"}</small></div><div className="bet-result-values">{b.points>0&&<strong className={b.delta>0?"bet-plus":b.delta<0?"bet-minus":"muted"}>{b.delta>0?"+":""}{b.delta} p</strong>}{b.sips>0&&<small className={b.sipDelta>0?"bet-plus":b.sipDelta<0?"bet-minus":"muted"}>{Math.abs(b.sipDelta)} huikkamerkkiä {b.void?"· mitätön":b.sipDelta>0?"jaettavaksi":"itselle"}</small>}</div></div>):<p className="fine">{me?"Et tehnyt vetoja.":"Ei vetoja tällä kierroksella."}</p>}
 </section>
}

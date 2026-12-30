"use client";
import {useEffect,useRef} from "react";
import {DEFAULT_PUNISHMENT,MAX_REACTIONS,type ReactionView} from "../lib/reaction";

export function ReactionEditor({punishments,onChange,disabled}:{punishments:string[];onChange:(p:string[])=>void;disabled:boolean}){
 return <section className="reaction-editor">
   <h3>Reaktioyllätykset</h3>
   <label>Yllätysten määrä
    <input type="number" min={0} max={MAX_REACTIONS} step={1} value={punishments.length} disabled={disabled}
     onChange={e=>{const n=Math.min(MAX_REACTIONS,Math.max(0,Math.floor(Number(e.target.value)||0)));onChange(Array.from({length:n},(_,i)=>punishments[i]??DEFAULT_PUNISHMENT))}}/>
   </label>
   {punishments.length>0&&<>
    <p className="fine">Hälytykset ilmestyvät satunnaisesti pelin aikana. Viimeisenä painanut saa rangaistuksen.</p>
    {punishments.map((p,i)=><label key={i}>Yllätyksen {i+1} rangaistus
     <input value={p} maxLength={120} required disabled={disabled} onChange={e=>onChange(punishments.map((item,j)=>j===i?e.target.value:item))} placeholder="Kirjoita oma rangaistus"/>
    </label>)}
   </>}
 </section>
}

export function ReactionOverlay({event,role,players,busy,connected,error,onPress,onContinue}:{event:ReactionView;role:"host"|"player"|"screen";players:{id:string,name:string}[];busy:boolean;connected:boolean;error:string;onPress:()=>void;onContinue:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;
  if(dialog&&!dialog.open)dialog.showModal();
  return()=>{if(dialog?.open)dialog.close()};
 },[event.id]);
 const finished=event.loserIds!==undefined;
 const names=(event.loserIds||[]).map(id=>players.find(p=>p.id===id)?.name).filter(Boolean).join(" & ");
 return <dialog ref={ref} className={"reaction-overlay "+(finished?"reaction-result":"reaction-active")} aria-labelledby="reaction-title" onCancel={e=>e.preventDefault()}>
  <div className="reaction-inner" aria-live="polite">
   {finished?<><p className="reaction-kicker">{(event.loserIds?.length||0)>1?"HÄVIÄJÄT":"HÄVIÄJÄ"}</p><h1 id="reaction-title" className="reaction-name">{names}</h1><p className="reaction-punishment">{event.punishment}</p>
   {role==="host"?<button className="reaction-continue" onClick={onContinue} disabled={busy}>Jatka peliä</button>:<p className="reaction-sub">Odota, että Kassu jatkaa peliä.</p>}</>:
   <><p className="reaction-kicker">REAKTIOYLLÄTYS</p><h1 id="reaction-title" className="reaction-heading">HÄLYTYS!</h1>
   {role==="player"?event.mePressed?<div className="reaction-confirmed">PAINETTU</div>:<button className="reaction-press" disabled={busy} onClick={onPress}>PAINA</button>:<div className="reaction-indicator" aria-hidden="true">!</div>}
   <p className="reaction-sub">{role==="player"?event.mePressed?"Odotetaan muita pelaajia.":"Paina nappia mahdollisimman nopeasti.":"Pelaajat painavat nappia puhelimillaan."}</p>
   <p className="reaction-progress">{event.pressed} / {event.total} painanut</p></>}
   {!connected&&<p className="reaction-feedback">Yhteys katkennut – yhdistetään uudelleen.</p>}
   {error&&role!=="screen"&&<p className="reaction-feedback" role="alert">{error}</p>}
  </div>
 </dialog>
}

"use client";
import {useEffect,useRef,useState} from "react";
import {prepareQuestionImage,type QuestionImage} from "../lib/question-image";
import {type BetOption,type Bet,type BetResult} from "../lib/betting";
import {BettingEditor,BettingPanel,BetSummary} from "../components/betting-panel";
import {ReactionEditor,ReactionOverlay} from "../components/reaction-surprise";
import {type ReactionView} from "../lib/reaction";
import {JoinQR} from "../components/join-qr";
import {joinUrl} from "../lib/join-link";
import {parseQuestionFile} from "../lib/question-import";
type Q={id:string,title:string,answer:string,unit:string,image?:QuestionImage,betting:boolean,betOptions:BetOption[]};
type Player={id:string,name:string,score:number,submitted:boolean,betDone?:boolean};
type State={revision?:number,reaction?:ReactionView,reactionEnabled?:boolean,reactionRemaining?:number,reactionTotal?:number,code:string,name:string,mode:string,limit:number,win:number,exact:number,round:number,phase:string,total:number,question:{title:string,answer?:number,unit:string,image?:string,betting?:boolean,betOptions?:BetOption[]},players:Player[],bids:{id:string,value:number,over:boolean}[],submitted:number,revealed:number,winners:string[],me?:string,myBid?:number,isHost:boolean,betSubmitted:number,myBets?:Bet[],betSummary?:{results:BetResult[],worst:string[],overCount:number},questions?:{title:string,answer:number,unit:string,image?:string,betting?:boolean,betOptions?:BetOption[]}[]};
type Session={role:"host"|"player"|"screen",code:string,token:string};
const blank=():Q=>({id:crypto.randomUUID(),title:"",answer:"",unit:"€",betting:false,betOptions:[]});
const parse=(s:string)=>{const a=s.trim().replace(/\s/g,"").replace(",",".");return a!==""&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(a)?Number(a):NaN};
const num=(n:number,u="")=>new Intl.NumberFormat("fi-FI",{maximumFractionDigits:12}).format(n)+(u?" "+u:"");
const phaseLabel:Record<string,string>={lobby:"Odotushuone",ready:"Valmiina",betting:"Bettaus",open:"Arvaukset auki",locked:"Paljastus",results:"Kierroksen tulos",finished:"Lopputulokset"};
async function post(data:Record<string,unknown>|FormData){const path=data instanceof FormData?"/api/game?create=1":"/api/game?code="+encodeURIComponent(String(data.code||""));const res=await fetch(path,data instanceof FormData?{method:"POST",body:data}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const out=await res.json() as any;if(!res.ok)throw Error(out.error||"Toiminto epäonnistui.");return out;}
function Brand(){return <div className="brand" aria-label="TarkkaMarkka"><span className="wordmark">Tarkka<span>Markka</span><span className="wordmark-period" aria-hidden="true">.</span></span></div>}
function Scoreboard({s,large=false}:{s:State,large?:boolean}){const players=[...s.players].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));return <section className={"panel scores "+(large?"large-scores":"")}><h2>{s.phase==="finished"?"Lopputulokset":"Pistetilanne"}</h2>{players.length===0?<p className="muted">Ei vielä pelaajia.</p>:players.map((p,i)=><div className="score-row" key={p.id}><span className="rank">{i===0||players[i-1].score!==p.score?i+1:"="}</span><b>{p.name}</b><span className="score-value">{p.score}<small> p</small></span></div>)}</section>}
function QuestionPhoto({src,title}:{src?:string,title:string}){return src?<div className="question-photo"><img src={src} alt={"Kysymyksen kuva: "+title}/></div>:null}
function Reveal({s,screen=false}:{s:State,screen?:boolean}){const final=s.phase==="results"||s.phase==="finished";const showing=s.phase==="locked"||final;const betting=s.phase==="betting";const winners=s.players.filter(p=>s.winners.includes(p.id));return <section className={"reveal "+(screen?"reveal-big":"")+(s.question.image?" has-image":"")}>
  <div className="question-head"><div className="eyebrow round-number">Kierros {String(s.round+1).padStart(2,"0")} / {String(s.total).padStart(2,"0")}{s.question.betting&&<span className="bet-label">BETTAUSKIERROS</span>}</div><h1>{s.question.title}</h1></div>
  <div className="reveal-stage"><QuestionPhoto src={s.question.image} title={s.question.title}/><div className="reveal-content"><div className={"answer "+(final?"answer-visible":"")}><div className="eyebrow">OIKEA VASTAUS</div><div className="answer-number">{final&&s.question.answer!==undefined?num(s.question.answer,s.question.unit):"?"}</div></div>
  {!showing?<div className="waiting-guess"><div className="progress-count"><strong>{betting?s.betSubmitted:s.submitted}<small> / {s.players.length}</small></strong></div><b>{betting?"Vedot saapuvat":s.phase==="open"?"Arvaukset saapuvat":"Odotetaan kierrosta"}</b><div className="status-list">{s.players.map(p=><span className={(betting?p.betDone:p.submitted)?"tag done":"tag"} key={p.id}>{p.name}<small>{(betting?p.betDone:p.submitted)?"Valmis":"Odottaa"}</small></span>)}</div></div>:<><div className="reveal-list" aria-live="polite">
   {s.bids.map(b=>{const p=s.players.find(p=>p.id===b.id);const win=final&&s.winners.includes(b.id);return <div className={"bid-row established "+(b.over?"over":win?"winner":"valid")} key={b.id}><strong>{p?.name}</strong><span className="bid-amount">{num(b.value,s.question.unit)}</span>{b.over?<span className="bid-status">YLI</span>:win?<span className="bid-status">VOITTAJA</span>:<span className="bid-status quiet">OK</span>}</div>})}
   {!final&&Array.from({length:Math.max(0,s.submitted-s.bids.length)},(_,i)=><div className="bid-row hidden-bid" key={"hidden"+i}><strong>Paljastamatta</strong><span className="bid-amount">—</span></div>)}
   {s.submitted===0&&<p className="muted center">Ei arvauksia.</p>}
  </div>{final&&<div className="winner-banner">{winners.length?<>{winners.map(p=>p.name).join(" & ")} {winners.length>1?"voittivat":"voitti"} kierroksen!</>:<>Ei hyväksyttyjä arvauksia – ei arvauspisteitä.</>}</div>}</>}
 </div></div>{final&&s.betSummary&&<BetSummary summary={s.betSummary} players={s.players}/>}</section>}
export default function Home(){
 const [loaded,setLoaded]=useState(false),[session,setSession]=useState<Session|null>(null),[s,setS]=useState<State|null>(null),[view,setView]=useState<"home"|"setup"|"join">("home"),[code,setCode]=useState(""),[playerName,setPlayerName]=useState(""),[gameName,setGameName]=useState("TarkkaMarkka"),[mode,setMode]=useState("individual"),[limit,setLimit]=useState(8),[win,setWin]=useState(1),[exact,setExact]=useState(2),[qs,setQs]=useState<Q[]>([blank(),blank(),blank()]),[guess,setGuess]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[origin,setOrigin]=useState(""),[connected,setConnected]=useState(true),[processing,setProcessing]=useState<string|null>(null);
 const [punishments,setPunishments]=useState<string[]>([]);
 const mutating=useRef(false),seq=useRef(0),lastRound=useRef(-1),latest=useRef({code:"",revision:-1});
 function applyState(data:State){
  const revision=data.revision??0;
  if(latest.current.code===data.code&&revision<latest.current.revision)return;
  if(latest.current.code!==data.code)lastRound.current=-1;
  latest.current={code:data.code,revision};
  setS(data);setConnected(true);
  if(lastRound.current!==data.round){lastRound.current=data.round;setGuess(data.myBid!==undefined?String(data.myBid):"");}
 }
 useEffect(()=>{const u=new URLSearchParams(location.search);const display=u.get("screen"),join=u.get("join");setOrigin(location.origin);
  if(display){setSession({role:"screen",code:display.toUpperCase(),token:""});}
  else if(join){setCode(join.toUpperCase());try{const saved=JSON.parse(localStorage.getItem("arena-session")||"null");if(saved?.code===join.toUpperCase()&&saved.role==="player")setSession(saved);else setView("join");}catch{setView("join");}}
  else {try{const saved=JSON.parse(localStorage.getItem("arena-session")||"null");if(saved)setSession(saved);}catch{}}
  setLoaded(true);
 },[]);
 function remember(v:Session){localStorage.setItem("arena-session",JSON.stringify(v));setSession(v);}
 function leave(){localStorage.removeItem("arena-session");setSession(null);setS(null);latest.current={code:"",revision:-1};lastRound.current=-1;setError("");setView("home");history.replaceState(null,"",location.pathname);}
 useEffect(()=>{if(!session)return;let dead=false,ws:WebSocket|undefined,reconnect:ReturnType<typeof setTimeout>,pollTimer:ReturnType<typeof setTimeout>,subscribeTimer:ReturnType<typeof setTimeout>,delay=500,subscribed=false;
  async function poll(){
   if(dead||subscribed)return;
   try{
    if(mutating.current)return;
    const id=++seq.current;
    const res=await fetch("/api/game?code="+encodeURIComponent(session!.code),{headers:{Authorization:"Bearer "+session!.token},cache:"no-store"});
    const data=await res.json() as any;
    if(dead||id!==seq.current||mutating.current||subscribed)return;
    if(!res.ok){setError(data.error||"Peliä ei löydy.");setConnected(false);return;}
    applyState(data);
   }catch{if(!dead&&!subscribed)setConnected(false);}finally{if(!dead&&!subscribed)pollTimer=setTimeout(poll,1500);}
  }
  function connect(){
   if(dead)return;
   const url=new URL("/api/ws",location.href);url.protocol=url.protocol==="https:"?"wss:":"ws:";url.searchParams.set("code",session!.code);
   ws=new WebSocket(url);const current=ws;
   current.onopen=()=>{current.send(JSON.stringify({type:"subscribe",token:session!.token}));subscribeTimer=setTimeout(()=>current.close(),5000);};
   current.onmessage=event=>{
    if(dead||current!==ws)return;
    try{const msg=JSON.parse(event.data);
     if(msg.type==="state"){subscribed=true;clearTimeout(subscribeTimer);clearTimeout(pollTimer);delay=500;applyState(msg.state);}
     else if(msg.type==="error"){setError(msg.error);setConnected(false);}
    }catch{/* malformed data is ignored */}
   };
   current.onclose=()=>{if(dead||current!==ws)return;clearTimeout(subscribeTimer);subscribed=false;setConnected(false);clearTimeout(pollTimer);poll();reconnect=setTimeout(connect,delay);delay=Math.min(delay*2,10000);};
   current.onerror=()=>current.close();
  }
  connect();poll();
  return()=>{dead=true;clearTimeout(reconnect);clearTimeout(pollTimer);clearTimeout(subscribeTimer);ws?.close();};
 },[session]);
 async function perform(data:Record<string,unknown>|FormData,onSuccess?:(v:any)=>void){if(mutating.current)return;mutating.current=true;++seq.current;setBusy(true);setError("");try{const out=await post(data);applyState(out.state);onSuccess?.(out);}catch(e){setError(e instanceof Error?e.message:"Yhteys epäonnistui.");}finally{mutating.current=false;setBusy(false);}}
 function command(action:string,extra:Record<string,unknown>={}){if(session)perform({action,code:session.code,token:session.token,...extra});}
 function create(){
  const selected=qs.filter(q=>q.title.trim()||q.answer.trim()||q.image||q.betting);
  const questions=selected.map(q=>({title:q.title,unit:q.unit,answer:parse(q.answer),betting:q.betting,betOptions:q.betOptions}));
  if(!questions.length||questions.some(q=>!Number.isFinite(q.answer))){setError("Syötä jokaiselle kysymykselle oikea numeroarvo.");return;}
  if(questions.some(q=>q.betting&&!q.betOptions.length)){setError("Valitse jokaiselle bettauskierrokselle vähintään yksi veto.");return;}
  if(punishments.some(p=>!p.trim()||p.trim().length>120)){setError("Anna jokaiselle reaktioyllätykselle rangaistus.");return;}
  if(selected.reduce((total,q)=>total+(q.image?.blob.size||0),0)>24_000_000){setError("Kuvat ovat yhteensä liian suuria (enintään 24 Mt). Poista muutama kuva.");return;}
  const form=new FormData();
  form.set("game",JSON.stringify({action:"create",name:gameName,mode,limit,win,exact,questions,punishments}));
  selected.forEach((q,i)=>{if(q.image)form.set("image-"+i,q.image.blob,"question-"+(i+1)+".jpg")});
  perform(form,out=>{selected.forEach(q=>{if(q.image)URL.revokeObjectURL(q.image.preview)});setQs([blank(),blank(),blank()]);setPunishments([]);remember({role:"host",code:out.state.code,token:out.token})});
 }
 async function selectImage(id:string,file?:File){
  if(!file||processing||busy)return;
  setProcessing(id);setError("");
  try{
   const next=await prepareQuestionImage(file);
   setQs(old=>old.map(q=>{if(q.id!==id)return q;if(q.image)URL.revokeObjectURL(q.image.preview);return {...q,image:next}}));
  }catch(e){setError(e instanceof Error?e.message:"Kuvan käsittely epäonnistui.")}finally{setProcessing(null)}
 }
 function removeImage(id:string){setQs(old=>old.map(q=>{if(q.id!==id)return q;if(q.image)URL.revokeObjectURL(q.image.preview);return {...q,image:undefined}}))}
 async function importQuestions(file?:File){
  if(!file||busy||processing)return;
  setError("");
  setProcessing("import");
  try{
   if(file.size>250_000)throw new Error("Kysymystiedosto on liian suuri (enintään 250 kt).");
   const imported=parseQuestionFile(await file.text());
   const added:Q[]=imported.map(q=>({id:crypto.randomUUID(),title:q.title,answer:String(q.answer),unit:q.unit,betting:false,betOptions:[]}));
   const existing=qs.filter(q=>q.title.trim()||q.answer.trim()||q.image||q.betting);
   if(existing.length+added.length>100)throw new Error("Pelissä voi olla enintään 100 kysymystä.");
   setQs(old=>[...old.filter(q=>q.title.trim()||q.answer.trim()||q.image||q.betting),...added]);
  }catch(e){setError(e instanceof Error?e.message:"Kysymysten tuonti epäonnistui.");}
  finally{setProcessing(null)}
 }
 function removeQuestion(id:string){setQs(old=>{const q=old.find(q=>q.id===id);if(q?.image)URL.revokeObjectURL(q.image.preview);return old.filter(q=>q.id!==id)})}
 function join(){perform({action:"join",code:code.trim().toUpperCase(),name:playerName},out=>remember({role:"player",code:out.state.code,token:out.token}));}
 function changeQ(i:number,k:"title"|"answer"|"unit",v:string){setQs(old=>old.map((q,j)=>j===i?{...q,[k]:v}:q))}
 async function copy(){if(!s||!origin)return;const url=joinUrl(origin,s.code);try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{window.prompt("Kopioi linkki",url)}}
 const alert=error?<div className="error" role="alert">{error}</div>:null;
 const joinForm=<div className="panel join-card"><h2>Liity peliin</h2><p className="muted">{view==="join"&&code?"Pelikoodi on valmiina. Syötä nimesi.":"Syötä pelikoodi ja nimesi."}</p><form onSubmit={e=>{e.preventDefault();join()}}><label>Pelikoodi<input required autoCapitalize="characters" className="code-input" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8))} placeholder="PELIKOODI" /></label><label>Nimi<input required maxLength={40} value={playerName} onChange={e=>setPlayerName(e.target.value)} placeholder="Pelaajan tai joukkueen nimi"/></label>{alert}<button className="primary full" disabled={busy||!code||!playerName.trim()}>Liity peliin</button></form></div>;
 if(!loaded)return <main className="loading"><Brand/></main>;
 if(session&&!s)return <main className="loading"><Brand/><p>{error||"Yhdistetään peliin…"}</p><button className="secondary" onClick={leave}>Takaisin aloitukseen</button></main>;
 if(session&&s){
  const reaction=s.reaction?<ReactionOverlay event={s.reaction} role={session.role} players={s.players} busy={busy} connected={connected} error={error} onPress={()=>command("reactionPress",{id:s.reaction!.id})} onContinue={()=>command("reactionDismiss")}/>:null;
  if(session.role==="screen")return <main className="screen-page">{reaction}<header className="screen-header"><Brand/><span className="phase-text">{s.name} · {phaseLabel[s.phase]}</span><div className="screen-tools"><span className="room-mini">{s.code}</span><button className="secondary compact" onClick={()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>{})}}>Koko näyttö</button></div></header>{!connected&&<div className="error">Yhteys katkennut – yhdistetään uudelleen…</div>}
   {s.phase==="lobby"?<div className="screen-lobby"><div className="eyebrow">LIITY PUHELIMELLA</div><h1>Valmiina arvaamaan?</h1><div className="screen-invite"><JoinQR origin={origin} code={s.code}/><div className="screen-invite-code"><p>Tai avaa {origin.replace(/^https?:\/\//,"")} ja syötä pelikoodi</p><div className="giant-code">{s.code}</div></div></div><div className="lobby-people">{s.players.map(p=><span className="tag done" key={p.id}>{p.name}</span>)}</div><p>{s.players.length} / {s.limit} liittynyt</p></div>:s.phase==="finished"?<div className="final-screen"><div className="eyebrow">PELI PÄÄTTYI</div><h1>Onnea voittajille!</h1><Scoreboard s={s} large/></div>:<div className="screen-main"><Reveal s={s} screen/><Scoreboard s={s}/></div>}</main>;
  if(session.role==="player"){const p=s.players.find(p=>p.id===s.me);if(!p)return <main className="loading"><Brand/><p>Et ole enää pelihuoneessa.</p><button onClick={leave}>Liity uudelleen</button></main>;const final=s.phase==="results"||s.phase==="finished";return <main className="player-page">{reaction}<header className="top"><Brand/><span className="room-mini">{s.code}</span></header><div className="player-body">{s.phase!=="lobby"&&<div className="round-progress" aria-hidden="true"><span style={{width:((s.round+1)/s.total*100)+"%"}}/></div>}<div className="player-bar"><span>{p.name}</span><span>{p.score} p</span></div>{!connected&&<div className="error">Yhteys katkennut – yritetään uudelleen.</div>}{s.phase==="finished"?<><div className="panel player-main"><h1>Kiitos pelistä!</h1><p>Pisteesi: {p.score}</p></div><Scoreboard s={s}/></>:s.phase==="betting"?<div className="panel player-main betting-main"><div className="eyebrow round-number">Kierros {String(s.round+1).padStart(2,"0")} / {String(s.total).padStart(2,"0")}</div><h1>{s.question.title}</h1><QuestionPhoto src={s.question.image} title={s.question.title}/>{s.myBid!==undefined&&<p className="muted">Oma arvaus: <b>{num(s.myBid,s.question.unit)}</b></p>}<BettingPanel key={s.code+":"+s.round} options={s.question.betOptions||[]} players={s.players} me={p.id} initial={s.myBets} submitted={!!p.betDone} busy={busy} onSave={bets=>command("bet",{round:s.round,bets})}/>{alert}</div>:s.phase==="open"?<div className="panel player-main"><div className="eyebrow round-number">Kierros {String(s.round+1).padStart(2,"0")} / {String(s.total).padStart(2,"0")}</div><h1>{s.question.title}</h1>{s.question.betting&&<span className="bet-label">BETTAUSKIERROS</span>}<QuestionPhoto src={s.question.image} title={s.question.title}/><p className="muted">Arvaa mahdollisimman lähelle. Älä mene yli.</p><form onSubmit={e=>{e.preventDefault();const n=parse(guess);if(!Number.isFinite(n)){setError("Syötä kelvollinen numero.");return;}command("bid",{round:s.round,value:n});}}><label>Arvauksesi<div className="guess-input"><input inputMode="decimal" value={guess} onChange={e=>setGuess(e.target.value)} placeholder="0" required/><span>{s.question.unit}</span></div></label>{alert}<button className="primary full" disabled={busy}>{s.myBid!==undefined?"Päivitä arvaus":"Lähetä arvaus"}</button></form>{s.myBid!==undefined&&<p className="success-text">Arvaus {num(s.myBid,s.question.unit)} vastaanotettu.</p>}</div>:s.phase==="locked"||final?<><div className="panel player-main"><h1>{final?(s.winners.includes(p.id)?"Voitit kierroksen!":"Kierros päättynyt"):"Arvaukset lukittu"}</h1><p>Oma arvaus: <b>{s.myBid!==undefined?num(s.myBid,s.question.unit):"Ei vastausta"}</b></p>{!final&&<p className="muted">Kassu paljastaa arvaukset yhteisellä näytöllä.</p>}</div><Reveal s={s}/>{final&&<Scoreboard s={s}/>}</>:<div className="panel player-main"><h1>{s.phase==="lobby"?"Olet mukana!":"Seuraava kierros"}</h1><p className="muted">Odota, että Kassu avaa kierroksen.</p></div>}</div><button className="text-button exit-player" onClick={()=>{if(confirm("Poistutaanko tästä näkymästä?"))leave()}}>Poistu pelistä</button></main>}
  const isLobby=s.phase==="lobby",isOpen=s.phase==="open",isBetting=s.phase==="betting",isLocked=s.phase==="locked",isResults=s.phase==="results",isReady=s.phase==="ready";
  return <main className="host-page">{reaction}<header className="top"><Brand/><div className="top-actions"><span className={connected?"live connection-status":"connection-status"}>{connected?"Yhteys toimii":"Yhdistetään…"}</span><button className="secondary compact" onClick={()=>window.open("/?screen="+s.code,"arena-screen")}>Esitysnäkymä</button><button className="text-button" onClick={()=>{if(confirm("Poistutaanko Kassun näkymästä? Tallenna ensin pelilinkki ja pidä tämä selain auki."))leave()}}>Poistu</button></div></header>
   <div className="host-heading"><div><div className="eyebrow">KASSU · {phaseLabel[s.phase]}</div><h1>{s.name}</h1></div><div className="code-box"><span>PELIKOODI</span><strong>{s.code}</strong><button className="secondary compact" onClick={copy}>{copied?"Kopioitu":"Kopioi linkki"}</button></div></div>
   {alert}<div className="host-grid"><aside className="host-side"><section className="panel"><div className="section-heading"><h2>{s.mode==="teams"?"Joukkueet":"Pelaajat"}</h2><b>{s.players.length}/{s.limit}</b></div>{s.players.length===0?<p className="muted">Jaa liittymislinkki kavereille.</p>:s.players.map(p=><div className="participant" key={p.id}><span className={"dot "+((isBetting?p.betDone:p.submitted)?"green":"")}/><b>{p.name}</b>{isLobby?<button className="text-button small" onClick={()=>command("remove",{id:p.id})}>Poista</button>:<small>{isBetting?(p.betDone?"Veto tehty":"Odottaa vetoa"):(p.submitted?"Vastannut":"Odottaa")}</small>}</div>)}</section><section className="panel question-list"><h2>Kysymykset</h2>{s.questions?.map((q,i)=><div className={"mini-question "+(i===s.round?"active-question":"")} key={i}><span>{i+1}</span><div><b>{q.title}</b><small>{num(q.answer,q.unit)}</small>{q.betting&&<span className="mini-bet">BETTAUS</span>}</div>{q.image&&<img className="mini-question-image" src={q.image} alt=""/>}</div>)}</section></aside>
   <div className="host-center">{isLobby?<section className="panel lobby-panel"><h2>Odotushuone</h2><p className="muted">Skannaa QR-koodi, jaa pelikoodi tai kopioi liittymislinkki. Aloita, kun kaikki ovat mukana.</p><JoinQR origin={origin} code={s.code}/><div className="giant-code small-code">{s.code}</div>{s.reactionEnabled&&s.players.length<2&&<p className="muted">Reaktioyllätyksiin tarvitaan vähintään kaksi pelaajaa.</p>}<button className="primary full" disabled={busy||s.players.length<(s.reactionEnabled?2:1)} onClick={()=>command("start")}>Aloita</button></section>:s.phase==="finished"?<section className="panel lobby-panel"><h1>Visailu päättyi!</h1><p className="muted">Lopullinen pistetaulukko on valmis.</p><Scoreboard s={s} large/></section>:<><Reveal s={s}/><section className="panel controls"><div><div className="eyebrow">VAIN KASSULLE</div><div className="correct-host">Oikea: <strong>{num(s.question.answer!,s.question.unit)}</strong></div></div><div className="control-actions">
   {isReady&&<button className="primary" disabled={busy} onClick={()=>command("start")}>Avaa arvaukset</button>}
   {isBetting&&<button className="primary" disabled={busy} onClick={()=>{if(s.betSubmitted===s.players.length||confirm("Kaikki eivät ole vielä tehneet valintaa. Suljetaanko vedot silti?"))command("closeBets")}}>Sulje vedot ({s.betSubmitted}/{s.players.length})</button>}
   {isOpen&&<button className="primary" disabled={busy||(!!s.question.betting&&s.submitted!==s.players.length)} onClick={()=>{if(s.submitted===s.players.length||confirm("Kaikki eivät ole vastanneet. Lukitaanko silti?"))command("lock")}}>{s.question.betting?"Avaa vedot":"Lukitse arvaukset"} ({s.submitted}/{s.players.length})</button>}
   {isLocked&&<>{s.revealed===0&&<button className="secondary" disabled={busy} onClick={()=>command("reopen")}>{s.question.betting?"Avaa vedot uudelleen":"Avaa uudelleen"}</button>}<button className="primary" disabled={busy} onClick={()=>command("reveal")}>{s.revealed<s.submitted?"Paljasta seuraava ("+(s.revealed+1)+"/"+s.submitted+")":"Paljasta oikea vastaus"}</button></>}
   {isResults&&<button className="primary" disabled={busy} onClick={()=>command("next")}>{s.round+1===s.total?"Lopputulokset":"Seuraava kierros"}</button>}
   </div></section></>}</div><aside className="host-right"><Scoreboard s={s}/><section className="panel rules"><h2>Pisteytys</h2><p><b>{s.win} p</b> lähin ylittämätön</p><p><b>{s.exact} p</b> täsmälleen oikein</p><p><b>0 p</b> muille</p>{!!s.reactionTotal&&<p className="reaction-count"><b>{s.reactionRemaining} / {s.reactionTotal}</b> reaktioyllätystä jäljellä</p>}</section></aside></div></main>;
 }
 return <main className="front-page"><header className="top"><Brand/>{view!=="home"&&<button className="secondary compact" onClick={()=>{setView("home");setError("")}}>Takaisin</button>}</header>
 {view==="home"?<div className="front-content"><section className="hero"><h1>Ketä osaa arvioida parhaiten<span className="accent">?</span></h1><p>Kenellä on rahat niin tiukilla että joutuu kattomaan hintalappuja?</p></section><div className="front-options">{joinForm}<div className="panel host-card"><h2>Kassun pelikonsoli</h2><p className="muted">Luo kysymykset, lisää kuvat ja aloita peli.</p><button className="secondary full" onClick={()=>{setError("");setView("setup")}}>Luo peli</button></div></div></div>:view==="join"?<div className="join-only">{joinForm}</div>:<div className="setup-wrap"><div className="setup-heading"><div className="eyebrow">KASSU</div><h1>Luo visailu</h1><p className="muted">Lisää kysymykset, vastaukset ja kuvat.</p></div><div className="setup-grid"><section className="panel setup-main"><div className="section-heading"><h2>Kysymykset</h2><span className="muted">{qs.length} kysymystä</span></div>
 <label>Tuo kysymykset JSON-tiedostosta<input type="file" accept=".json,application/json" disabled={busy||!!processing} onChange={e=>{const file=e.target.files?.[0];e.target.value="";void importQuestions(file)}}/></label>
 {qs.map((q,i)=><div className="question-editor" key={q.id}>
   <div className="editor-top"><span className="q-num">Kysymys {i+1}</span><label className={"bet-toggle "+(q.betting?"active":"")}><input type="checkbox" checked={q.betting} onChange={e=>setQs(old=>old.map(item=>item.id===q.id?{...item,betting:e.target.checked}:item))}/><span>Bettauskierros</span></label><button className="remove" aria-label={"Poista kysymys "+(i+1)} disabled={qs.length===1||!!processing||busy} onClick={()=>removeQuestion(q.id)}>Poista</button></div>
   <div className="editor-fields"><label>Kysymyksen teksti<input aria-label={"Kysymys "+(i+1)} value={q.title} onChange={e=>changeQ(i,"title",e.target.value)} placeholder="Paljonko esine maksaa?"/></label><div className="editor-number"><label>Oikea arvo<input aria-label={"Oikea arvo "+(i+1)} inputMode="decimal" value={q.answer} onChange={e=>changeQ(i,"answer",e.target.value)} placeholder="0"/></label><label>Yksikkö<input aria-label={"Yksikkö "+(i+1)} value={q.unit} onChange={e=>changeQ(i,"unit",e.target.value)} placeholder="€"/></label></div></div>
   <div className={"image-picker "+(q.image?"with-preview":"")} tabIndex={0} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="copy"}} onDrop={e=>{e.preventDefault();selectImage(q.id,e.dataTransfer.files[0])}} onPaste={e=>{const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith("image/"));if(file){e.preventDefault();selectImage(q.id,file)}}}>
    {q.image?<img className="editor-thumbnail" src={q.image.preview} alt="Kysymyksen kuvan esikatselu"/>:null}
    <div className="upload-info"><b>{processing===q.id?"Käsitellään kuvaa…":q.image?q.image.name:"Lisää kysymykseen kuva"}</b><small>{q.image?"Kuva näkyy pelaajille ja esitysnäkymässä.":"Valitse, vedä tai liitä kuva tähän. (Valinnainen)"}</small></div>
    <div className="upload-actions"><label className={"secondary compact file-label "+(processing||busy?"disabled":"")}>{q.image?"Vaihda":"Valitse kuva"}<input type="file" accept="image/*" aria-label={"Valitse kuva kysymykseen "+(i+1)} disabled={!!processing||busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";selectImage(q.id,file)}}/></label>{q.image&&<button className="text-button small remove-image" disabled={!!processing||busy} onClick={()=>removeImage(q.id)}>Poista kuva</button>}</div>
   </div>
   {q.betting&&<BettingEditor options={q.betOptions} onChange={opts=>setQs(old=>old.map(item=>item.id===q.id?{...item,betOptions:opts}:item))}/>}
 </div>)}
 <button className="secondary full add" onClick={()=>setQs(old=>[...old,blank()])} disabled={qs.length>=100||!!processing||busy}>+ Lisää kysymys</button></section><section className="panel settings"><h2>Peliasetukset</h2><label>Visailun nimi<input maxLength={80} value={gameName} onChange={e=>setGameName(e.target.value)}/></label><label>Pelimuoto</label><div className="seg"><button className={mode==="individual"?"selected":""} onClick={()=>{setMode("individual");setLimit(8)}}>Yksilöt</button><button className={mode==="teams"?"selected":""} onClick={()=>{setMode("teams");setLimit(3)}}>Joukkueet</button></div><label>Enimmäismäärä<input type="number" min={2} max={24} value={limit} onChange={e=>setLimit(+e.target.value)}/></label><div className="split"><label>Voitto (p)<input type="number" min={1} max={100} value={win} onChange={e=>setWin(+e.target.value)}/></label><label>Täsmäosuma (p)<input type="number" min={win} max={100} value={exact} onChange={e=>setExact(+e.target.value)}/></label></div><ReactionEditor punishments={punishments} onChange={setPunishments} disabled={busy||!!processing}/>{alert}<button className="primary full" disabled={busy||!!processing} onClick={create}>{busy?"Tallennetaan peliä ja kuvia…":"Luo pelihuone"}</button><p className="fine">Vastaus on vain Kassun nähtävissä siihen asti, kun se paljastetaan.</p></section></div></div>}
 <footer>Lähin ylittämätön voittaa.</footer></main>
}

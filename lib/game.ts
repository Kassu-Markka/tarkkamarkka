import {validateBets,evaluateBets,type BetOption,type BetSlip,type BetResult} from "./betting.ts";
import {armReaction,startReaction,tickReaction,pressReaction,dismissReaction,reactionView,type PlannedReaction,type Reaction} from "./reaction.ts";
export type Question={title:string,answer:number,unit:string,image?:string,betting?:boolean,betOptions?:BetOption[]};
export type Player={id:string,name:string,token:string,score:number};
export type Bid={id:string,value:number};
export type Room={code:string,host:string,name:string,mode:"teams"|"individual",limit:number,win:number,exact:number,round:number,phase:"lobby"|"ready"|"betting"|"open"|"locked"|"results"|"finished",questions:Question[],players:Player[],bids:Bid[],revealed:number,bets?:BetSlip[],betSummary?:{results:BetResult[],worst:string[],overCount:number},history:{round:number,winners:string[],bids:Bid[]}[],reactionPlan?:PlannedReaction[],reactionAt?:number,reaction?:Reaction,reactionTotal?:number};
export function number(v:unknown){if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1e15)throw new Error("Syötä kelvollinen numero.");return v}
export function ordered(r:Room){const a=r.questions[r.round].answer;return [...r.bids].sort((x,y)=>Number(x.value>a)-Number(y.value>a)||x.value-y.value||x.id.localeCompare(y.id))}
export function winners(r:Room){let valid=r.bids.filter(b=>b.value<=r.questions[r.round].answer);if(!valid.length)return [];const best=Math.max(...valid.map(b=>b.value));return valid.filter(b=>b.value===best).map(b=>b.id)}
export function publicView(r:Room,token:string){
 const host=token===r.host, me=r.players.find(p=>p.token===token);
 const q=r.questions[r.round], final=r.phase==="results"||r.phase==="finished";
 const reveal=r.phase==="locked"||final;const betsVisible=host||r.phase==="betting"||reveal; const list=reveal?ordered(r).slice(0,final?r.bids.length:r.revealed).map(b=>({id:b.id,value:b.value,over:b.value>q.answer})): [];
 return {reaction:reactionView(r,me?.id),reactionEnabled:!!(r.reaction||r.reactionPlan?.length),...(host?{reactionRemaining:(r.reactionPlan?.length||0)+(r.reaction?1:0),reactionTotal:r.reactionTotal||0}:{}),code:r.code,name:r.name,mode:r.mode,limit:r.limit,win:r.win,exact:r.exact,round:r.round,phase:r.phase,total:r.questions.length,question:{title:q.title,unit:q.unit,betting:!!q.betting&&betsVisible,...(q.betting&&betsVisible?{betOptions:q.betOptions||[]}:{}),...(q.image&&(host||r.phase!=="lobby")?{image:q.image}:{}),...(final||host?{answer:q.answer}:{})},players:r.players.map(p=>({id:p.id,name:p.name,score:p.score,submitted:r.bids.some(b=>b.id===p.id),betDone:!!r.bets?.some(b=>b.playerId===p.id)})),bids:list,submitted:r.bids.length,revealed:r.revealed,winners:final?winners(r):[],betSubmitted:r.bets?.length||0,myBets:me?r.bets?.find(b=>b.playerId===me.id)?.bets:undefined,betSummary:final?r.betSummary:undefined,me:me?.id,myBid:me?r.bids.find(b=>b.id===me.id)?.value:undefined,isHost:host,...(host?{questions:r.questions}:{}),history:final?r.history.map(h=>({round:h.round,winners:h.winners})):[]};
}
export function action(r:Room,a:any,now=Date.now()){
 tickReaction(r,now);
 if(a.action==="reactionPress"){pressReaction(r,a.token,a.id);return;}
 if(a.action==="reactionDismiss"){if(a.token!==r.host)throw new Error("Vain Kassu voi tehdä tämän.");dismissReaction(r,now);return;}
 // During an interruption, a racing ordinary command must not change the quiz.
 if(r.reaction){
  if(a.token!==r.host&&!r.players.some(p=>p.token===a.token))throw new Error("Liity ensin peliin.");
  return;
 }
 if(a.action==="join"){
  if(r.phase!=="lobby")throw new Error("Peli on jo alkanut.");
  const name=String(a.name||"").trim().slice(0,40);if(!name)throw new Error("Anna nimi.");
  if(r.players.length>=r.limit)throw new Error("Pelihuone on täynnä.");
  if(r.players.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw new Error("Nimi on jo käytössä.");
  const p={id:crypto.randomUUID(),token:crypto.randomUUID(),name,score:0};r.players.push(p);return p.token;
 }
 if(a.action==="bet"){
  const p=r.players.find(p=>p.token===a.token);if(!p)throw new Error("Liity ensin peliin.");
  if(r.phase!=="betting"||a.round!==r.round||!r.questions[r.round].betting)throw new Error("Vedonlyönti ei ole auki.");
  const bets=validateBets(a.bets,r.questions[r.round].betOptions||[],r.players,p.id);
  r.bets=(r.bets||[]).filter(s=>s.playerId!==p.id);r.bets.push({playerId:p.id,bets});return;
 }
 if(a.action==="bid"){
  const p=r.players.find(p=>p.token===a.token);if(!p)throw new Error("Liity ensin peliin.");
  if(r.phase!=="open"||a.round!==r.round)throw new Error("Kierroksen vastausaika on päättynyt.");
  const value=number(a.value);const b=r.bids.find(b=>b.id===p.id);if(b)b.value=value;else r.bids.push({id:p.id,value});return;
 }
 if(a.token!==r.host)throw new Error("Vain Kassu voi tehdä tämän.");
 switch(a.action){
  case "start":if(!["lobby","ready"].includes(r.phase))throw new Error("Kierrosta ei voi avata.");if(!r.players.length)throw new Error("Odotetaan pelaajia.");if(r.reactionPlan?.length&&r.players.length<2)throw new Error("Reaktioyllätyksiin tarvitaan vähintään kaksi pelaajaa.");r.phase="open";armReaction(r,now);break;
  case "closeBets":if(r.phase!=="betting")throw new Error("Vedonlyönti ei ole auki.");r.phase="locked";r.revealed=0;break;
  case "lock":if(r.phase!=="open")throw new Error("Kierros ei ole auki.");if(r.questions[r.round].betting&&r.bids.length!==r.players.length)throw new Error("Kaikkien täytyy vastata ennen kierroksen sulkemista.");r.phase=r.questions[r.round].betting?"betting":"locked";r.revealed=0;break;
  case "reopen":if(r.phase!=="locked"||r.revealed!==0)throw new Error("Paljastus on alkanut.");r.phase=r.questions[r.round].betting?"betting":"open";break;
  case "reveal":if(r.phase!=="locked")throw new Error("Et voi paljastaa nyt.");if(r.revealed<r.bids.length){r.revealed++;break;}
   const ids=winners(r);for(const p of r.players){if(ids.includes(p.id))p.score+=r.bids.find(b=>b.id===p.id)!.value===r.questions[r.round].answer?r.exact:r.win}
   if(r.questions[r.round].betting){
    r.betSummary=evaluateBets(r.bets||[],r.bids,r.questions[r.round].answer,ids);
    for(const result of r.betSummary.results){const p=r.players.find(p=>p.id===result.playerId);if(p)p.score+=result.delta}
   }
   r.history.push({round:r.round,winners:ids,bids:[...r.bids]});r.phase="results";break;
  case "next":if(r.phase!=="results")throw new Error("Viimeistele kierros ensin.");if(startReaction(r,now))break;if(r.round===r.questions.length-1){r.phase="finished";break;}r.round++;r.phase="ready";r.bids=[];r.bets=[];r.betSummary=undefined;r.revealed=0;break;
  case "remove":if(r.phase!=="lobby")throw new Error("Pelaajan voi poistaa vain ennen peliä.");r.players=r.players.filter(p=>p.id!==a.id);break;
  default:throw new Error("Tuntematon toiminto.");
 }
}

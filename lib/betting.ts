export type BetKind = "self" | "worst" | "overs";
export type BetOption = {kind:BetKind; points:boolean; sips:boolean};
export type Bet = {kind:BetKind; target?:string|number; points:number; sips:number};
export type BetSlip = {playerId:string; bets:Bet[]};
export type BetResult = Bet & {playerId:string; correct:boolean; delta:number; sipDelta:number; void?:boolean};
export const betLabels:Record<BetKind,string>={self:"Oma arvaus on paras",worst:"Kenen arvaus on huonoin?",overs:"Kuinka monen arvaus menee yli?"};
export const betKinds:BetKind[]=["self","worst","overs"];
export const maxSips=20;
export function normalizeBetOptions(input:unknown):BetOption[]{
 if(!Array.isArray(input)||input.length<1||input.length>3)throw new Error("Valitse vähintään yksi veto bettauskierrokselle.");
 const seen=new Set<string>();
 return input.map((v:any)=>{
  if(!v||!betKinds.includes(v.kind)||seen.has(v.kind)||(v.points!==true&&v.sips!==true))throw new Error("Valitse jokaiselle vedolle sallittu panos.");
  seen.add(v.kind);return {kind:v.kind,points:v.points===true,sips:v.sips===true};
 });
}
export function validateBets(input:unknown,options:BetOption[],players:{id:string,score:number}[],playerId:string):Bet[]{
 if(!Array.isArray(input)||input.length>options.length)throw new Error("Virheelliset vedot.");
 const seen=new Set<string>();let pointTotal=0,sipTotal=0;
 const result:Bet[]=input.map((raw:any)=>{
  const option=options.find(o=>o.kind===raw?.kind);
  if(!option||seen.has(option.kind))throw new Error("Tätä vetoa ei voi tehdä.");
  const kind=option.kind;seen.add(kind);
  let target:string|number|undefined;
  if(kind==="worst"){if(typeof raw.target!=="string"||!players.some(p=>p.id===raw.target))throw new Error("Valitse pelaaja tai joukkue.");target=raw.target}
  if(kind==="overs"){if(!Number.isInteger(raw.target)||raw.target<0||raw.target>players.length)throw new Error("Valitse kelvollinen ylittäjien määrä.");target=raw.target}
  const points=raw.points,sips=raw.sips;
  if(!Number.isInteger(points)||points<0||points>1_000_000||(!option.points&&points!==0)||!Number.isInteger(sips)||sips<0||sips>maxSips||(!option.sips&&sips!==0)||points+sips===0)throw new Error("Tarkista vedon panokset.");
  pointTotal+=points;sipTotal+=sips;return {kind,target,points,sips};
 });
 if(pointTotal>Math.max(0,players.find(p=>p.id===playerId)?.score||0))throw new Error("Panokset eivät voi ylittää käytettävissä olevia pisteitä.");
 if(sipTotal>maxSips)throw new Error("Huikkamerkkejä voi panostaa enintään 20 kierroksessa.");
 return result;
}
export function evaluateBets(slips:BetSlip[],bids:{id:string,value:number}[],answer:number,winners:string[]){
 const over=bids.filter(b=>b.value>answer);
 let worst:string[]=[];
 if(over.length){const value=Math.max(...over.map(b=>b.value));worst=over.filter(b=>b.value===value).map(b=>b.id)}
 else if(bids.length){const value=Math.min(...bids.map(b=>b.value));worst=bids.filter(b=>b.value===value).map(b=>b.id)}
 const results:BetResult[]=slips.flatMap(s=>s.bets.map(b=>{
  const correct=b.kind==="self"?winners.includes(s.playerId):b.kind==="worst"?worst.includes(String(b.target)):b.target===over.length;
  const delta=!bids.length?0:correct?b.points:-b.points;
  const sipDelta=!bids.length?0:correct?b.sips:-b.sips;
  return {...b,playerId:s.playerId,correct:bids.length>0&&correct,delta,sipDelta,...(!bids.length?{void:true}:{})};
 }));
 return {results,worst,overCount:over.length};
}

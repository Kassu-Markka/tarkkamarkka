import type {Room} from "./game.ts";

export const MAX_REACTIONS = 20;
export const DEFAULT_PUNISHMENT = "OTA SHOTTI";
export const REACTION_TIMEOUT = 45_000;
export type PlannedReaction = {round:number; punishment:string};
export type Reaction = {
 id:string;
 punishment:string;
 participantIds:string[];
 pressedIds:string[];
 deadline:number;
 loserIds?:string[];
};
export type ReactionView = {id:string; total:number; pressed:number; mePressed:boolean; loserIds?:string[]; punishment?:string};

export function normalizePunishments(value:unknown):string[] {
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>MAX_REACTIONS)throw new Error("Lisää enintään "+MAX_REACTIONS+" reaktioyllätystä.");
 return value.map(p=>{
  if(typeof p!=="string"||!p.trim()||p.trim().length>120)throw new Error("Anna jokaiselle yllätykselle rangaistus (1–120 merkkiä).");
  return p.trim();
 });
}

// Schedule and penalties are private server state, not included in the live player view.
export function planReactions(punishments:string[],rounds:number,random=Math.random):PlannedReaction[] {
 return punishments.map(punishment=>({round:Math.floor(random()*rounds),punishment}))
  .map(item=>({...item,order:random()}))
  .sort((a,b)=>a.round-b.round||a.order-b.order)
  .map(({round,punishment})=>({round,punishment}));
}
function pending(r:Room){return r.reactionPlan?.[0]?.round===r.round;}
function playable(r:Room){return ["open","betting","locked","results"].includes(r.phase);}

export function armReaction(r:Room,now=Date.now(),random=Math.random) {
 if(!r.reaction&&pending(r)&&playable(r)&&r.reactionAt===undefined){
  r.reactionAt=now+5_000+Math.floor(random()*16_000);
 }
}

export function startReaction(r:Room,now=Date.now()):boolean {
 if(r.reaction||!pending(r)||!playable(r)||r.players.length<2)return false;
 const next=r.reactionPlan!.shift()!;
 r.reactionAt=undefined;
 r.reaction={id:crypto.randomUUID(),punishment:next.punishment,participantIds:r.players.map(p=>p.id),pressedIds:[],deadline:now+REACTION_TIMEOUT};
 return true;
}

export function tickReaction(r:Room,now=Date.now()):boolean {
 if(r.reaction){
  const event=r.reaction;
  if(event.loserIds===undefined&&now>=event.deadline){
   // Non-responders rank last together. This keeps the room from getting stuck.
   event.loserIds=event.participantIds.filter(id=>!event.pressedIds.includes(id));
   return true;
  }
  return false;
 }
 return r.reactionAt!==undefined&&now>=r.reactionAt&&startReaction(r,now);
}

export function pressReaction(r:Room,token:unknown,id:unknown) {
 const event=r.reaction;
 const p=r.players.find(p=>p.token===token);
 if(!p)throw new Error("Liity ensin peliin.");
 if(!event||id!==event.id||!event.participantIds.includes(p.id))throw new Error("Tämä yllätys on jo päättynyt.");
 if(event.loserIds!==undefined||event.pressedIds.includes(p.id))return;
 event.pressedIds.push(p.id);
 if(event.pressedIds.length===event.participantIds.length)event.loserIds=[p.id];
}

export function dismissReaction(r:Room,now=Date.now()) {
 if(!r.reaction||r.reaction.loserIds===undefined)throw new Error("Odota, että reaktioyllätys päättyy.");
 r.reaction=undefined;
 armReaction(r,now);
}
export function reactionView(r:Room,me?:string):ReactionView|undefined {
 const event=r.reaction;if(!event)return;
 return {id:event.id,total:event.participantIds.length,pressed:event.pressedIds.length,mePressed:!!me&&event.pressedIds.includes(me),
 ...(event.loserIds!==undefined?{loserIds:event.loserIds,punishment:event.punishment}:{})};
}

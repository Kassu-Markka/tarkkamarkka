import {DurableObject} from "cloudflare:workers";
import {type Room,type Question,action,number,publicView} from "../lib/game";
import {normalizePunishments,planReactions,tickReaction} from "../lib/reaction";
import {normalizeBetOptions} from "../lib/betting";

interface Env { ASSETS:Fetcher; ROOMS:DurableObjectNamespace<GameRoom> }
type Stored={room:Room;revision:number};
type SocketData={token?:string};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
const cleanCode=(value:unknown)=>String(value||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8);
const validCode=(code:string)=>/^[A-Z0-9]{8}$/.test(code);
const tokenFrom=(r:Request)=>r.headers.get("authorization")?.replace(/^Bearer /,"")||"";
const validImage=(key:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$/.test(key);
const codeGen=()=>{const chars="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";return Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>chars[v%chars.length]).join("")};
function view(s:Stored,token:string){return {...publicView(s.room,token),revision:s.revision}}
function authorized(room:Room,token:string){return token===""||token===room.host||room.players.some(p=>p.token===token)}
function err(e:unknown){return e instanceof Error?e.message:"Toiminto epäonnistui."}

// Each room has a single authoritative state and a SQLite-backed persistent store.
// Queue all mutation and subscription operations to avoid interleaving across awaits.
export class GameRoom extends DurableObject<Env>{
 private tail:Promise<unknown>=Promise.resolve();
 private serial<T>(fn:()=>Promise<T>):Promise<T>{
  const next=this.tail.then(fn,fn);this.tail=next.catch(()=>{});return next;
 }
 private get(){return this.ctx.storage.get<Stored>("room")}
 private async schedule(room:Room){
  const at=room.reaction&&room.reaction.loserIds===undefined?room.reaction.deadline:!room.reaction?room.reactionAt:undefined;
  const previous=await this.ctx.storage.getAlarm();
  if(at!==undefined&&previous!==at)await this.ctx.storage.setAlarm(at);
  if(at===undefined&&previous!==null)await this.ctx.storage.deleteAlarm();
 }
 private send(ws:WebSocket,data:unknown){try{ws.send(JSON.stringify(data))}catch{/* Disconnected; browser reconnects. */}}
 private broadcast(s:Stored){
  for(const ws of this.ctx.getWebSockets()){
   const token=(ws.deserializeAttachment() as SocketData|null)?.token;
   if(token===undefined)continue;
   if(!authorized(s.room,token)){this.send(ws,{type:"error",error:"Pelaaja ei ole enää pelissä."});ws.close(1008,"session ended");continue}
   this.send(ws,{type:"state",state:view(s,token)});
  }
 }
 private async save(s:Stored){
  await this.ctx.storage.put("room",s);
  await this.schedule(s.room);
  this.broadcast(s);
 }
 private async tick(s:Stored){if(tickReaction(s.room)){s.revision++;await this.save(s)}else await this.schedule(s.room)}
 async alarm(){await this.serial(async()=>{const s=await this.get();if(s)await this.tick(s)})}
 async fetch(request:Request):Promise<Response>{
  const url=new URL(request.url);
  if(url.pathname==="/api/image"){
   const key=url.searchParams.get("key")||"";
   if(!validImage(key))return new Response("Not found",{status:404});
   const data=await this.ctx.storage.get<ArrayBuffer>("image:"+key);
   if(!data)return new Response("Not found",{status:404});
   return new Response(data,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff","Content-Length":String(data.byteLength)}});
  }
  if(url.pathname==="/api/ws"){
   if(request.headers.get("upgrade")?.toLowerCase()!=="websocket")return json({error:"WebSocket required"},426);
   return this.serial(async()=>{
    const s=await this.get();if(!s)return json({error:"Pelikoodia ei löydy."},404);
    if(this.ctx.getWebSockets().length>=80)return json({error:"Liikaa yhteyksiä."},429);
    const pair=new WebSocketPair(),client=pair[0],server=pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null,{status:101,webSocket:client});
   });
  }
  if(request.method==="GET")return this.serial(async()=>{
   const s=await this.get();if(!s)return json({error:"Pelikoodia ei löydy."},404);
   await this.tick(s);const token=tokenFrom(request);
   if(!authorized(s.room,token))return json({error:"Pelaaja ei ole enää pelissä."},403);
   return json(view(s,token));
  });
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  let form:FormData|null=null,a:any;
  try{
   if(Number(request.headers.get("content-length")||0)>26_000_000)throw new Error("Visailun kuvat ovat yhteensä liian suuria.");
   a=request.headers.get("content-type")?.includes("multipart/form-data")
    ?(form=await request.formData(),JSON.parse(String(form.get("game")||"{}")))
    :await request.json();
  }catch(e){return json({error:err(e)},400)}
  return this.serial(async()=>{
   try{
    let s=await this.get();
    if(a?.action==="create"){
     if(s)return json({error:"Pelikoodi on jo käytössä."},409);
     const code=cleanCode(url.searchParams.get("code"));if(!validCode(code))throw new Error("Virheellinen pelikoodi.");
     const name=String(a.name||"").trim().slice(0,80)||"TarkkaMarkka";
     if(!Array.isArray(a.questions)||!a.questions.length||a.questions.length>100)throw new Error("Lisää 1–100 kysymystä.");
     const questions:Question[]=a.questions.map((q:any,i:number)=>({title:String(q.title||"").trim().slice(0,180)||"Kysymys "+(i+1),answer:number(q.answer),unit:String(q.unit||"").trim().slice(0,25),betting:q.betting===true,...(q.betting===true?{betOptions:normalizeBetOptions(q.betOptions)}:{})}));
     const punishments=normalizePunishments(a.punishments),mode=a.mode==="teams"?"teams":"individual";
     const limit=Number(a.limit),win=Number(a.win),exact=Number(a.exact);
     if(!Number.isInteger(limit)||limit<2||limit>24)throw new Error("Pelaajamäärä 2–24.");
     if(!Number.isInteger(win)||!Number.isInteger(exact)||win<1||win>100||exact<win||exact>100)throw new Error("Tarkista pisteet.");
     const images:Record<string,ArrayBuffer>={};let total=0;
     if(form)for(let i=0;i<questions.length;i++){
      const file=form.get("image-"+i);if(file===null)continue;
      if(typeof file==="string"||file.type!=="image/jpeg"||file.size<4||file.size>400_000)throw new Error("Virheellinen kuva kysymyksessä "+(i+1)+".");
      total+=file.size;if(total>24_000_000)throw new Error("Kuvat ovat yhteensä liian suuria.");
      const bytes=await file.arrayBuffer(),header=new Uint8Array(bytes);
      if(header[0]!==255||header[1]!==216||header[2]!==255)throw new Error("Kuvan tiedostomuoto ei kelpaa.");
      const key=crypto.randomUUID()+".jpg";
      images["image:"+key]=bytes;questions[i].image="/api/image?code="+code+"&key="+key;
     }
     const room:Room={name,code,host:crypto.randomUUID(),mode,limit,win,exact,round:0,phase:"lobby",questions,players:[],bids:[],bets:[],revealed:0,history:[],reactionPlan:planReactions(punishments,questions.length),reactionTotal:punishments.length};
     s={room,revision:0};
     // Atomic image + initial room persistence.
     await this.ctx.storage.transaction(async tx=>{for(const [key,value] of Object.entries(images))await tx.put(key,value);await tx.put("room",s!)});
     return json({token:room.host,state:view(s,room.host)});
    }
    if(!s)return json({error:"Pelikoodia ei löydy."},404);
    await this.tick(s);
    // Mutate a copy so a rejected action cannot change stored state.
    const room=structuredClone(s.room),newToken=action(room,a);
    s={room,revision:s.revision+1};
    await this.save(s);
    return json({token:newToken,state:view(s,newToken||a.token||"")});
   }catch(e){return json({error:err(e)},400)}
  });
 }
 async webSocketMessage(ws:WebSocket,message:string|ArrayBuffer){
  if(typeof message!=="string"||message.length>1024){ws.close(1008,"invalid message");return;}
  return this.serial(async()=>{
   try{
    const msg=JSON.parse(message);
    if(msg.type!=="subscribe"||typeof msg.token!=="string"||msg.token.length>100){ws.close(1008,"invalid subscription");return}
    const s=await this.get();
    if(!s||!authorized(s.room,msg.token)){this.send(ws,{type:"error",error:"Peliä tai pelaajaa ei löydy."});ws.close(1008,"invalid session");return}
    ws.serializeAttachment({token:msg.token});await this.tick(s);
    this.send(ws,{type:"state",state:view(s,msg.token)});
   }catch{ws.close(1008,"invalid message")}
  });
 }
 webSocketClose(ws:WebSocket){try{ws.close()}catch{}}
 webSocketError(ws:WebSocket){try{ws.close()}catch{}}
}

export default {
 async fetch(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith("/api/"))return env.ASSETS.fetch(request);
  if(!["/api/game","/api/ws","/api/image"].includes(url.pathname))return json({error:"Not found"},404);
  const origin=request.headers.get("origin");
  if(origin&&origin!==url.origin)return json({error:"Virheellinen alkuperä."},403);
  const code=cleanCode(url.searchParams.get("code"));
  if(request.method==="POST"&&url.pathname==="/api/game"&&url.searchParams.get("create")==="1"){
   if(Number(request.headers.get("content-length")||0)>26_000_000)return json({error:"Visailun kuvat ovat yhteensä liian suuria."},413);
   const roomCode=codeGen();url.searchParams.set("code",roomCode);
   return env.ROOMS.getByName(roomCode).fetch(new Request(url,request));
  }
  if(!validCode(code))return json({error:"Pelikoodia ei löydy."},404);
  return env.ROOMS.getByName(code).fetch(request);
 }
} satisfies ExportedHandler<Env>;

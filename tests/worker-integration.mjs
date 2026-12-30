import assert from "node:assert/strict";
import {Miniflare,convertV4MiniflareOptions} from "miniflare";
import {randomBytes} from "node:crypto";
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:".wrangler/bundle/index.js",compatibilityDate:"2026-05-15",durableObjects:{ROOMS:{className:"GameRoom",useSQLite:true}},cf:false}));
const base="http://local";
const fetch=(path,init)=>mf.dispatchFetch(base+path,init);
async function result(res){const data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data}
async function create(withImage=true){
 const a={action:"create",name:"Worker test",mode:"individual",limit:10,win:1,exact:2,questions:[{title:"Hinta",answer:100,unit:"€"}],punishments:[]};
 if(withImage){
  const form=new FormData();form.set("game",JSON.stringify(a));const jpg=new Uint8Array(390000);jpg.set([255,216,255,224]);jpg.set(randomBytes(128),10);form.set("image-0",new Blob([jpg],{type:"image/jpeg"}),"test.jpg");
  const req=new Request("http://local/api/game?create=1",{method:"POST",body:form});return result(await fetch("/api/game?create=1",{method:"POST",headers:Object.fromEntries(req.headers),body:await req.arrayBuffer()}));
 }
 return result(await fetch("/api/game?create=1",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(a)}));
}
async function command(code,a){return result(await fetch("/api/game?code="+code,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,...a})}))}
const sockets=[];
async function subscribe(code,token){
 const res=await fetch("/api/ws?code="+code,{headers:{Upgrade:"websocket"}});
 assert.equal(res.status,101);const ws=res.webSocket;assert(ws);ws.accept();sockets.push(ws);
 let latest;
 const pending=[];
 ws.addEventListener("message",e=>{const message=JSON.parse(e.data);if(message.type==="state"){latest=message.state;for(const cb of pending.splice(0))cb()}});
 function until(predicate,timeout=5000){return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error("No matching WebSocket update")),timeout);
  const check=()=>{if(latest&&predicate(latest)){clearTimeout(timer);resolve(latest)}else pending.push(check)};
  check();
 })}
 ws.send(JSON.stringify({type:"subscribe",token}));await until(()=>true);return{until,latest:()=>latest};
}
try{
 const created=await create(),code=created.state.code,host=created.token;
 const screen=await subscribe(code,""),hostWs=await subscribe(code,host);
 assert.equal(screen.latest().question.answer,undefined);
 assert.equal(hostWs.latest().question.answer,100);
 assert.equal(screen.latest().question.image,undefined);
 const image=await fetch(hostWs.latest().question.image);assert.equal(image.status,200);assert.equal((await image.arrayBuffer()).byteLength,390000);
 const players=await Promise.all(Array.from({length:10},(_,i)=>command(code,{action:"join",name:"Pelaaja "+i})));
 await screen.until(s=>s.players.length===10);
 const playerWs=await subscribe(code,players[0].token);
 await command(code,{action:"start",token:host});
 await playerWs.until(s=>s.phase==="open");assert(playerWs.latest().question.image);
 await Promise.all(players.map((p,i)=>command(code,{action:"bid",token:p.token,round:0,value:91+i})));
 await screen.until(s=>s.submitted===10);assert.equal(screen.latest().bids.length,0);assert.equal(screen.latest().question.answer,undefined);
 await playerWs.until(s=>s.myBid===91);
 await command(code,{action:"lock",token:host});
 for(let i=0;i<11;i++)await command(code,{action:"reveal",token:host});
 const final=await screen.until(s=>s.phase==="results");
 assert.equal(final.question.answer,100);assert.equal(final.players.find(p=>p.name==="Pelaaja 9").score,2);
 const second=await create(false);assert.notEqual(second.state.code,code);assert.equal(second.state.players.length,0);
 const forbidden=await fetch("/api/game?code="+code,{headers:{Authorization:"Bearer invalid"}});
 assert.equal(forbidden.status,403);
 console.log("PASS: 10 concurrent joins/bids, WS privacy, live updates, reveal/scoring, room isolation, JPEG and invalid session.");
 // Reaction alarms must fire without polling or any client command.
 const reaction=await result(await fetch("/api/game?create=1",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"create",limit:2,win:1,exact:2,questions:[{title:"Test",answer:50}],punishments:["test"]})}));
 const c=reaction.state.code;const ps=await Promise.all([command(c,{action:"join",name:"A"}),command(c,{action:"join",name:"B"})]);
 const w=await subscribe(c,ps[0].token);await command(c,{action:"start",token:reaction.token});
 const active=await w.until(s=>s.reaction?.id,25000);
 await command(c,{action:"reactionPress",token:ps[0].token,id:active.reaction.id});
 await command(c,{action:"reactionPress",token:ps[1].token,id:active.reaction.id});
 const done=await w.until(s=>s.reaction?.loserIds);
 assert.equal(done.reaction.loserIds.length,1);assert.equal(done.reaction.punishment,"test");
 console.log("PASS: server-side reaction alarm without polling; latest responder identified.");
}finally{for(const socket of sockets)socket.close();await mf.dispose()}

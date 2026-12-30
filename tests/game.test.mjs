import {test} from 'node:test';
import assert from 'node:assert/strict';
import {action,publicView,ordered,winners} from '../lib/game.ts';
const room=()=>({code:"ABCDEFGH",host:"host",name:"Test",mode:"individual",limit:8,win:1,exact:2,round:0,phase:"lobby",questions:[{title:"Hinta",answer:499,unit:"€"},{title:"Määrä",answer:10,unit:"kpl"}],players:[],bids:[],revealed:0,history:[]});
function play(r,values){const tokens=values.map((_,i)=>action(r,{action:"join",name:"P"+i}));action(r,{action:"start",token:r.host});values.forEach((value,i)=>action(r,{action:"bid",token:tokens[i],round:0,value}));return tokens;}
function revealAll(r){action(r,{action:"lock",token:r.host});for(let i=0;i<=r.bids.length;i++)action(r,{action:"reveal",token:r.host});}
test("salaiset vastaukset, väärä token ja paljastusjärjestys",()=>{const r=room(),t=play(r,[630,280,450,120,380]);assert.equal(publicView(r,"").question.answer,undefined);assert.equal(publicView(r,t[0]).myBid,630);assert.equal(publicView(r,"").bids.length,0);assert.throws(()=>action(r,{action:"lock",token:t[0]}));assert.deepEqual(ordered(r).map(x=>x.value),[120,280,380,450,630]);action(r,{action:"lock",token:r.host});assert.throws(()=>action(r,{action:"bid",token:t[0],round:0,value:1}));for(let i=0;i<5;i++){action(r,{action:"reveal",token:r.host});assert.equal(publicView(r,"").bids.length,i+1);assert.equal(publicView(r,"").question.answer,undefined)}action(r,{action:"reveal",token:r.host});assert.equal(publicView(r,"").question.answer,499);assert.equal(r.players[2].score,1);assert.equal(r.players[0].score,0);assert.throws(()=>action(r,{action:"reveal",token:r.host}));action(r,{action:"next",token:r.host});assert.equal(r.round,1);assert.equal(r.bids.length,0);assert.equal(r.players[2].score,1)});
test("tasan oikeat, tasapelit ja kaikki yli",()=>{const a=room();play(a,[499,499,500]);revealAll(a);assert.deepEqual(a.players.map(p=>p.score),[2,2,0]);const b=room();play(b,[500,600]);revealAll(b);assert.deepEqual(winners(b),[]);assert.deepEqual(b.players.map(p=>p.score),[0,0])});
test("arvauksen muuttaminen ei lisää vastausten määrää",()=>{const r=room(),t=play(r,[100,200]);action(r,{action:"bid",token:t[0],round:0,value:300});assert.equal(r.bids.length,2);assert.equal(publicView(r,t[0]).myBid,300);assert.equal(publicView(r,t[1]).myBid,200);assert.equal(publicView(r,t[1]).questions,undefined);assert.throws(()=>action(r,{action:"bid",token:t[0],round:1,value:20}))});
test("vain aktiivisen kierroksen kuva näkyy pelaajille, aiemmat pelit toimivat",()=>{
 const r=room();
 r.questions[0].image="/api/image?key=first.jpg";r.questions[1].image="/api/image?key=second.jpg";
 assert.equal(publicView(r,"").question.image,undefined);
 assert.equal(publicView(r,r.host).question.image,"/api/image?key=first.jpg");
 const player=action(r,{action:"join",name:"Test"});
 action(r,{action:"start",token:r.host});
 const view=publicView(r,player);
 assert.equal(view.question.image,"/api/image?key=first.jpg");
 assert.equal(view.question.answer,undefined);
 assert.equal(view.questions,undefined);
 assert.ok(!JSON.stringify(view).includes("second.jpg"));
 assert.equal(publicView(room(),"").question.image,undefined);
});

const options=[{kind:"self",points:true,sips:true},{kind:"worst",points:true,sips:true},{kind:"overs",points:true,sips:true}];
const betRoom=()=>{const r=room();Object.assign(r.questions[0],{betting:true,betOptions:options});return r};
test("yllätys vasta kaikkien arvausten jälkeen, vedot salassa paljastukseen",()=>{
 const r=betRoom(),t=["P0","P1","P2"].map(name=>action(r,{action:"join",name}));
 action(r,{action:"start",token:r.host});assert.equal(r.phase,"open");
 assert.equal(publicView(r,"").question.betting,false);
 assert.equal(publicView(r,t[0]).question.betOptions,undefined);
 assert.equal(publicView(r,r.host).question.betting,true);
 assert.throws(()=>action(r,{action:"bet",token:t[0],round:0,bets:[]}));
 action(r,{action:"bid",token:t[0],round:0,value:450});
 assert.throws(()=>action(r,{action:"lock",token:r.host}));
 action(r,{action:"bid",token:t[1],round:0,value:100});action(r,{action:"bid",token:t[2],round:0,value:510});
 assert.equal(publicView(r,t[0]).question.betting,false);
 action(r,{action:"lock",token:r.host});assert.equal(r.phase,"betting");
 assert.equal(publicView(r,t[0]).question.betting,true);assert.deepEqual(publicView(r,t[0]).question.betOptions,options);
 assert.throws(()=>action(r,{action:"bid",token:t[0],round:0,value:499}));
 assert.throws(()=>action(r,{action:"reveal",token:r.host}));
 r.players.forEach(p=>p.score=10);
 action(r,{action:"bet",token:t[0],round:0,bets:[{kind:"self",points:3,sips:5},{kind:"worst",target:r.players[2].id,points:2,sips:10},{kind:"overs",target:1,points:1,sips:5}]});
 action(r,{action:"bet",token:t[1],round:0,bets:[{kind:"self",points:3,sips:4}]});
 action(r,{action:"bet",token:t[2],round:0,bets:[]});
 assert.equal(publicView(r,t[1]).betSubmitted,3);assert.equal(publicView(r,t[1]).myBets.length,1);assert.equal(publicView(r,"").myBets,undefined);assert.equal(publicView(r,"").betSummary,undefined);
 action(r,{action:"closeBets",token:r.host});
 assert.throws(()=>action(r,{action:"bet",token:t[0],round:0,bets:[]}));
 for(let i=0;i<=r.bids.length;i++)action(r,{action:"reveal",token:r.host});
 assert.deepEqual(r.players.map(p=>p.score),[17,7,10]);assert.equal(r.betSummary.overCount,1);assert.deepEqual(r.betSummary.worst,[r.players[2].id]);
 assert.deepEqual(r.betSummary.results.map(b=>b.sipDelta),[5,10,5,-4]);assert.throws(()=>action(r,{action:"reveal",token:r.host}));
 action(r,{action:"next",token:r.host});assert.equal(r.betSummary,undefined);assert.deepEqual(r.bets,[]);assert.equal(publicView(r,t[0]).question.betting,false);
});
test("panoskatot ja kierroskohtaiset sallitut panokset",()=>{
 const r=betRoom(),t=play(r,[500,499,100]);r.players.forEach(p=>p.score=5);r.questions[0].betOptions=[{kind:"self",points:true,sips:false},{kind:"overs",points:false,sips:true}];action(r,{action:"lock",token:r.host});
 const submit=bets=>action(r,{action:"bet",token:t[0],round:0,bets});
 assert.throws(()=>submit([{kind:"self",points:6,sips:0}]));
 assert.throws(()=>submit([{kind:"self",points:1,sips:1}]));
 assert.throws(()=>submit([{kind:"overs",target:1,points:1,sips:1}]));
 assert.throws(()=>submit([{kind:"overs",target:1,points:0,sips:21}]));
 assert.throws(()=>submit([{kind:"worst",target:r.players[0].id,points:1,sips:0}]));
 assert.throws(()=>submit([{kind:"overs",target:4,points:0,sips:1}]));
 submit([{kind:"self",points:5,sips:0},{kind:"overs",target:1,points:0,sips:20}]);
 action(r,{action:"closeBets",token:r.host});assert.equal(r.phase,"locked");
 for(let i=0;i<=r.bids.length;i++)action(r,{action:"reveal",token:r.host});
 assert.deepEqual(r.players.map(p=>p.score),[0,7,5]);assert.deepEqual(r.betSummary.worst,[r.players[0].id]);
});
test("huonoin arvaus: suurin ylitys, tasapelit, muuten pienin hyväksytty",()=>{
 for(const [values,indices] of [[[510,600,600],[1,2]],[[399,399,499],[0,1]],[[499,600,1],[1]]]){
   const r=betRoom(),t=play(r,values);action(r,{action:"lock",token:r.host});action(r,{action:"bet",token:t[0],round:0,bets:[{kind:"worst",target:r.players[indices[0]].id,points:0,sips:1}]});action(r,{action:"closeBets",token:r.host});
   for(let i=0;i<=r.bids.length;i++)action(r,{action:"reveal",token:r.host});assert.deepEqual(r.betSummary.worst,indices.map(i=>r.players[i].id));assert.equal(r.betSummary.results[0].correct,true);
 }
});

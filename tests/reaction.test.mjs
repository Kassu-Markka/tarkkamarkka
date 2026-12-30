import {test} from 'node:test';
import assert from 'node:assert/strict';
import {action,publicView} from '../lib/game.ts';
import {normalizePunishments,planReactions,tickReaction,REACTION_TIMEOUT,MAX_REACTIONS} from '../lib/reaction.ts';

function room(plan=[]){
 return {code:'ABCDEFGH',host:'host',name:'Test',mode:'individual',limit:8,win:1,exact:2,round:0,phase:'lobby',
 questions:[{title:'Hinta',answer:100,unit:'€'},{title:'Määrä',answer:10,unit:''}],
 players:[],bids:[],revealed:0,history:[],reactionPlan:plan,reactionTotal:plan.length};
}
function begin(r,n=3){
 const tokens=Array.from({length:n},(_,i)=>action(r,{action:'join',name:'P'+i},0));
 action(r,{action:'start',token:r.host},1000);
 return tokens;
}
const plan=(...penalties)=>penalties.map(punishment=>({round:0,punishment}));
const press=(r,token,id=r.reaction.id,now=r.reaction.deadline-1)=>action(r,{action:'reactionPress',token,id},now);
const dismiss=(r,token=r.host)=>action(r,{action:'reactionDismiss',token},r.reaction.deadline);
test('validointi ja suunnittelu säilyttävät jokaisen oman rangaistuksen',()=>{
 assert.deepEqual(normalizePunishments(undefined),[]);
 assert.deepEqual(normalizePunishments([' OTA SHOTTI ','Tee tehtävä']),['OTA SHOTTI','Tee tehtävä']);
 assert.throws(()=>normalizePunishments([' ']));
 assert.throws(()=>normalizePunishments(['a'.repeat(121)]));
 assert.throws(()=>normalizePunishments(Array(MAX_REACTIONS+1).fill('X')));
 const randoms=[.99,.1,.4,.2,.9,.3];const p=planReactions(['A','B','C'],2,()=>randoms.shift());
 assert.deepEqual(p.map(x=>x.round),[0,0,1]);
 assert.deepEqual(p.map(x=>x.punishment).sort(),['A','B','C']);
});
test('hälytys alkaa pelin aikana, tuleva ajankohta ja rangaistus eivät näy pelaajille',()=>{
 const r=room(plan('OMA RANGAISTUS')),t=begin(r);
 assert.ok(r.reactionAt>=6000&&r.reactionAt<=22000);
 assert.equal(tickReaction(r,r.reactionAt-1),false);
 const before=publicView(r,t[0]);assert.equal(before.reaction,undefined);assert.equal(before.reactionAt,undefined);assert.equal(before.reactionPlan,undefined);
 assert.ok(!JSON.stringify(before).includes('OMA RANGAISTUS'));
 assert.equal(tickReaction(r,r.reactionAt),true);
 assert.equal(r.phase,'open');assert.equal(publicView(r,'').reaction.pressed,0);
 assert.ok(!JSON.stringify(publicView(r,t[0])).includes('OMA RANGAISTUS'));
 assert.throws(()=>press(r,'bad'));assert.throws(()=>press(r,t[0],'wrong'));
 press(r,t[1]);press(r,t[1]);assert.equal(publicView(r,t[1]).reaction.pressed,1);assert.equal(publicView(r,t[1]).reaction.mePressed,true);
 assert.equal(publicView(r,t[0]).reaction.mePressed,false);
 action(r,{action:'lock',token:r.host},r.reaction.deadline-1);assert.equal(r.phase,'open');
 press(r,t[0]);press(r,t[2]);assert.deepEqual(r.reaction.loserIds,[r.players[2].id]);
 assert.equal(publicView(r,'').reaction.punishment,'OMA RANGAISTUS');
 assert.equal(publicView(r,'').reaction.loserIds[0],r.players[2].id);
 assert.deepEqual(r.players.map(p=>p.score),[0,0,0]);
 assert.throws(()=>dismiss(r,t[2]));dismiss(r);
 assert.equal(r.reaction,undefined);assert.equal(r.phase,'open');assert.equal(publicView(r,r.host).reactionRemaining,0);
 action(r,{action:'bid',token:t[0],round:0,value:50},50000);assert.equal(r.bids.length,1);
});
test('poissa olevat pelaajat häviävät yhdessä ja juontaja voi jatkaa',()=>{
 const r=room(plan('OVA')),t=begin(r);const at=r.reactionAt;tickReaction(r,at);
 const deadline=r.reaction.deadline;
 assert.equal(deadline-at,REACTION_TIMEOUT);
 press(r,t[0]);assert.throws(()=>action(r,{action:'reactionDismiss',token:r.host},deadline-1));
 assert.equal(tickReaction(r,deadline),true);
 assert.deepEqual(r.reaction.loserIds,[r.players[1].id,r.players[2].id]);
 press(r,t[1],r.reaction.id,deadline);assert.equal(r.reaction.pressedIds.length,1);
 dismiss(r);assert.equal(r.reaction,undefined);
});
test('nopeasti etenevä kierros ei voi ohittaa sovittuja yllätyksiä',()=>{
 const r=room(plan('A','B')),t=begin(r,2),at=1001;
 action(r,{action:'lock',token:r.host},at);
 action(r,{action:'reveal',token:r.host},at);
 assert.equal(r.phase,'results');
 for(const punishment of ['A','B']){
  action(r,{action:'next',token:r.host},at);
  assert.equal(r.reaction.punishment,punishment);assert.equal(r.round,0);
  press(r,t[0]);press(r,t[1]);dismiss(r);
 }
 action(r,{action:'next',token:r.host},100000);
 assert.equal(r.round,1);assert.equal(r.phase,'ready');assert.equal(r.reactionPlan.length,0);
});
test('reaktioyllätykset edellyttävät kahta pelaajaa, vanha huone toimii entiseen tapaan',()=>{
 const r=room(plan('A'));action(r,{action:'join',name:'P0'},0);
 assert.throws(()=>action(r,{action:'start',token:r.host},0));
 const old=room();delete old.reactionPlan;delete old.reactionTotal;
 begin(old,1);assert.equal(old.phase,'open');assert.equal(publicView(old,'').reactionEnabled,false);
 assert.equal(tickReaction(old,REACTION_TIMEOUT*10),false);
});

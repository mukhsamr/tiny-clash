import {test} from 'node:test';import assert from 'node:assert/strict';import {createRoom,applyMessage,startMessages,expireRound} from '../worker/room.js';
const room=()=>{let r=createRoom();r.started=true;r.players=[0,1];return r};
const move=(r,i,hero,skill=null,round=r.states[i].round)=>applyMessage(r,i,{type:'move',matchId:r.matchId,round,hero,skill});
test('secret moves and mirrored damage',()=>{let r=room();assert.deepEqual(move(r,0,'rock'),[{to:1,data:{type:'ready',round:1,ready:true}}]);let out=move(r,1,'scissors');assert.equal(out[0].data.result.winner,'player');assert.equal(out[1].data.result.winner,'enemy');assert.equal(r.states[0].enemy.hp,80);assert.equal(r.states[1].player.hp,80);assert.equal(r.states[0].round,2)});
test('three wins charge the next winning attack, and both clients see the same streak',()=>{
 const r=room();
 const round=(first,second)=>{move(r,0,first);return move(r,1,second)[0].data.result;};
 assert.equal(round('rock','scissors').damage,20);
 round('paper','paper');
 assert.equal(r.states[0].player.streak,0);
 for(let count=1;count<=3;count++){
  const result=round('rock','scissors');
  assert.equal(result.damage,20);
  assert.equal(result.combo,false);
  assert.equal(r.states[0].player.streak,count);
  assert.equal(r.states[1].enemy.streak,count);
 }
 round('rock','paper');
 round('paper','paper');
 assert.equal(r.states[0].player.streak,3);
 r.states[0].enemy.hp=r.states[1].player.hp=100;
 const charged=round('rock','scissors');
 assert.equal(charged.damage,30);
 assert.equal(charged.combo,true);
 assert.equal(r.states[0].player.streak,0);
 assert.equal(r.states[1].enemy.streak,0);
});
test('reject invalid moves, duplicates, and insufficient energy',()=>{let r=room();assert.equal(move(r,0,'paper','heal')[0].data.type,'error');assert.equal(move(r,0,'bad')[0].data.type,'error');move(r,0,'rock');assert.equal(move(r,0,'paper')[0].data.type,'error');assert.equal(r.moves[0].hero,'rock')});
test('online rooms reject Foresight even with energy and a committed rival',()=>{
 const r=room();
 r.states[1].player.energy=r.states[0].enemy.energy=3;
 move(r,0,'rock');
 assert.equal(applyMessage(r,1,{type:'reveal',matchId:r.matchId,round:1})[0].data.type,'error');
 assert.equal(move(r,1,'paper','foresight')[0].data.type,'error');
 assert.equal(r.moves[1],null);
 assert.equal(move(r,1,'paper')[0].data.result.winner,'enemy');
});
test('Iron Shield costs four energy and absorbs up to 30 HP across three later rounds',()=>{
 const r=room();
 r.states[0].player.energy=r.states[1].enemy.energy=3;
 assert.equal(move(r,0,'rock','shield')[0].data.type,'error');
 r.states[0].player.energy=r.states[1].enemy.energy=4;
 move(r,0,'rock','shield');move(r,1,'paper');
 assert.equal(r.states[0].player.hp,80);
 assert.equal(r.states[0].player.energy,1);
 assert.equal(r.states[1].enemy.shieldHp,30);
 move(r,0,'rock');move(r,1,'paper');
 assert.equal(r.states[0].player.hp,80);
 assert.equal(r.states[0].player.shieldHp,10);
 move(r,0,'rock');move(r,1,'rock');
 move(r,0,'rock');move(r,1,'rock');
 assert.equal(r.states[0].player.shieldHp,0);
 assert.equal(r.states[0].player.shieldRounds,0);
 move(r,0,'rock');move(r,1,'paper');
 assert.equal(r.states[0].player.hp,60);
});
test('Double Slash costs four energy and adds 20 damage to wins in the next three rounds',()=>{
 const r=room();
 r.states[0].player.energy=r.states[1].enemy.energy=3;
 assert.equal(move(r,0,'scissors','slash')[0].data.type,'error');
 r.states[0].player.energy=r.states[1].enemy.energy=4;
 move(r,0,'scissors','slash');move(r,1,'paper');
 assert.equal(r.states[0].enemy.hp,80);
 assert.equal(r.states[1].enemy.slashRounds,3);
 move(r,0,'rock');move(r,1,'rock');
 move(r,0,'rock');move(r,1,'scissors');
 assert.equal(r.states[0].enemy.hp,40);
 move(r,0,'rock');move(r,1,'rock');
 move(r,0,'rock');move(r,1,'scissors');
 assert.equal(r.states[0].enemy.hp,20);
});
test('Paper Trap costs four energy and blocks all rival skills for the next three rounds',()=>{
 const r=room();
 r.states[0].player.energy=r.states[1].enemy.energy=3;
 assert.equal(move(r,0,'paper','trap')[0].data.type,'error');
 r.states[0].player.energy=r.states[1].enemy.energy=4;
 move(r,0,'paper','trap');
 move(r,1,'scissors');
 for(const remaining of [3,2,1]){
  assert.equal(r.states[0].enemy.locked,remaining);
  assert.equal(r.states[1].player.locked,remaining);
  for(const skill of ['mimic','reverse','trap']){
   assert.equal(move(r,1,'paper',skill)[0].data.type,'error');
  }
  move(r,0,'paper');
  move(r,1,'paper');
 }
 assert.equal(r.states[1].player.locked,0);
 assert.equal(move(r,1,'paper','mimic')[0].data.type,'ready');
});
test('Mimic costs no energy and skips three rounds before becoming available again',()=>{
 const r=room();
 assert.equal(move(r,0,'rock','mimic')[0].data.type,'ready');
 assert.equal(move(r,1,'paper')[0].data.result.winner,'draw');
 assert.equal(r.states[0].player.energy,1);
 for(const cooldown of [3,2,1]){
  assert.equal(r.states[0].player.mimicCooldown,cooldown);
  assert.equal(r.states[1].enemy.mimicCooldown,cooldown);
  assert.equal(r.states[1].player.mimicCooldown,0);
  assert.equal(move(r,0,'rock','mimic')[0].data.type,'error');
  move(r,0,'rock');
  move(r,1,'rock');
 }
 assert.equal(r.states[0].player.mimicCooldown,0);
 assert.equal(move(r,0,'rock','mimic')[0].data.type,'ready');
});
test('stale rounds and finished matches rejected',()=>{let r=room();r.states[1].player.hp=r.states[0].enemy.hp=20;move(r,0,'rock');move(r,1,'scissors');assert.equal(r.done,true);assert.equal(move(r,0,'paper')[0].data.type,'error')});

test('rematch requires two different players, resets every stat, rejects stale match IDs',()=>{let r=room();r.identities=[{id:'a',username:'Rocky'},{id:'b',username:'Papy'}];const old=r.matchId;const vote=i=>applyMessage(r,i,{type:'rematch',matchId:old});assert.equal(vote(0)[0].data.type,'error');r.states[1].player.hp=r.states[0].enemy.hp=20;move(r,0,'rock');move(r,1,'scissors');assert.equal(r.done,true);assert.equal(vote(0)[0].data.type,'rematch');assert.equal(vote(0)[0].data.type,'rematch');assert.equal(r.matchId,old);const out=vote(1);assert.equal(out[0].data.type,'start');assert.equal(out[1].data.opponent,'Rocky');assert.notEqual(r.matchId,old);assert.equal(r.states[0].player.hp,100);assert.equal(r.states[0].stats.won,0);assert.equal(r.states[0].round,1);assert.deepEqual(r.votes,[false,false]);assert.equal(vote(1)[0].data.type,'error');assert.equal(applyMessage(r,0,{type:'move',matchId:old,round:1,hero:'rock'})[0].data.type,'error');assert.equal(move(r,0,'rock')[0].data.type,'ready');});

test('a timed duel rejects a late move and awards one point to the player who locked in',()=>{
 const r=room();
 r.identities=[{id:'a',username:'Rocky',avatar:'scissors'},{id:'b',username:'Papy',avatar:'paper'}];
 startMessages(r,100);
 const submit=(i,now)=>applyMessage(r,i,{type:'move',matchId:r.matchId,round:1,hero:'rock'},now);
 assert.equal(submit(0,60_099)[0].data.type,'ready');
 const out=submit(1,60_100);
 assert.equal(out[0].data.type,'timeout');
 assert.equal(out[0].data.duel.players[0].points,1);
 assert.equal(out[0].data.duel.players[0].avatar,'scissors');
 assert.equal(out[1].data.duel.players[0].avatar,'paper');
 assert.equal(out[1].data.duel.players[0].won,false);
 assert.equal(r.winner,0);
 assert.deepEqual(expireRound(r,65_000),[]);
});

test('a double timeout is a draw and rematch starts a fresh clock',()=>{
 const r=room();
 r.identities=[{id:'a'},{id:'b'}];
 startMessages(r,100);
 const out=expireRound(r,60_100);
 assert.equal(out[0].data.duel.draw,true);
 assert.equal(r.winner,null);
 assert.deepEqual(out[0].data.duel.players.map(player=>player.points),[0,0]);
 const vote={type:'rematch',matchId:r.matchId};
 applyMessage(r,0,vote,61_000);
 assert.equal(applyMessage(r,1,vote,62_000)[0].data.remaining,60_000);
 assert.equal(r.deadline,122_000);
});

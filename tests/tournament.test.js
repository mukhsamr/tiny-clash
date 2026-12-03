import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCup,cupMove,cupPlayer,cupView,expireCup,startCup} from '../worker/tournament-engine.js';

const rng=()=>.99;
const move=(cup,id,hero,skill)=>cupMove(cup,id,{match:cup.active.match.join(':'),round:cup.active.state.round,hero,skill},100,rng);
const fill=(size,bots=0)=>{
 const cup=createCup('ABCDEFGH',size,{...cupPlayer(1,'Host'),token:'host secret'},0);
 for(let id=2;id<=size;id++)cup.players.push(cupPlayer(id,'Player '+id,id>size-bots));
 startCup(cup,1,rng);
 return cup;
};

test('tournament keeps choices private and completes an eight-player bracket',()=>{
 const cup=fill(8);
 assert.deepEqual(cup.rounds.map(round=>round.length),[4,2,1]);
 for(let duel=0;duel<7;duel++){
  const [left,right]=cup.active.ids;
  assert.ok(left&&right);
  assert.ok(move(cup,999,'rock').error);
  cup.active.state.enemy.hp=20;
  assert.deepEqual(move(cup,left,'rock'),{});
  const view=cupView(cup,null);
  assert.deepEqual(view.active.locked,[true,false]);
  assert.ok(!('moves' in view.active));
  assert.ok(!('token' in view.players[0]));
  assert.ok(move(cup,left,'paper').error);
  const outcome=move(cup,right,'scissors').round;
  assert.equal(outcome.result.done,true);
 }
 assert.equal(cup.phase,'finished');
 assert.equal(cup.rounds[2][0].winner,1);
 assert.deepEqual(cup.players[0].stats,{wins:3,roundsWon:3,damage:60,skills:0,healing:0});
 assert.equal(cupView(cup,null).players[0].lastHero,'rock');
});

test('bots commit before the human and the alarm resolves bot pairs',()=>{
 const cup=fill(4,3);
 assert.deepEqual(cupView(cup,1).active.locked,[false,true]);
 const committed={...cup.active.moves[1]};
 assert.ok(move(cup,2,'paper').error);
 cup.active.state.player.hp=cup.active.state.enemy.hp=20;
 const winningHero={rock:'paper',scissors:'rock',paper:'scissors'}[committed.hero];
 const outcome=move(cup,1,winningHero).round;
 assert.equal(outcome.result.originalE,committed.hero);
 if(committed.skill==='mimic'){
  assert.equal(outcome.result.winner,'draw');
  const nextBot=cup.active.moves[1];
  const winsAgainst=nextBot.skill==='reverse'
   ?{rock:'scissors',scissors:'paper',paper:'rock'}
   :{rock:'paper',scissors:'rock',paper:'scissors'};
  assert.equal(move(cup,1,winsAgainst[nextBot.hero]).round.result.winner,'player');
 }
 assert.deepEqual(cupView(cup,1).active.locked,[true,true]);
 const botRound=expireCup(cup,cup.deadline,rng);
 assert.ok(botRound.result);
});

test('completed move wins by forfeit while an inactive lobby expires',()=>{
 const cup=fill(4);
 move(cup,1,'rock');
 assert.equal(expireCup(cup,cup.deadline,rng),null);
 assert.equal(cup.rounds[0][0].winner,1);
 assert.equal(cup.rounds[0][0].forfeit,true);
 const lobby=createCup('ABCDEFGH',4,cupPlayer(1,'Host'),0);
 expireCup(lobby,lobby.deadline,rng);
 assert.equal(lobby.phase,'cancelled');
});

test('brackets from two to eight players assign byes and count only played duels',()=>{
 for(let players=2;players<=8;players++){
  const cup=fill(players);
  const first=cup.rounds[0];
  const byes=first.filter(match=>match.bye);
  assert.equal(byes.length,2**Math.ceil(Math.log2(players))-players);
  assert.equal(new Set(first.flatMap(match=>match.ids).filter(Boolean)).size,players);
  assert.ok(first.every(match=>match.ids[0]!==null));
  for(const bye of byes)assert.ok(cup.rounds[1].some(match=>match.ids.includes(bye.winner)));
  let played=0;
  while(cup.active){
   const [left,right]=cup.active.ids;
   assert.ok(left&&right);
   cup.active.state.enemy.hp=20;
   move(cup,left,'rock');
   move(cup,right,'scissors');
   played++;
  }
  assert.equal(played,players-1);
  assert.equal(cup.players.reduce((total,p)=>total+p.stats.wins,0),played);
 }
});

test('the shuffle changes which player receives a bye',()=>{
 const cup=fill(3);
 const firstBye=cup.rounds[0].find(match=>match.bye).winner;
 startCup(cup,2,()=>0);
 assert.notEqual(cup.rounds[0].find(match=>match.bye).winner,firstBye);
});

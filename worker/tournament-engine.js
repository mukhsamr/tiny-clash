import {eligible, enemyMove, heroes, newGame, resolveRound} from '../src/lib/engine.js';

export const LOBBY_TTL=30*60_000;
export const MIN_CUP_PLAYERS=2;
export const MAX_CUP_PLAYERS=8;
const TURN_TTL=120_000;
const BOT_DELAY=1800;

export function createCup(code,size,host,now){
 return {code,size,host:host.id,players:[host],rounds:[],active:null,phase:'lobby',deadline:now+LOBBY_TTL};
}

export function cupView(cup,viewer){
 const active=cup.active;
 return {
  code:cup.code,size:cup.size,phase:cup.phase,host:cup.host,viewer,
  players:cup.players.map(({id,name,bot,stats,lastHero})=>({id,name,bot,stats,lastHero})),
  rounds:cup.rounds,
  active:active&&{ids:active.ids,match:active.match,state:active.state,locked:active.moves.map(Boolean),last:active.last}
 };
}

export function cupPlayer(id,name,bot=false){
 return {id,name,bot,stats:{wins:0,roundsWon:0,damage:0,skills:0,healing:0}};
}

function prepare(cup,now,rng){
 const a=cup.active;
 a.moves=a.ids.map((id,i)=>{
  if(!cup.players.find(p=>p.id===id).bot)return null;
  const state=i===0?a.state:{...a.state,player:a.state.enemy,enemy:a.state.player};
  return enemyMove(state,rng,a.history[i]);
 });
 cup.deadline=now+(a.moves.every(Boolean)?BOT_DELAY:TURN_TTL);
}

function nextMatch(cup,now,rng){
 const stage=cup.rounds.findIndex(round=>round.some(match=>match.winner===null));
 if(stage<0){cup.active=null;cup.phase='finished';cup.deadline=now;return;}
 const index=cup.rounds[stage].findIndex(match=>match.winner===null);
 const match=cup.rounds[stage][index];
 cup.active={ids:match.ids,match:[stage,index],state:newGame(),history:[[],[]],last:null};
 prepare(cup,now,rng);
}

export function startCup(cup,now,rng=Math.random){
 let ids=cup.players.map(p=>p.id);
 for(let i=ids.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));
  [ids[i],ids[j]]=[ids[j],ids[i]];
 }
 const bracketSize=2**Math.ceil(Math.log2(ids.length));
 const firstRoundSize=bracketSize/2;
 const byeCount=bracketSize-ids.length;
 // Spread byes across the bracket; the shuffled order decides who receives them.
 const byeSlots=new Set(Array.from({length:byeCount},(_,i)=>Math.floor(i*firstRoundSize/byeCount)));
 let cursor=0;
 const firstRound=Array.from({length:firstRoundSize},(_,index)=>{
  const left=ids[cursor++];
  if(byeSlots.has(index))return {ids:[left,null],winner:left,bye:true,score:[0,0]};
  return {ids:[left,ids[cursor++]],winner:null,score:[0,0]};
 });
 cup.rounds=[firstRound];
 ids=firstRound.map(match=>match.winner);
 while(ids.length>1){
  cup.rounds.push(Array.from({length:ids.length/2},(_,i)=>({ids:ids.slice(i*2,i*2+2),winner:null,score:[0,0]})));
  ids=Array(ids.length/2).fill(null);
 }
 cup.phase='playing';
 nextMatch(cup,now,rng);
}

function finishMatch(cup,winner,now,rng,forfeit=false){
 const a=cup.active;
 const [stage,index]=a.match;
 const match=cup.rounds[stage][index];
 match.winner=a.ids[winner];
 match.score=match.score??[0,0];
 if(forfeit)match.forfeit=true;
 cup.players.find(p=>p.id===match.winner).stats.wins++;
 if(cup.rounds[stage+1])cup.rounds[stage+1][Math.floor(index/2)].ids[index%2]=match.winner;
 nextMatch(cup,now,rng);
}

export function resolveCupRound(cup,now,rng=Math.random){
 const a=cup.active;
 const result=resolveRound(a.state,...a.moves);
 const [stage,index]=a.match;
 const match=cup.rounds[stage][index];
 const winner=result.winner==='player'?0:result.winner==='enemy'?1:-1;
 for(let i=0;i<2;i++){
  const player=cup.players.find(p=>p.id===a.ids[i]);
  player.lastHero=a.moves[i].hero;
  const stats=player.stats;
  if(a.moves[i].skill)stats.skills++;
  stats.healing+=i===0?result.pHeal:result.eHeal;
  if(winner===i){stats.roundsWon++;stats.damage+=result.damage;match.score[i]++;}
  a.history[i].push({hero:a.moves[1-i].hero,winner:winner<0?'draw':winner===i?'enemy':'player'});
  if(a.history[i].length>8)a.history[i].shift();
 }
 const round={type:'round',ids:a.ids,match:a.match,result};
 if(result.done)finishMatch(cup,winner,now,rng);
 else{
  a.last=round;
  a.state={...result.state,round:result.state.round+1};
  prepare(cup,now,rng);
 }
 return round;
}

export function cupMove(cup,id,message,now,rng=Math.random){
 const a=cup.active;
 const i=a?.ids.indexOf(id)??-1;
 if(i<0||cup.players.find(p=>p.id===id).bot)return {error:'Only the current players can clash.'};
 if(message.match!==a.match.join(':')||message.round!==a.state.round||a.moves[i])return {error:'This move is no longer available.'};
 const skill=message.skill??null;
 const side=i===0?a.state.player:a.state.enemy;
 if(!heroes.includes(message.hero)||(skill!==null&&typeof skill!=='string')||!eligible(side,message.hero,skill))return {error:'Invalid hero or skill.'};
 a.moves[i]={hero:message.hero,skill};
 return a.moves.every(Boolean)?{round:resolveCupRound(cup,now,rng)}:{};
}

export function expireCup(cup,now,rng=Math.random){
 if(cup.phase==='lobby'){cup.phase='cancelled';cup.deadline=now;return null;}
 if(cup.active.moves.every(Boolean))return resolveCupRound(cup,now,rng);
 const winner=cup.active.moves.findIndex(Boolean);
 if(winner>=0)finishMatch(cup,winner,now,rng,true);
 else{cup.phase='cancelled';cup.active=null;cup.deadline=now;}
 return null;
}

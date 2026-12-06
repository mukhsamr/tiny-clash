import { newGame, eligible, heroes, resolveRound, CLASH_MS } from '../src/lib/engine.js';
export function createRoom(){return {players:[],identities:[],matchId:crypto.randomUUID(),votes:[false,false],states:[newGame(),newGame()],moves:[null,null],started:false,done:false};}
export function startMessages(room,now){
 room.opensAt=now;
 room.deadline=now+CLASH_MS;
 return room.states.map((state,to)=>({to,data:{
  type:'start',state,matchId:room.matchId,opponent:room.identities[1-to]?.username??'Guest',remaining:CLASH_MS
 }}));
}

function finish(room,winner){
 room.done=true;
 room.winner=winner;
 room.deadline=null;
 const ranked=room.identities.length===2&&room.identities.every(Boolean);
 const players=room.states.map((state,index)=>({
  name:room.identities[index]?.username??`Guest ${index+1}`,
  avatar:room.identities[index]?.avatar??null,
  score:state.stats.won,
  won:winner===index,
  points:ranked&&winner===index?1:0
 }));
 return players.map((player,index)=>({ranked,draw:winner===null,players:[player,players[1-index]]}));
}

export function expireRound(room,now){
 if(!room.started||room.done||!room.deadline||room.deadline>now)return [];
 const locked=room.moves.findIndex(Boolean);
 const summaries=finish(room,locked<0?null:locked);
 return summaries.map((duel,to)=>({to,data:{type:'timeout',matchId:room.matchId,duel}}));
}

export function applyMessage(room,i,m,now=Date.now()){
 const expired=expireRound(room,now);
 if(expired.length)return expired;
 const other=1-i, state=room.states[i], out=[];
 const emit=(to,data)=>out.push({to,data});
 const fail=message=>emit(i,{type:'error',message});
 if(!m||m.matchId!==room.matchId){fail('That match is no longer active.');return out;}
 if(m.type==='rematch'){
  if(!room.started||!room.done){fail('Finish the duel first.');return out;}
  room.votes[i]=true;
  if(room.votes.every(Boolean)){
   room.matchId=crypto.randomUUID();room.votes=[false,false];room.states=[newGame(),newGame()];room.moves=[null,null];room.done=false;
   return startMessages(room,now);
  }else for(let j=0;j<2;j++)emit(j,{type:'rematch',matchId:room.matchId,you:room.votes[j],rival:room.votes[1-j]});
  return out;
 }
 if(!room.started||room.done){fail('This duel is not active.');return out;}
 if(!m||m.round!==state.round){fail('That round is no longer active.');return out;}
 if(m.type==='status'){emit(i,{type:'ready',round:state.round,ready:!!room.moves[other]});return out;}
 if(room.moves[i]){fail('Your move is already locked.');return out;}
 if(m.type!=='move') {fail('Unknown action.');return out;}
 const skill=m.skill??null;
 if(!heroes.includes(m.hero)||!(skill===null||typeof skill==='string')||!eligible(state.player,m.hero,skill)){fail('Invalid hero or skill.');return out;}
 room.moves[i]={hero:m.hero,skill};
 if(!room.moves[other]){emit(other,{type:'ready',round:state.round,ready:true});return out;}
 const results=[resolveRound(room.states[0],room.moves[0],room.moves[1]),resolveRound(room.states[1],room.moves[1],room.moves[0])];
 room.states=results.map(result=>structuredClone(result.state));
 if(results[0].done){
  const summaries=finish(room,room.states[0].player.hp>0?0:1);
  for(let j=0;j<2;j++)results[j].duel=summaries[j];
 }else{
  // Give both clients time to play the clash animation before the next turn opens.
  room.opensAt=now+(results.some(result=>result.ps||result.es)?3200:1500);
  room.deadline=room.opensAt+CLASH_MS;
 }
 for(let j=0;j<2;j++){
  emit(j,{type:'result',matchId:room.matchId,result:results[j],remaining:room.deadline?room.deadline-now:0});
  if(!room.done)room.states[j].round++;
 }
 room.moves=[null,null];return out;
}

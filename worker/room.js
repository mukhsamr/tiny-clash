import { newGame, eligible, heroes, resolveRound } from '../src/lib/engine.js';
export function createRoom(){return {players:[],identities:[],matchId:crypto.randomUUID(),votes:[false,false],states:[newGame(),newGame()],moves:[null,null],started:false,done:false};}
export function applyMessage(room,i,m){
 const other=1-i, state=room.states[i], out=[];
 const emit=(to,data)=>out.push({to,data});
 const fail=message=>emit(i,{type:'error',message});
 if(!m||m.matchId!==room.matchId){fail('That match is no longer active.');return out;}
 if(m.type==='rematch'){
  if(!room.started||!room.done){fail('Finish the duel first.');return out;}
  room.votes[i]=true;
  if(room.votes.every(Boolean)){
   room.matchId=crypto.randomUUID();room.votes=[false,false];room.states=[newGame(),newGame()];room.moves=[null,null];room.done=false;
   for(let j=0;j<2;j++)emit(j,{type:'start',state:room.states[j],matchId:room.matchId,opponent:room.identities[1-j]?.username??'Guest'});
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
 room.done=results[0].done;
 if(room.done){
  const ranked=room.identities.length===2&&room.identities.every(Boolean);
  const players=results.map((result,index)=>({
   name:room.identities[index]?.username??`Guest ${index+1}`,
   hero:result.originalP,
   score:result.state.stats.won,
   won:result.state.player.hp>0,
   points:ranked&&result.state.player.hp>0?3:0
  }));
  for(let j=0;j<2;j++)results[j].duel={ranked,players:[players[j],players[1-j]]};
 }
 for(let j=0;j<2;j++) {emit(j,{type:'result',matchId:room.matchId,result:results[j]});room.states[j]=structuredClone(results[j].state);if(!room.done)room.states[j].round++;}
 room.moves=[null,null];return out;
}

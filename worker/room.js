import { newGame, eligible, heroes, resolveRound } from '../src/lib/engine.js';
export function createRoom(){return {players:[],states:[newGame(),newGame()],moves:[null,null],revealed:[false,false],started:false,done:false};}
export function applyMessage(room,i,m){
 const other=1-i, state=room.states[i], out=[];
 const emit=(to,data)=>out.push({to,data});
 const fail=message=>emit(i,{type:'error',message});
 if(!room.started||room.done){fail('This duel is not active.');return out;}
 if(!m||m.round!==state.round){fail('That round is no longer active.');return out;}
 if(m.type==='status'){emit(i,{type:'ready',round:state.round,ready:!!room.moves[other]});return out;}
 if(room.moves[i]){fail('Your move is already locked.');return out;}
 if(m.type==='reveal'){
  if(!room.moves[other]||!eligible(state.player,null,'foresight')){fail('Foresight requires a committed rival and 3 energy.');return out;}
  room.revealed[i]=true;emit(i,{type:'reveal',round:state.round,hero:room.moves[other].hero});return out;
 }
 if(m.type!=='move') {fail('Unknown action.');return out;}
 const skill=m.skill??null;
 if(!heroes.includes(m.hero)||!(skill===null||typeof skill==='string')||!eligible(state.player,m.hero,skill)||((skill==='foresight')!==room.revealed[i])){fail('Invalid hero or skill.');return out;}
 room.moves[i]={hero:m.hero,skill};
 if(!room.moves[other]){emit(other,{type:'ready',round:state.round,ready:true});return out;}
 const results=[resolveRound(room.states[0],room.moves[0],room.moves[1]),resolveRound(room.states[1],room.moves[1],room.moves[0])];
 room.done=results[0].done;
 for(let j=0;j<2;j++) {emit(j,{type:'result',result:results[j]});room.states[j]=structuredClone(results[j].state);if(!room.done)room.states[j].round++;}
 room.moves=[null,null];room.revealed=[false,false];return out;
}

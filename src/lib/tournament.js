import {HEROES,SKILLS,eligible,heroes,universal} from './engine.js';

const CUP_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const validCupCode=code=>/^[A-HJ-NP-Z2-9]{8}$/.test(code);

export function initTournament(root,{show,mascot,sound,esc,renderCupArena,restoreArena,dismissSkillCards}){
 const section=root.querySelector('#tournament');
 const body=section.querySelector('#cup-body');
 const status=section.querySelector('#cup-status');
 let socket=null,cup=null,code='',chosen='',skill='',turn='',submitting=false,animation=null,timer,connection=0;
 const announce=message=>{status.textContent=message;};
 const player=id=>cup.players.find(entry=>entry.id===id);
 const name=id=>player(id)?.name??'TBD';
 const safeName=id=>esc(name(id));
 const send=message=>{
  if(socket?.readyState!==WebSocket.OPEN){announce('Connection lost. Reconnect to continue.');return false;}
  socket.send(JSON.stringify(message));
  return true;
 };
 const invite=()=>{
  const url=new URL(location.href);
  url.search='';
  url.hash='';
  url.searchParams.set('cup',code);
  return url.href;
 };
 function stop(){
  restoreArena();
  connection++;
  const previous=socket;
  socket=null;
  previous?.close();
  clearTimeout(timer);
  animation=null;
  cup=null;
  turn='';
  code='';
  submitting=false;
 }
 function open(){
  show('tournament');
  announce('');
  render();
 }
 function render(){
  restoreArena();
  if(!cup){
   body.innerHTML=`<div class="cup-welcome"><div class="hero-mascots">${heroes.map(h=>mascot(h)).join('')}</div><form id="cup-entry" class="cup-entry"><p>Play with 2–8 participants.</p><button class="primary" type="button" data-cup-action="create">Create tournament</button><label>Tournament code <input name="code" maxlength="8" autocomplete="off" value="${esc(code)}" required></label><div class="cup-actions"><button class="secondary-btn" type="submit">Join bracket</button><button class="secondary-btn" type="button" data-cup-action="watch">Watch / view result</button></div></form></div>`;
   return;
  }
  const host=cup.viewer===cup.host;
  const reconnect=!socket&&['lobby','playing'].includes(cup.phase)?'<button class="small-btn" type="button" data-cup-action="reconnect">Reconnect</button>':'';
  const link=`<button class="${cup.phase==='lobby'&&host&&cup.players.length<2?'primary':'secondary-btn'}" type="button" data-cup-action="copy">${cup.phase==='finished'?'Copy result link':'Copy invite link'}</button>`;
  const room=`<div class="cup-room"><span>Room code</span><strong>${esc(cup.code)}</strong></div>`;
  if(cup.phase==='lobby'){
   body.innerHTML=`<section class="cup-lobby"><div class="cup-actions">${room}${reconnect}</div>${renderLobby(host,link)}</section>`;
  }else if(cup.phase==='finished'&&!animation){
   body.innerHTML=renderPodium()+`<div class="cup-actions cup-result-actions">${room}${link}</div>`+renderBracket()+renderStats();
  }else{
   body.innerHTML=`<div class="cup-actions">${room}${link}${reconnect}</div>`+
    (cup.phase==='cancelled'?'<p>Tournament cancelled or expired.</p>':renderArena())+renderBracket();
   if(cup.phase!=='cancelled')drawArena();
  }
 }
 function renderLobby(host,link){
  const filled=cup.players.length===cup.size;
  const canStart=cup.players.length>=2;
  const slots=Array.from({length:cup.size},(_,index)=>{
   const entry=cup.players[index];
   return `<li class="cup-slot ${entry?'':'cup-slot-open'}">${entry?mascot(entry.bot?'scissors':entry.id===cup.host?'rock':'paper'):mascot('mystery')}<strong>${entry?esc(entry.name):'Open slot'}</strong><small>${entry?.bot?'Bot':entry?.id===cup.host?'Host':entry?'Player':'Waiting to join'}</small></li>`;
  }).join('');
  const hostActions=`<div class="cup-actions"><button class="primary" type="button" data-cup-action="start" ${canStart?'':'disabled'}>Start tournament</button>${link}</div><div class="cup-actions"><button class="small-btn" type="button" data-cup-action="add-bot" ${filled?'disabled':''}>Add bot</button><button class="small-btn" type="button" data-cup-action="bots" ${filled?'disabled':''}>Fill with bots</button><button class="small-btn" type="button" data-cup-action="remove-bots" ${cup.players.some(p=>p.bot)?'':'disabled'}>Remove bots</button><button class="text-btn" type="button" data-cup-action="cancel">Cancel tournament</button></div>`;
  return `<h3>Lobby · ${cup.players.length}/${cup.size}</h3><ol class="cup-roster">${slots}</ol>${host&&!canStart?'<p class="tiny-note">Invite a friend or add a bot to start.</p>':''}${host?hostActions:`<div class="cup-actions">${cup.viewer?'<p>Waiting for the host to start.</p>':`<button class="primary" type="button" data-cup-action="join-lobby" ${filled?'disabled':''}>Join bracket</button>`}${link}</div>`}`;
 }
 function renderBracket(){
  if(!cup.rounds.length)return '';
  const columns=cup.rounds.map((round,stage)=>{
   const title=stage===cup.rounds.length-1?'Final':stage===cup.rounds.length-2?'Semifinals':'Quarterfinals';
   const matches=round.map((match,index)=>{
    const live=cup.active?.match.join(':')===stage+':'+index;
    const players=match.ids.map((id,i)=>`<div class="${id&&id===match.winner?'cup-winner':''}"><span>${match.bye&&!id?'Empty slot':safeName(id)}</span><b>${match.bye?'—':match.score[i]}</b></div>`).join('');
    return `<div class="cup-match-slot"><div class="cup-match ${live?'cup-current':''}">${live?'<small class="cup-live">Live</small>':''}${players}${match.bye?'<small>Bye · Advances automatically</small>':match.forfeit?'<small>Forfeit</small>':''}</div></div>`;
   }).join('');
   return `<section><h4>${title}</h4><div class="cup-pairings" style="--cup-span:${2**stage}">${matches}</div></section>`;
  }).join('');
  return `<section class="cup-bracket-panel"><h3>Bracket</h3><div class="cup-bracket" style="--cup-rounds:${cup.rounds.length};--cup-matches:${cup.rounds[0].length}">${columns}</div></section>`;
 }
 function arenaState(){
  const round=animation?.event;
  const active=cup.active;
  const ids=round?.ids??active.ids;
  const result=round?.result;
  const score=animation?.reveal?animation.before:result?.state??active.state;
  const seat=ids.indexOf(cup.viewer);
  const own=seat===0?score.player:score.enemy;
  const canPlay=!round&&seat>=0&&!active.locked[seat]&&!submitting&&socket?.readyState===WebSocket.OPEN;
  return {ids,result,score,seat,own,canPlay};
 }
 function drawArena(){
  const {ids,result,score,seat,canPlay}=arenaState();
  const phase=result?animation.reveal?'reveal':'impact':'ready';
  let shown=[seat===0?chosen:null,seat===1?chosen:null];
  let message=seat<0?'Spectating':canPlay?'Choose your tiny hero!':'Move locked!';
  let detail=seat<0?'Watch the current matchup.':canPlay?'Pick a skill or go straight into battle.':'Waiting for the clash or for the connection to resume.';
  if(result){
   shown=animation.reveal?[result.originalP,result.originalE]:[result.ph,result.eh];
   const winner=result.winner==='player'?ids[0]:ids[1];
   message=animation.reveal?'Moves revealed!':result.winner==='draw'?'It’s a tie!':result.damage?'Nice hit!':'Hit blocked!';
   detail=animation.reveal?'Here comes the clash!':result.winner==='draw'?'No damage this round.':`${name(winner)} dealt ${result.damage} damage.`;
   if(!animation.reveal){
    if(result.pHeal)detail+=` ${name(ids[0])} +${result.pHeal} HP.`;
    if(result.eHeal)detail+=` ${name(ids[1])} +${result.eHeal} HP.`;
   }
  }
  renderCupArena(body.querySelector('.cup-arena-slot'),{score,names:ids.map(name),shown,result,phase,message,detail});
 }
 function renderArena(){
  const {own,canPlay}=arenaState();
  if(!canPlay)return '<div class="cup-arena-slot"></div>';
  const heroButtons=heroes.map(hero=>`<button class="choice ${chosen===hero?'selected':''}" style="--tint:${HEROES[hero].tint}" type="button" data-cup-hero="${hero}" aria-pressed="${hero===chosen}">${mascot(hero)}<strong>${HEROES[hero].name}</strong></button>`).join('');
  const skillButtons=[chosen?HEROES[chosen].skill:null,...universal].map(key=>{
   const card=SKILLS[key];
   const ready=key==='mimic'&&own.mimicCooldown?`Ready in ${own.mimicCooldown} round${own.mimicCooldown===1?'':'s'}`:null;
   return `<button class="skill ${key&&key===skill?'selected':''}" type="button" data-cup-skill="${key??''}" aria-pressed="${Boolean(key&&key===skill)}" title="${ready??card?.desc??'Pick a hero'}" ${card&&eligible(own,chosen,key)?'':'disabled'}><span class="skill-icon">${card?.icon??'✦'}</span><strong>${card?.name??'Hero skill'}</strong><small>${ready??(card?'ϟ '+card.cost:'—')}</small></button>`;
  }).join('');
  return `<div class="cup-arena-slot"></div><div class="controls"><div class="section-label"><span>Pick a hero</span></div><div class="choices">${heroButtons}</div><div class="section-label skill-heading"><span>Pick a skill</span><small>${own.energy} / 5 energy</small></div><div class="skills">${skillButtons}</div><div class="skill-detail">${skill?SKILLS[skill].desc:own.locked?`Paper Trap! Skills locked for ${Number(own.locked)} more round${Number(own.locked)===1?'':'s'}.`:''}</div><button class="primary clash-btn" type="button" data-cup-action="clash" ${chosen?'':'disabled'}>Clash! <span>↗</span></button></div>`;
 }
 function renderPodium(){
  const final=cup.rounds.at(-1)[0];
  const runner=final.ids.find(id=>id!==final.winner);
  const trophy='<svg viewBox="0 0 48 48" aria-hidden="true" fill="#f4c66a" stroke="#403a36" stroke-width="2" stroke-linejoin="round"><path d="M12 9H5v7a8 8 0 0 0 10 7m21-14h7v7a8 8 0 0 1-10 7M21 30h6v8h7v5H14v-5h7z"/><path d="M12 6h24v10c0 9-5 15-12 15s-12-6-12-15z"/><path fill="#fff2c9" d="m24 11 2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z"/></svg>';
  return `<section class="cup-podium"><h3>${esc(name(final.winner))} wins the cup!</h3><div class="duel-score">${[final.winner,runner].map((id,i)=>{
   const entrant=player(id);
   return `<article class="duel-player ${i?'':'duel-winner'}"><span class="duel-outcome">${i?'Runner-up':'Champion'}</span>${i?'':trophy}${mascot(entrant?.lastHero??(i?'paper':'rock'))}<strong>${safeName(id)}</strong><b>${final.score[final.ids.indexOf(id)]}</b><span>Final rounds won</span></article>`;
  }).join('')}</div></section>`;
 }
 function renderStats(){
  const totals=cup.players.reduce((all,p)=>({wins:all.wins+p.stats.wins,damage:all.damage+p.stats.damage,healing:all.healing+p.stats.healing}),{wins:0,damage:0,healing:0});
  return `<section class="cup-stats"><h3>Tournament stats</h3><div class="result-stats">${[[totals.wins,'Duels won'],[totals.damage,'Damage dealt'],[totals.healing,'HP healed']].map(([value,label])=>`<div class="stat"><strong>${value}</strong>${label}</div>`).join('')}</div><details><summary>Player statistics</summary><div class="cup-table"><table><thead><tr><th scope="col">Player</th><th scope="col">Duels won</th><th scope="col">Rounds won</th><th scope="col">Damage</th><th scope="col">Skills</th><th scope="col">HP healed</th></tr></thead><tbody>${cup.players.map(p=>`<tr><th scope="row">${esc(p.name)}</th><td>${p.stats.wins}</td><td>${p.stats.roundsWon}</td><td>${p.stats.damage}</td><td>${p.stats.skills}</td><td>${p.stats.healing}</td></tr>`).join('')}</tbody></table></div></details></section>`;
 }
 async function connect(target,mode){
  if(!validCupCode(target)){announce('Enter an 8-character tournament code.');return;}
  const attempt=++connection;
  const old=socket;
  socket=null;
  old?.close();
  clearTimeout(timer);
  animation=null;
  const keep=cup?.code===target;
  if(!keep)cup=null;
  code=target;
  const key='tc-cup-'+code;
  let token=sessionStorage.getItem(key);
  if(!token){token=crypto.randomUUID();sessionStorage.setItem(key,token);}
  announce('Connecting to tournament…');
  if(mode==='watch'){
   try{
    const targetResponse=await fetch('/api/tournament/'+target+'/result');
    if(attempt!==connection)return;
    if(targetResponse.ok){
     const archived=await targetResponse.json();
     if(attempt!==connection)return;
     cup=archived.cup;
     announce('');
     render();
     return;
    }
   }catch{}
  }
  if(attempt!==connection)return;
  const ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/tournament/${code}`);
  socket=ws;
  ws.onopen=()=>{if(socket===ws)send({type:'open',mode,token});};
  ws.onmessage=event=>{
   if(socket!==ws)return;
   let data;
   try{data=JSON.parse(event.data);}catch{return;}
   if(data.type==='error'){submitting=false;announce(data.error);if(cup)render();return;}
   if(data.type==='round'&&cup){
    clearTimeout(timer);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    animation={event:data,before:cup.active?.state??data.result.state,reveal:true};
    render();
    const hasSkills=Boolean(data.result.ps||data.result.es);
    const impact=()=>{
     animation.reveal=false;
     if(data.result.ps)sound(data.result.ps);
     if(data.result.es&&data.result.es!==data.result.ps)sound(data.result.es);
     sound(data.result.winner==='draw'?'draw':'hit');
     drawArena();
     timer=setTimeout(()=>{animation=null;render();},reduced?450:700);
    };
    timer=setTimeout(()=>{
     if(!hasSkills||reduced){impact();return;}
     dismissSkillCards();
     timer=setTimeout(impact,160);
    },hasSkills?(reduced?450:850):(reduced?40:330));
   }
   if(data.type==='cup'){
    cup=data.cup;
    const current=cup.active?`${cup.active.match.join(':')}/${cup.active.state.round}`:'';
    if(current!==turn){turn=current;chosen='';skill='';}
    submitting=false;
    announce('');
    if(!animation)render();
   }
  };
  ws.onclose=()=>{
   if(socket!==ws)return;
   socket=null;
   if(cup?.phase!=='finished'&&cup?.phase!=='cancelled'){announce('Disconnected from the tournament.');if(!animation)render();}
  };
  ws.onerror=()=>{if(socket===ws)announce('Tournament server unavailable.');};
 }
 function click(event){
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  if(button.dataset.cupHero){
   chosen=button.dataset.cupHero;
   if(!eligible(arenaState().own,chosen,skill))skill='';
   render();
   return;
  }
  if(button.dataset.cupSkill){skill=skill===button.dataset.cupSkill?'':button.dataset.cupSkill;render();return;}
  const action=button.dataset.cupAction;
  if(!action)return;
  if(action==='exit'){stop();show('menu');return;}
  if(action==='copy'){
   navigator.clipboard.writeText(invite()).then(()=>announce('Link copied.'),()=>announce('Could not copy the link.'));
   return;
  }
  const form=body.querySelector('#cup-entry');
  if(action==='create'){
   const target=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>CUP_ALPHABET[n&31]).join('');
   connect(target,'create');
  }else if(action==='watch')connect(form.elements.code.value.trim().toUpperCase(),'watch');
  else if(action==='reconnect')connect(code,'watch');
  else if(action==='join-lobby')connect(code,'join');
  else if(action==='clash'&&cup.active&&chosen){
   submitting=send({type:'move',match:cup.active.match.join(':'),round:cup.active.state.round,hero:chosen,skill});
   if(submitting)render();
  }else send({type:action});
 }
 function submit(event){
  if(event.target.id!=='cup-entry')return;
  event.preventDefault();
  connect(event.target.elements.code.value.trim().toUpperCase(),'join');
 }
 section.addEventListener('click',click);
 section.addEventListener('submit',submit);
 const linked=new URLSearchParams(location.search).get('cup');
 if(linked&&validCupCode(linked)){code=linked;open();connect(code,'watch');}
 return {open,stop,destroy(){stop();section.removeEventListener('click',click);section.removeEventListener('submit',submit);}};
}

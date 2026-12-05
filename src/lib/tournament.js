import {HEROES,SKILLS,eligible,heroes} from './engine.js';

const CUP_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const validCupCode=code=>/^[A-HJ-NP-Z2-9]{8}$/.test(code);

export function initTournament(root,{show,mascot,sound,esc,renderCupArena,restoreArena,dismissSkillCards,request,openSocket,deployed,apiOrigin,icon,skillCards,skillDescription,rememberSkills,api,signedIn,toast,copyToClipboard,confirmCancel,closeCancel}){
 const section=root.querySelector('#tournament');
 const body=section.querySelector('#cup-body');
 let socket=null,cup=null,code='',chosen='',skill='',turn='',submitting=false,animation=null,timer,connection=0;
 const skillHistory=new Map();
 let inviteTimer,friendsConnection=-1,inviteFriends=[],friendsMessage='',friendsError=false;
 let lastRoomCheck=0;
 const roomStorageKey='tc-active-tournaments';
 function storedRooms(){
  try{
   const rooms=JSON.parse(localStorage.getItem(roomStorageKey)??'[]');
   return Array.isArray(rooms)?rooms.filter(room=>room&&validCupCode(room.code)&&typeof room.token==='string'):[];
  }catch{return [];}
 }
 function saveRooms(rooms){
  try{localStorage.setItem(roomStorageKey,JSON.stringify(rooms.slice(0,15)));}catch{}
 }
 function rememberRoom(cup,token){
  if(!cup.viewer)return;
  const rest=storedRooms().filter(room=>room.code!==cup.code);
  saveRooms(['lobby','playing'].includes(cup.phase)?[{code:cup.code,token},...rest]:rest);
 }
 async function refreshActiveRooms(){
  const list=body.querySelector('#cup-active-rooms');
  if(!list||document.hidden)return;
  lastRoomCheck=Date.now();
  const known=storedRooms();
  const candidates=new Map(known.map(room=>[room.code,room.token]));
  // Rooms opened before this list existed may still have a token in this tab.
  for(const key of Object.keys(sessionStorage)){
   const code=key.slice('tc-cup-'.length);
   if(key.startsWith('tc-cup-')&&validCupCode(code)&&!candidates.has(code))candidates.set(code,sessionStorage.getItem(key));
  }
  try{
   const checked=[...candidates].slice(0,15);
   const {rooms}=await api('tournament-active',{rooms:checked.map(([code,token])=>({code,token}))});
   if(!list.isConnected)return;
   const active=new Set(rooms.map(room=>room.code));
   for(const [code] of checked)if(!active.has(code))sessionStorage.removeItem('tc-cup-'+code);
   saveRooms(checked.filter(([code])=>active.has(code)).map(([code,token])=>({code,token})));
   const html=rooms.length?`<h3>Active rooms</h3><ul class="cup-active-list">${rooms.map(room=>`<li class="cup-active-room">
    <div class="cup-active-info"><strong>${esc(room.code)}</strong><small>${room.phase==='lobby'?'Lobby':'In progress'} · ${room.host?'Host':'Player'}</small></div>
    <button class="secondary-btn" data-cup-action="rejoin-room" data-code="${esc(room.code)}" aria-label="Rejoin ${esc(room.code)}">Rejoin ${icon('arrow-right')}</button>
   </li>`).join('')}</ul>`:'';
   if(list.dataset.content!==html){list.innerHTML=html;list.dataset.content=html;}
  }catch{
   if(list.isConnected&&list.dataset.content===undefined)list.innerHTML='<p class="tiny-note">Active rooms unavailable.</p><button class="small-btn" data-cup-action="retry-rooms">Try again</button>';
  }
 }
 async function refreshInvitations(){
  const list=body.querySelector('#cup-invitations');
  if(!list||!signedIn()||document.hidden)return;
  try{
   const {invites}=await api('duel-invites?kind=tournament');
   if(!list.isConnected)return;
   const html=invites.length?`<h3>Tournament invitations</h3>${invites.map(entry=>`<div class="friend-row"><strong>${esc(entry.username)}</strong><button class="small-btn" data-cup-action="accept-invite" data-code="${esc(entry.code)}">Join ${icon('arrow-right')}</button></div>`).join('')}`:'';
   if(list.dataset.content!==html){list.innerHTML=html;list.dataset.content=html;}
  }catch{}
 }
 async function loadInviteFriends(){
  const attempt=connection;
  friendsConnection=attempt;
  friendsError=false;
  inviteFriends=[];
  friendsMessage='Loading friends…';
  render();
  try{
   const {players}=await api('friends');
   if(attempt!==connection)return;
   inviteFriends=players.filter(player=>player.following&&player.followsYou);
   friendsMessage='';
  }catch(error){
   if(attempt!==connection)return;
   friendsMessage=error.message;
   friendsError=true;
  }
  if(cup?.phase==='lobby')render();
 }
 function renderFriends(){
  const candidates=inviteFriends.filter(friend=>!cup.players.some(player=>player.name.toLowerCase()===friend.username.toLowerCase()));
  return `<section class="cup-friends"><h3>Friends</h3>${friendsMessage?`<p role="status">${esc(friendsMessage)}</p>${friendsError?'<button class="small-btn" data-cup-action="retry-friends">Try again</button>':''}`:candidates.length?candidates.map(friend=>`
   <div class="friend-row"><div><strong>${esc(friend.username)}</strong><small class="${friend.online?'friend-online':''}">${friend.online?'Online':'Offline'}</small></div>
   <button class="small-btn" data-cup-action="invite-friend" data-friend="${esc(friend.username)}" aria-label="Invite ${esc(friend.username)}" ${cup.players.length>=cup.size?'disabled':''}>Invite ${icon('users-round')}</button></div>`).join(''):'<p class="tiny-note">No mutual friends available. You can still share the room code.</p>'}</section>`;
 }
 const player=id=>cup.players.find(entry=>entry.id===id);
 const name=id=>player(id)?.name??'TBD';
 const safeName=id=>esc(name(id));
 const send=message=>{
  if(socket?.readyState!==WebSocket.OPEN){toast('Connection lost. Reconnect to continue.');return false;}
  socket.send(JSON.stringify(message));
  return true;
 };
 const invite=()=>{
  const url=new URL(apiOrigin || location.href);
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
  clearInterval(inviteTimer);
  animation=null;
  friendsConnection=-1;
  friendsError=false;
  inviteFriends=[];
  friendsMessage='';
  cup=null;
  skillHistory.clear();
  turn='';
  code='';
  submitting=false;
 }
 function open(){
  show('tournament');
  render();
  clearInterval(inviteTimer);
  inviteTimer=setInterval(()=>{
   refreshInvitations();
   if(Date.now()-lastRoomCheck>=30000)refreshActiveRooms();
  },8000);
 }
 function back(){
  if(!cup&&!socket)return false;
  stop();
  open();
  return true;
 }
 function updateBackLabel(){
  root.querySelector('#subpage-back').setAttribute('aria-label',cup||socket?'Back to tournament options':'Back to main menu');
 }
 function render(){
  updateBackLabel();
  restoreArena();
  if(!cup){
   body.innerHTML=`<section class="cup-welcome"><div class="cup-entry">
   <div class="cup-entry-intro"><h2>Tiny Clash Cup</h2><p>Play with 2–8 participants.</p></div>
   <button class="primary cup-create-room" type="button" data-cup-action="create">${icon('trophy')} Create room</button>
   ${signedIn()?'':'<p class="tiny-note">Sign in to invite friends directly.</p>'}
   <div id="cup-invitations" aria-live="polite"></div>
   <form id="cup-entry" class="cup-join"><label>Tournament code <input name="code" maxlength="8" autocomplete="off" value="${esc(code)}" required></label>
   <button class="secondary-btn" type="submit">Join room</button><button class="text-btn" type="button" data-cup-action="watch">Watch / view result</button></form>
   </div></section><section id="cup-active-rooms" aria-live="polite"></section>`;
   refreshInvitations();
   refreshActiveRooms();
   return;
  }
  const host=cup.viewer===cup.host;
  const reconnect=!socket&&['lobby','playing'].includes(cup.phase)?'<button class="small-btn" type="button" data-cup-action="reconnect">Reconnect</button>':'';
  const link=`<button class="secondary-btn" type="button" data-cup-action="copy">${cup.phase==='finished'?'Copy result link':'Copy invite link'} ${icon('copy')}</button>`;
  const room=`<div class="cup-room"><span>Room code</span><strong>${esc(cup.code)}</strong></div>`;
  if(cup.phase==='lobby'){
   body.innerHTML=`<section class="cup-lobby"><div class="cup-actions">${room}${reconnect}</div>${renderLobby(host,link)}${host&&signedIn()?renderFriends():''}</section>`;
  }else if(cup.phase==='finished'&&!animation){
   body.innerHTML=renderPodium()+`<div class="cup-actions cup-result-actions">${room}${link}</div>`+renderBracket()+renderStats();
  }else{
   body.innerHTML=`<div class="cup-actions">${room}${link}${reconnect}</div>`+
    renderArena()+renderBracket();
   drawArena();
  }
 }
 function renderLobby(host,link){
  const filled=cup.players.length===cup.size;
  const canStart=cup.players.length>=2;
  const slots=Array.from({length:cup.size},(_,index)=>{
   const entry=cup.players[index];
   return `<li class="cup-slot ${entry?'':'cup-slot-open'}">${entry?mascot(entry.bot?'scissors':entry.id===cup.host?'rock':'paper'):mascot('mystery')}<strong>${entry?esc(entry.name):'Open slot'}</strong><small>${entry?.bot?'Bot':entry?.id===cup.host?'Host':entry?'Player':'Waiting to join'}</small></li>`;
  }).join('');
  const hostActions=`<div class="cup-host-actions">
   <button class="primary cup-start" type="button" data-cup-action="start" ${canStart?'':'disabled'}>Start tournament</button>
   <div class="cup-invite-actions">${link}</div>
   <div class="cup-bot-actions" role="group" aria-label="Bots">
    <button class="small-btn" type="button" data-cup-action="add-bot" ${filled?'disabled':''}>Add bot</button>
    <button class="small-btn" type="button" data-cup-action="bots" ${filled?'disabled':''}>Fill with bots</button>
    <button class="small-btn" type="button" data-cup-action="remove-bots" ${cup.players.some(p=>p.bot)?'':'disabled'}>Remove bots</button>
   </div>
   <button class="text-btn cup-cancel" type="button" data-cup-action="cancel">Cancel tournament</button>
  </div>`;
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
  const match=(animation?.event.match??cup.active.match).join(':');
  const history=skillHistory.get(match)??[];
  renderCupArena(body.querySelector('.cup-arena-slot'),{score,names:ids.map(name),shown,result,phase,message,detail,history});
 }
 function renderArena(){
  const {own,canPlay}=arenaState();
  if(!canPlay)return '<div class="cup-arena-slot"></div>';
  const heroButtons=heroes.map(hero=>`<button class="choice ${chosen===hero?'selected':''}" style="--tint:${HEROES[hero].tint}" type="button" data-cup-hero="${hero}" aria-pressed="${hero===chosen}">${mascot(hero)}<strong>${HEROES[hero].name}</strong></button>`).join('');
  const skillButtons=skillCards(own,chosen,skill,'data-cup-skill');
  return `<div class="cup-arena-slot"></div><div class="controls"><div class="section-label"><span>Pick a hero</span></div><div class="choices">${heroButtons}</div><div class="section-label skill-heading"><span>Pick a skill</span><small>${own.energy} / 5 energy</small></div><div class="skills">${skillButtons}</div><div class="skill-detail">${skillDescription(own,chosen,skill)}</div><button class="primary clash-btn" type="button" data-cup-action="clash" ${chosen?'':'disabled'}>Clash! ${icon('arrow-up-right')}</button></div>`;
 }
 function renderPodium(){
  const final=cup.rounds.at(-1)[0];
  const runner=final.ids.find(id=>id!==final.winner);
  const trophy=icon('trophy');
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
  if(!deployed()){toast('Online server is not configured.');return;}
  if(!validCupCode(target)){toast('Enter an 8-character tournament code.');return;}
  const attempt=++connection;
  const old=socket;
  socket=null;
  old?.close();
  clearTimeout(timer);
  animation=null;
  const keep=cup?.code===target;
  if(!keep){cup=null;skillHistory.clear();}
  code=target;
  const key='tc-cup-'+code;
  let token=storedRooms().find(room=>room.code===code)?.token??sessionStorage.getItem(key);
  if(!token){token=crypto.randomUUID();sessionStorage.setItem(key,token);}
  if(mode==='watch'){
   try{
    const targetResponse=await request('tournament/'+target+'/result');
    if(attempt!==connection)return;
    if(targetResponse.ok){
     const archived=await targetResponse.json();
     if(attempt!==connection)return;
     cup=archived.cup;
     render();
     return;
    }
   }catch{}
  }
  if(attempt!==connection)return;
  const ws=openSocket('tournament/'+code);
  socket=ws;
  updateBackLabel();
  ws.onopen=()=>{if(socket===ws)send({type:'open',mode,token});};
  ws.onmessage=event=>{
   if(socket!==ws)return;
   let data;
   try{data=JSON.parse(event.data);}catch{return;}
   if(data.type==='invited'){toast('Invitation sent to '+data.username+'.');return;}
   if(data.type==='error'){submitting=false;toast(data.error);if(cup)render();return;}
   if(data.type==='round'&&cup){
    clearTimeout(timer);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    animation={event:data,before:cup.active?.state??data.result.state,reveal:true};
    render();
    const hasSkills=Boolean(data.result.ps||data.result.es);
    const impact=()=>{
     animation.reveal=false;
     const match=data.match.join(':');
     const history=skillHistory.get(match)??[];
     if(!history.some(entry=>entry.round===data.result.state.round))rememberSkills(history,data.result);
     skillHistory.set(match,history);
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
    rememberRoom(cup,token);
    if(cup.phase==='cancelled'){
     sessionStorage.removeItem('tc-cup-'+cup.code);
     const url=new URL(location.href);
     if(url.searchParams.get('cup')===cup.code){
      url.searchParams.delete('cup');
      history.replaceState(history.state,'',url);
     }
     closeCancel();
     stop();
     open();
     toast('Tournament cancelled or expired.');
     return;
    }
    const current=cup.active?`${cup.active.match.join(':')}/${cup.active.state.round}`:'';
    if(current!==turn){turn=current;chosen='';skill='';}
    submitting=false;
    if(cup.phase==='lobby'&&cup.viewer===cup.host&&signedIn()&&friendsConnection!==connection)loadInviteFriends();
    else if(!animation)render();
   }
  };
  ws.onclose=()=>{
   if(socket!==ws)return;
   socket=null;
   if(cup?.phase!=='finished'&&cup?.phase!=='cancelled'){toast('Disconnected from the tournament.');if(!animation)render();}
  };
  ws.onerror=()=>{if(socket===ws)toast('Tournament server unavailable.');};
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
   copyToClipboard(invite(),cup.phase==='finished'?'Result link copied!':'Invite link copied!');
   return;
  }
  const form=body.querySelector('#cup-entry');
  if(action==='rejoin-room'){connect(button.dataset.code,'rejoin');return;}
  if(action==='cancel'){confirmCancel();return;}
  if(action==='retry-rooms'){refreshActiveRooms();return;}
  if(action==='accept-invite'){connect(button.dataset.code,'join');return;}
  if(action==='retry-friends'){loadInviteFriends();return;}
  if(action==='invite-friend'){send({type:'invite',username:button.dataset.friend});return;}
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
 return {open,stop,back,cancel(){send({type:'cancel'});},destroy(){stop();section.removeEventListener('click',click);section.removeEventListener('submit',submit);}};
}

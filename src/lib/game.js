import html2canvas from 'html2canvas';
import { HEROES, SKILLS, heroes, universal, newGame, eligible, enemyMove, resolveRound, DOUBLE_DAMAGE_ROUND, CLASH_MS } from './engine.js';
import {initTournament} from './tournament.js';
export { HEROES, SKILLS, newGame, eligible, enemyMove, resolveRound } from './engine.js';
const outline='#403a36';
function face(x,y,mood='happy',scale=1){const eyes=mood==='hurt'?`<path d="M-15 -4l7 4-7 4M15 -4l-7 4 7 4" fill="none" stroke="${outline}" stroke-width="2.8" stroke-linecap="round"/>`:`<ellipse class="eye" cx="-12" cy="0" rx="3.6" ry="5.2" fill="${outline}"/><ellipse class="eye" cx="12" cy="0" rx="3.6" ry="5.2" fill="${outline}"/><circle cx="-11" cy="-1.8" r="1.15" fill="white"/><circle cx="13" cy="-1.8" r="1.15" fill="white"/>`;const mouth=mood==='hurt'?'<path d="M-4 12Q0 7 4 12"/>':mood==='sad'?'<path d="M-5 12Q0 6 5 12"/>':'<path d="M-5 9Q0 15 5 9"/>';return `<g transform="translate(${x} ${y}) scale(${scale})">${eyes}<ellipse cx="-22" cy="8" rx="6" ry="3.2" fill="#e99d9e" opacity=".8"/><ellipse cx="22" cy="8" rx="6" ry="3.2" fill="#e99d9e" opacity=".8"/><g fill="none" stroke="${outline}" stroke-width="2.3" stroke-linecap="round">${mouth}</g></g>`}
export function mascot(hero,mood='happy'){let body='';if(hero==='rock')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M39 100l-3 9m46-9 4 9M29 75q-13 6-10 14m74-16q13 5 9 13" fill="none"/><path d="M20 74Q14 56 31 38L47 23Q61 17 77 26L96 42Q109 61 103 82Q100 98 80 101L42 101Q22 98 20 74Z" fill="#b6adcf"/><path d="M26 57L43 37Q51 29 64 29" fill="none" stroke="#ded8ef" stroke-width="7"/><path d="M87 43l8 11" fill="none" stroke="#9b90b5" stroke-width="4"/></g>${face(61,65,mood)}`;
else if(hero==='paper')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"><path d="M41 100l-2 9m40-9 3 9M29 69q-12 2-11 12m76-12q12 3 10 12" fill="none"/><path d="M30 27Q30 22 37 22H72L93 43V95Q93 102 86 102H37Q30 102 30 95Z" fill="#f5dda4"/><path d="M72 22v17q0 5 5 5h16" fill="#fff0c7"/><path d="M39 33v20" stroke="#fff4d5" stroke-width="5"/><path d="M43 86h18m-18 6h10" stroke="#c7ab70" stroke-width="2" opacity=".7"/></g>${face(61,63,mood,.9)}`;
else if(hero==='scissors')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M43 99l-4 10m41-10 4 10" fill="none"/><path d="M52 65 26 15q-3-6 4-4l39 40 12 15Z" fill="#cedce0"/><path d="M70 65 96 15q3-6-4-4L53 51 41 65Z" fill="#e1ebee"/><path d="M31 17l20 30m40-30L71 47" stroke="#f9ffff" stroke-width="3"/><path d="M42 60Q22 60 22 81t19 21q20 0 20-21T42 60ZM80 60Q60 60 60 81t20 21q20 0 20-21T80 60Z" fill="#f2a7a7"/><circle cx="41" cy="81" r="10" fill="#fff6ea"/><circle cx="81" cy="81" r="10" fill="#fff6ea"/><circle cx="61" cy="57" r="6.5" fill="#e9c47b"/></g>${face(61,40,mood,.63)}`;
else body=`<g stroke="#b1a28b" stroke-width="2" stroke-dasharray="5 5"><path d="M24 79Q16 51 36 31Q61 13 86 32Q105 50 100 80Q95 102 61 102Q29 102 24 79Z" fill="#e7decc"/></g><text x="61" y="77" text-anchor="middle" font-size="43" font-weight="900" fill="#b1a28b">?</text>`;
return `<svg class="mascot ${hero==='mystery'?'mystery':''}" viewBox="0 0 122 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="61" cy="112" rx="38" ry="5" fill="#4f4130" opacity=".10"/>${body}</svg>`}
const icon=name=>`<svg class="lucide" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

export function initGame(root,{androidApiOrigin='',androidPush=false}={}){
const native=window.Capacitor?.isNativePlatform?.()===true;
const apiOrigin=native?androidApiOrigin:location.origin;
const deployed=()=>Boolean(apiOrigin)&&apiOrigin!=='null';
const apiUrl=path=>new URL('/api/'+path,apiOrigin);
const request=async(path,options)=>{
 try{return await fetch(apiUrl(path),{credentials:native?'include':'same-origin',signal:AbortSignal.timeout?.(15000),...options});}
 catch{throw Error('Cannot reach the online server. Check your connection and try again.');}
};
const connect=path=>{
 const url=apiUrl(path);
 url.protocol=url.protocol==='https:'?'wss:':'ws:';
 return new WebSocket(url);
};
const $=id=>root.querySelector('#'+id);const all=q=>root.querySelectorAll(q);let state=newGame(),selected=null,skill=null,committed=null,busy=false,view='menu',serial=0,dialog=null,lastHero='rock',audio=null,audioOutput=null,online=false,socket=null,roomCode='',roomWaiting=false,rivalReady=false,finishing=false,matchId=null,opponent='Guest',rivalOffline=false,rivalRematch=false,rematchRequested=false,duelSummary=null,user=null,accountBusy=false,accountEpoch=0,profileCursor=null;const soloHistory=[],duelSkillHistory=[];let muted=false;try{muted=localStorage.getItem('tc-muted')==='true'}catch{};const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;const wait=ms=>new Promise(r=>setTimeout(r,reduced()?Math.min(ms,40):ms));
function sound(kind){if(muted)return;try{if(!audioOutput){
 audio??=new (window.AudioContext||window.webkitAudioContext)();
 const volume=audio.createGain();
 volume.gain.value=3;
 const compressor=audio.createDynamicsCompressor();
 compressor.threshold.value=-6;
 compressor.knee.value=0;
 compressor.ratio.value=20;
 volume.connect(compressor).connect(audio.destination);
 audioOutput=volume;
}if(audio.state==='suspended')audio.resume();const t=audio.currentTime;function note(f,to,at,d=.16,amp=.075,type='sine'){const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,t+at);o.frequency.exponentialRampToValueAtTime(to,t+at+d);g.gain.setValueAtTime(.001,t+at);g.gain.linearRampToValueAtTime(amp,t+at+.008);g.gain.exponentialRampToValueAtTime(.001,t+at+d);o.connect(g).connect(audioOutput);o.start(t+at);o.stop(t+at+d+.01)}function noise(at,d,amp){const buf=audio.createBuffer(1,Math.ceil(audio.sampleRate*d),audio.sampleRate),data=buf.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);const n=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();n.buffer=buf;f.type='lowpass';f.frequency.value=1400;g.gain.value=amp;n.connect(f).connect(g).connect(audioOutput);n.start(t+at)}switch(kind){case 'hit':noise(0,.1,.13);note(220,70,0,.16,.13,'triangle');note(400,125,.035,.10,.055);break;case 'hurt':noise(0,.15,.18);note(145,48,0,.22,.14,'triangle');note(380,190,.08,.16,.06);break;case 'shield':note(900,380,0,.18,.09,'triangle');note(1200,700,.05,.22,.04);break;case 'slash':noise(0,.09,.10);noise(.13,.09,.10);note(900,220,0,.1,.08);note(1100,300,.13,.1,.08);break;case 'trap':note(310,160,0,.13,.08);note(260,130,.09,.15,.08,'triangle');break;case 'heal':[523,659,784,1047].forEach((f,i)=>note(f,f*1.02,i*.075,.23,.06));break;case 'rematch':note(587,660,0,.12);note(784,880,.13,.2);break;case 'sudden-death':note(185,82,0,.42,.10,'triangle');note(294,294,.19,.23,.055);note(440,440,.34,.27,.06);break;case 'reverse':note(440,880,0,.15);note(880,440,.12,.17);break;case 'gamble':for(let i=0;i<5;i++)note(300+i*100,200+i*100,i*.045,.06,.05,'triangle');break;case 'mimic':note(430,570,0,.13);note(570,430,.13,.13);break;case 'win':[523,659,784,1047].forEach((f,i)=>note(f,f,i*.11,.32,.075));break;case 'lose':note(392,330,0,.19);note(330,196,.17,.28);break;case 'draw':note(330,350,0,.13);note(350,330,.12,.13);break;default:note(530,720,0,.075,.04);}}catch{}}
function soundUI(){
 const button=root.querySelector('[data-action=sound]');
 if(!button)return;
 button.textContent=muted?'Off':'On';
 button.setAttribute('aria-pressed',String(!muted));
}
function openSettings(){
 dialog='settings';
 $('dialog-body').innerHTML='<h2 id="dialog-title">Settings</h2><div class="setting-row"><span>Sound</span><button class="small-btn" data-action="sound" aria-label="Sound"></button></div>';
 $('dialog').classList.remove('hidden');
 if(deployed()){
  const link=document.createElement('a');
  link.className='text-btn';
  link.href=new URL('/privacy/',apiOrigin).href;
  link.textContent='Privacy policy';
  $('dialog-body').append(link);
 }
 soundUI();
 root.querySelector('[data-action=sound]').focus();
}
function show(name){
 view=name;
 if(name!=='menu'&&name!=='profile-screen')dismissFollowPopup();
 const duel=name==='battle';
 const subpage=duel||name==='profile-screen'||name==='tournament';
 $('subpage-header').classList.toggle('hidden',!subpage);
 $('subpage-title').textContent=duel?'Duel':name==='tournament'?'Tournament':'Profile';
 $('subpage-back').dataset.action=duel?'leave-duel':name==='tournament'?'tournament-back':'home';
 $('subpage-back').setAttribute('aria-label','Back to main menu');
 $('duel-pause').classList.toggle('hidden',!duel);
 for(const id of ['menu','battle','result','tournament','profile-screen','connection-screen'])$(id).classList.toggle('hidden',id!==name);
}
let signOutTrigger,guideTrigger,duelInviteTrigger;
function close(){
 if(dialog==='matchmaking')disconnect();
 const settings=dialog==='settings',signOut=dialog==='signout'||dialog==='delete-account',editingProfile=dialog==='edit-profile',help=dialog==='help';
 dialog=null;
 $('dialog').classList.add('hidden');
 if(settings)root.querySelector('[data-action=settings]').focus();
 if(signOut){signOutTrigger?.focus();signOutTrigger=null;}
 if(editingProfile)$('edit-profile')?.focus();
 if(help){guideTrigger?.focus();guideTrigger=null;}
 if(duelInviteTrigger){duelInviteTrigger.focus();duelInviteTrigger=null;}
}
function open(type){dialog=type;$('dialog').classList.remove('hidden');$('dialog-body').innerHTML=type==='cancel-tournament'?`<h2 id="dialog-title">Cancel tournament?</h2><p>The room will be removed for everyone.</p><button class="primary" data-action="close">Keep tournament</button><button class="secondary-btn" data-action="confirm-cup-cancel">Cancel tournament</button>`:type==='leave-duel'?`<h2 id="dialog-title">Leave duel?</h2><p>${online?'Leaving will end this online duel.':'Your current duel progress will be lost.'}</p><button class="primary" data-action="close">Keep playing</button><button class="text-btn" data-action="home">Leave to main menu</button>`:`<h2 id="dialog-title">A little breather.</h2><p>${online?'The clash countdown keeps running.':'Resume when you are ready.'}</p><button class="primary" data-action="close">Resume duel</button><button class="text-btn" data-action="home">Leave to main menu</button>`;root.querySelector('.modal .close').focus()}
function commit(){committed=online?null:enemyMove(state,Math.random,soloHistory)}
function setMsg(message){$('battle-message').textContent=message}
function renderScore(score=state,names=['YOU','RIVAL']){
 $('p-score-name').textContent=names[0];
 $('e-score-name').textContent=names[1];
 for(const [prefix,side,name] of [['p',score.player,names[0]],['e',score.enemy,names[1]]]){
  $(prefix+'-health').style.width=side.hp+'%';
  $(prefix+'-health-text').textContent=side.hp+'/100';
  const shieldHp=side.shieldRounds>0?side.shieldHp??0:0;
  const shield=$(prefix+'-shield');
  shield.style.left=Math.max(0,side.hp-shieldHp)+'%';
  shield.style.width=shieldHp+'%';
  const track=$(prefix+'-health-track');
  const shieldLabel=shieldHp?`${shieldHp} shield HP · ${side.shieldRounds} rounds left`:'';
  track.setAttribute('aria-label',`${name}: ${side.hp} of 100 HP${shieldLabel?', '+shieldLabel:''}`);
  track.title=shieldLabel;
  const energy=$(prefix+'-energy');
  energy.innerHTML=Array.from({length:5},(_,index)=>`<i class="${index<side.energy?'on':''}"></i>`).join('');
  energy.setAttribute('aria-label',`${name}: ${side.energy} of 5 energy`);
  const streak=$(prefix+'-streak'),ready=side.streak>=3;
  streak.innerHTML=Array.from({length:3},(_,index)=>`<i class="${index<side.streak?'on':''}"></i>`).join('');
  streak.toggleAttribute('data-ready',ready);
  streak.setAttribute('aria-label',`${name}: ${ready?'+10 damage ready for the next winning attack':`${side.streak} of 3 streak points`}`);
 }
 $('round-number').textContent=String(score.round).padStart(2,'0');
 $('energy-label').textContent=score.player.energy+' / 5 energy';
 const suddenDeath=score.round>=DOUBLE_DAMAGE_ROUND;
 $('battle-arena').classList.toggle('sudden-death',suddenDeath);
 $('damage-multiplier').classList.toggle('hidden',!suddenDeath);
 let tags=[];for(const [name,side] of [[names[0],score.player],[names[1],score.enemy]]){
 const fighter=$(side===score.player?'p-fighter':'e-fighter');
 fighter.toggleAttribute('data-shield-active',side.shieldHp>0&&side.shieldRounds>0);
 fighter.toggleAttribute('data-slash-active',side.slashRounds>0);
 fighter.toggleAttribute('data-silenced',side.locked>0);
 if(side.locked)tags.push(`${name} skills locked · ${side.locked}r`);
}$('status-row').innerHTML=tags.map(t=>`<span>${esc(t)}</span>`).join('')}
function renderFighters(ph=selected,eh=null,pm='happy',em='happy'){$('p-mascot').innerHTML=mascot(ph||'mystery',pm);$('e-mascot').innerHTML=mascot(eh||'mystery',em)}
function renderControls(){$('choices').innerHTML=heroes.map((h,i)=>`<button class="choice ${h===selected?'selected':''}" style="--tint:${HEROES[h].tint}" data-hero="${h}" aria-pressed="${h===selected}" ${busy?'disabled':''}>${mascot(h)}<div><strong>${HEROES[h].name}</strong><small>${HEROES[h].type} · ${i+1}</small></div></button>`).join('');$('skills').innerHTML=skillCards(state.player,selected,skill,'data-skill',busy);$('skill-detail').textContent=skillDescription(state.player,selected,skill);$('clash').disabled=busy||!selected;$('clash').innerHTML=busy?`${online?'Waiting / clashing…':'Clashing…'} ${icon('loader-circle')}`:`Clash! ${icon('arrow-up-right')}`}
function choose(h){if(busy||view!=='battle')return;selected=h;if(skill&&!eligible(state.player,h,skill))skill=null;lastHero=h;sound('pick');renderFighters();renderControls();setMsg('Ready to clash?')}
function chooseSkill(k){if(busy||view!=='battle'||!eligible(state.player,selected,k)||!SKILLS[k])return;skill=skill===k?null:k;sound('pick');renderFighters();renderControls();}
function start(network=false,remaining=CLASH_MS){if(!network)disconnect();finishing=false;rivalReady=false;rivalOffline=false;rivalRematch=false;rematchRequested=false;duelSummary=null;serial++;state=newGame();soloHistory.length=0;selected=null;skill=null;busy=false;lastHero='rock';commit();close();show('battle');setClashClock(network?remaining:0);renderScore();renderFighters();renderControls();setMsg('Choose your tiny hero!');$('p-fighter').className=$('e-fighter').className='fighter';clearSkillCards();duelSkillHistory.length=0;renderSkillHistory(duelSkillHistory);sound('pick')}
function home(){tournament.stop();disconnect();serial++;busy=false;clearSkillCards();close();show('menu');refreshPendingFollows()}
let retryOnline,updateCheck;
const onlineModes={
 matchmaking:['Play Online',matchmaking],
 online:['Play with a friend',()=>multiplayer('friends')],
 tournament:['Tournament',()=>{disconnect();tournament.open();}],
 account:['Account',showAccount],
};
function connectionScreen(title,message,{art=false,retry=true,downloadUrl=''}={}){
 $('connection-title').textContent=title;
 $('connection-message').textContent=message;
 $('connection-art').innerHTML=art?mascot('rock','sad')+'<span>'+icon('zap-off')+'</span>':'';
 $('connection-art').classList.toggle('hidden',!art);
 $('connection-retry').classList.toggle('hidden',!retry);
 const download=$('connection-update');
 download.classList.toggle('hidden',!downloadUrl);
 if(downloadUrl)download.href=downloadUrl;
 show('connection-screen');
 $('connection-title').focus();
}
async function enterOnline(label,openMode){
 const retry=()=>enterOnline(label,openMode);
 const showOffline=()=>connectionScreen('Internet needed',label+' requires an internet connection. Reconnect to try again.',{art:true});
 retryOnline=retry;
 close();
 if(!native&&!navigator.onLine)return showOffline();
 if(native&&deployed()){
  connectionScreen('Checking for updates…','Solo battle is available from the main menu.',{retry:false});
  try{
   updateCheck??=window.Capacitor.Plugins.AndroidUpdate.check().finally(()=>{updateCheck=null;});
   const {downloadUrl,offline}=await updateCheck;
   if(view!=='connection-screen'||retryOnline!==retry)return;
   if(offline)return showOffline();
   if(downloadUrl){
    connectionScreen('Update required',label+' needs the latest version of Tiny Clash.',{retry:false,downloadUrl});
    return;
   }
   if(!user)await loadSession();
  }catch{
   if(view==='connection-screen'&&retryOnline===retry){
    connectionScreen('Cannot connect',label+' needs a connection to the Tiny Clash server. Reconnect to try again.',{art:true});
   }
   return;
  }
  if(view!=='connection-screen'||retryOnline!==retry)return;
 }
 show('menu');
 openMode();
}
function nativeBack(){
 if(dialog){close();return true;}
 if(view==='battle'){open('leave-duel');return true;}
 if(view==='tournament'&&tournament.back())return true;
 if(view==='menu')return false;
 home();
 return true;
}
function floatDamage(target,txt){const n=document.createElement('div');n.className='float-dmg';n.textContent=txt;$(target).append(n)}
let clashClock,clashDeadline=0,nextDeadline=0;
function setClashClock(remaining=0){
 clearInterval(clashClock);
 const clock=$('clash-clock'),label=$('clash-seconds'),battle=$('battle');
 battle.classList.remove('clash-clock-low');
 clashDeadline=remaining?performance.now()+remaining:0;
 clock.classList.toggle('hidden',!remaining);
 if(!remaining)return;
 const update=()=>{
  const seconds=Math.max(0,Math.ceil((clashDeadline-performance.now())/1000));
  if(label.textContent!==seconds+'s')label.textContent=seconds+'s';
  battle.classList.toggle('clash-clock-low',seconds>0&&seconds<=10);
  if(!seconds)clearInterval(clashClock);
 };
 update();
 clashClock=setInterval(update,100);
}
async function clash(){
 if(busy||!selected||view!=='battle'||dialog||(online&&performance.now()>=clashDeadline))return;
 busy=true;
 if(online){renderControls();setMsg('Move locked!');send({type:'move',round:state.round,hero:selected,skill});return}return animateRound(resolveRound(state,{hero:selected,skill},committed))}
function skillArtwork(key){
 const artwork={
  heal:'<path fill="#f2a7a7" d="M32 51C24 45 9 35 9 23c0-13 16-18 23-6 7-12 23-7 23 6 0 12-15 22-23 28Z"/><path stroke="#fff3eb" d="M17 22q1-4 6-5"/>',
  shield:'<path fill="#b6adcf" d="M32 7 52 16v15c0 11-9 19-20 25-11-6-20-14-20-25V16Z"/><path fill="#e4dbf2" d="M32 16 44 21v10c0 7-5 12-12 17-7-5-12-10-12-17V21Z"/>',
  trap:'<path fill="#f5dda4" d="M12 12h31l9 9v31H12Z"/><path fill="#fff0c7" d="M43 12v9h9"/><path d="m20 38 7-8 6 12 9-12" fill="none"/>',
  slash:'<path fill="#dfeaec" d="M19 51 37 11l6-4 1 8-17 40ZM38 54 20 15l1-8 6 4 18 40Z"/><circle cx="22" cy="47" r="9" fill="#f2a7a7"/><circle cx="42" cy="47" r="9" fill="#f2a7a7"/>',
  reverse:'<path fill="#b6adcf" d="M9 23 23 10v8h28v10H23v8Z"/><path fill="#f5dda4" d="M55 41 41 54v-8H13V36h28v-8Z"/>',
  gamble:'<rect x="11" y="11" width="42" height="42" rx="11" fill="#f5dda4"/><path d="M22 22h.1m9.9 10h.1m9.9 10h.1" stroke-width="5"/>',
  mimic:'<rect x="10" y="10" width="32" height="36" rx="8" fill="#f5dda4"/><rect x="22" y="18" width="32" height="36" rx="8" fill="#b6adcf"/><path d="M32 33h.1m11.9 0h.1m-10 7q4 5 8 0" fill="none"/>',
  impact:'<path fill="#f4c66a" d="m32 5 6 16 16-5-7 15 12 9-17 1-3 17-10-14-15 8 4-17-13-9 17-3Z"/><path fill="none" d="m35 20-8 15h9l-4 9"/>'
 };
 return `<svg viewBox="0 0 64 64" aria-hidden="true" stroke="${outline}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${artwork[key]}</svg>`;
}
function skillCardArtwork(key){
 const scenes={
  reverse:'<path fill="#bba6e0" d="M9 24C11 12 21 7 30 8l-2-5 13 9-14 6 3-5c-8 0-13 4-15 11z"/><path fill="#f4cd83" d="M55 37c-2 12-12 17-21 16l2 4-13-8 14-6-3 5c8 0 13-4 15-11z"/><rect x="8" y="25" width="20" height="17" rx="5" fill="#e9ddf5" transform="rotate(-10 18 33)"/><path fill="#ad9bcc" d="M12 35q4-8 8-6 4 1 4 7l-10 2z"/><rect x="37" y="18" width="20" height="17" rx="5" fill="#fff0c6" transform="rotate(10 47 27)"/><path fill="#f5d38a" d="M44 21l6 1 2 3-1 7-9-1z"/><path fill="none" d="m47 26 3 .5"/>',
  heal:'<path fill="#a7806a" d="M26 7h12v11H26z"/><path fill="#fff5e9" d="M24 17h16v6l9 13c6 10 1 17-7 17H22c-8 0-13-7-7-17l9-13z"/><path fill="#f0a9b4" d="M17 37q9-5 16 0t14 0l3 7q1 9-8 9H22q-10-1-8-9z"/><path d="M26 44h12m-6-6v12" stroke="#fff9ef"/><path d="M12 17v10m-5-5h10m35-7v6m-3-3h6" fill="none"/>',
  gamble:'<path d="M7 45h11M5 36h7m37 12h9" fill="none"/><path fill="#edb765" d="m13 23 16-10 17 12-17 12z"/><path fill="#f8d88f" d="m13 23 16 14v16L13 40z"/><path fill="#ffe9ae" d="m29 37 17-12v19l-17 9z"/><path d="M29 24h.1m-10 6h.1m4 9h.1m12 1h.1m5-7h.1m0 11h.1" stroke-width="3.5"/><path fill="#faf0fa" d="m45 14 7-4 6 5-6 5z"/>',
  shield:'<path fill="#9f94bd" d="M9 48q6-10 15-7l9 10H9z"/><path fill="#bce5ee" d="M32 8 51 16v14c0 10-7 17-19 23-12-6-19-13-19-23V16z"/><path fill="#e5f7f6" d="M32 17 43 22v8c0 6-4 11-11 15-7-4-11-9-11-15v-8z"/><path d="M32 24v12m-6-6h12m18 5v8m-4-4h8" fill="none"/>',
  slash:'<path fill="#ffd7de" d="M9 39Q30 12 55 10 36 22 18 48Z"/><path fill="#f3a5ba" d="M18 48q20-24 41-25-20 15-31 28z"/><path fill="#fff2e4" d="m14 14 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/><path d="m43 45 7-5m-7 12 10-4" fill="none"/>',
  trap:'<path fill="#e6c375" d="M15 21l17 9 17-9v21l-17 10-17-10z"/><path fill="#fff0b7" d="m15 21 17-9 17 9-17 9z"/><path fill="#fff7d8" d="m6 16 16-7 10 3-17 9zm26-4 11-4 15 8-9 5z"/><rect x="26" y="28" width="12" height="12" rx="3" fill="#c2addc"/><path d="m29 31 6 6m0-6-6 6" fill="none"/>',
  mimic:'<path fill="#f4d58d" d="M10 40c0-9 7-15 15-15s15 6 15 15-6 13-15 13-15-4-15-13z"/><path fill="#c7b6e6" d="M29 29c0-9 7-15 15-15s15 6 15 15-6 13-15 13-15-4-15-13z"/><path d="M19 39h.1m10 0h.1m-8 5q3 3 6 0m12-16h.1m10 0h.1m-8 5q3 3 6 0M15 16l4-5m3 9 5-2" fill="none"/>',
  special:'<path fill="#dfd3ec" d="M9 42q1-13 10-16 7-4 14 5l5 16H11z"/><path fill="#f6db9b" d="M27 40q1-11 9-16 7-4 16 4l4 17H28z"/><path fill="#fff4c9" d="m32 8 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/>'
 };
 return `<svg class="skill-illustration" viewBox="0 0 64 58" aria-hidden="true" stroke="${outline}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="32" cy="53" rx="24" ry="3" fill="#403a3620" stroke="none"/>${scenes[key]}</svg>`;
}
function skillEnergy(cost){
 return `<span class="skill-energy" role="img" aria-label="${cost} energy"><svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8.7 1 2 11h5l-.5 8 7.5-11H9z"/></svg>${cost}</span>`;
}
function guideSkills(keys){
 return `<ul class="guide-skills">${keys.map(key=>{
  const {name,cost,desc}=SKILLS[key];
  return `<li>${skillCardArtwork(key)}<div><div class="guide-skill-name"><strong>${name}</strong>${skillEnergy(cost)}</div><p>${desc}</p></div></li>`;
 }).join('')}</ul>`;
}
function openGuide(trigger){
 guideTrigger=trigger;
 dialog='help';
 const items=entries=>`<ul class="guide-rules">${entries.map(([symbol,heading,detail])=>
  `<li>${icon(symbol)}<div><strong>${heading}</strong><p>${detail}</p></div></li>`).join('')}</ul>`;
 const pages=[
  ['Duel basics',items([
   ['swords','Rock, Paper, Scissors','Rock beats Scissors, Scissors beats Paper, and Paper beats Rock. Matching heroes draw.'],
   ['heart-pulse','Health and damage','Both fighters start with 100 HP. A round win normally deals 20 damage. The first fighter reduced to 0 HP loses.'],
   ['trophy','Play Online','Sign in to find real opponents with similar PTS. Each ranked duel win earns 1 PTS, including rematches.'],
   ['clock','Clash countdown',`In online duels, lock in your move within ${CLASH_MS/1000} seconds. If neither player locks in, the duel is a draw. Solo battles have no time limit.`],
   ['zap','Energy and skills','Gain 1 energy each round, up to 5. You can use one skill per round. Both you and your rival start at 0 energy and gain it at the same rate, including against the computer.']
  ])],
  ['Streak & sudden death',items([
   ['chart-no-axes-column','Charge a streak','Three consecutive wins fill the purple dots next to your energy. A loss or draw clears a partial streak.'],
   ['swords','Use a charged strike','Glowing dots mean your next winning attack gets +10 damage. A full charge stays ready through a draw or loss.'],
   ['trophy',`Round ${DOUBLE_DAMAGE_ROUND} onward`,'Base damage doubles from 20 to 40.']
  ])],
  ['Universal skills',guideSkills(universal)],
  ['Hero skills',guideSkills(['shield','slash','trap'])]
 ];
 $('dialog-body').innerHTML=`<h2 id="dialog-title">How to play</h2>
  <div id="guide-pages" class="guide-pages" tabindex="0" aria-label="Swipe or use arrow keys to turn pages">
   ${pages.map(([title,content])=>`<section class="guide-page" aria-label="${title}"><h3>${title}</h3>${content}</section>`).join('')}
  </div>
  <div class="guide-nav">
   <button id="guide-prev" class="small-btn" type="button">${icon('arrow-left')} Previous</button>
   <span id="guide-position" role="status"></span>
   <button id="guide-next" class="small-btn" type="button">Next ${icon('arrow-right')}</button>
  </div>`;
 $('dialog').classList.remove('hidden');
 const track=$('guide-pages'),prev=$('guide-prev'),next=$('guide-next'),position=$('guide-position');
 let page=0;
 const sync=()=>{
  page=Math.min(pages.length-1,Math.max(0,Math.round(track.scrollLeft/track.clientWidth)||0));
  prev.disabled=page===0;
  next.disabled=page===pages.length-1;
  const count=`${page+1} / ${pages.length}`;
  if(position.textContent!==count)position.textContent=count;
 };
 const move=step=>{
  const target=Math.min(pages.length-1,Math.max(0,page+step));
  track.scrollTo({left:target*track.clientWidth,behavior:reduced()?'instant':'smooth'});
 };
 prev.addEventListener('click',()=>move(-1));
 next.addEventListener('click',()=>move(1));
 track.addEventListener('scroll',sync,{passive:true});
 track.addEventListener('keydown',event=>{
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();
  move(event.key==='ArrowLeft'?-1:1);
 });
 sync();
 track.focus();
}
function skillDescription(side,hero,selected){
 if(side.locked)return `Paper Trap! Skills locked for ${side.locked} more round${side.locked===1?'':'s'}.`;
 if(selected)return SKILLS[selected].desc;
 if(hero)return SKILLS[HEROES[hero].skill].desc;
 return 'Choose one skill, or save your energy for later.';
}
function skillCards(side,hero,selected,attribute,busy=false){
 const special=HEROES[hero]?.skill??'special';
 const groups=[universal.filter(key=>key!=='mimic'),[special,'mimic']];
 return groups.map((group,index)=>`<div class="skill-row" role="group" aria-label="${index?'Special skill and Mimic':'Universal skills'}">${group.map(key=>{
  const card=SKILLS[key];
  const name=card?.name??'Hero skill';
  const cooldown=key==='mimic'?side.mimicCooldown??0:0;
  const detail=cooldown?`Ready in ${cooldown} round${cooldown===1?'':'s'}`:card?.desc??'Pick a hero to unlock its special ability.';
  const cost=card?`${card.cost} energy.`:'';
  const available=card&&eligible(side,hero,key);
  return `<button class="skill skill-card" type="button" ${attribute}="${key}" data-card="${key}" ${available?'':'data-muted-card'} title="${detail}" aria-label="${name}. ${cost} ${detail}" aria-pressed="${key===selected}" ${busy||!available?'disabled':''}>
   ${card?skillEnergy(card.cost):''}
   ${skillCardArtwork(key)}<strong>${name}</strong>
   ${cooldown?`<small class="skill-cooldown">${cooldown} round${cooldown===1?'':'s'} left</small>`:''}
  </button>`;
 }).join('')}</div>`).join('');
}
function showFighterEffect(target,key,label){
 const effect=document.createElement('div');
 effect.className='fighter-effect fighter-effect-'+key;
 effect.innerHTML=skillArtwork(key);
 const text=document.createElement('b');
 text.textContent=label;
 effect.append(text);
 $(target).append(effect);
}
function clearSkillCards(){
 const row=$('skill-reveal');
 row.classList.add('hidden');
 row.classList.remove('leaving');
 row.replaceChildren();
 for(const effect of root.querySelectorAll('.fighter-effect, .float-dmg'))effect.remove();
}
function dismissSkillCards(){
 $('skill-reveal').classList.add('leaving');
}
function revealSkillCards(result){
 const row=$('skill-reveal');
 row.innerHTML=[[result.ps,'player'],[result.es,'enemy']].map(([key,side])=>{
  if(!key)return '';
  return `<div class="clash-skill clash-skill-${side}">${skillCardArtwork(key)}<strong>${SKILLS[key].name}</strong></div>`;
 }).join('');
 row.classList.remove('hidden');
}
function rememberSkills(history,result){
 history.push({round:result.state.round,ps:result.ps,es:result.es});
 if(history.length>3)history.shift();
}
function renderSkillHistory(history,names=['Your','Rival']){
 for(const [id,key,name] of [['p-skill-history','ps',names[0]],['e-skill-history','es',names[1]]]){
  const list=$(id);
  list.setAttribute('aria-label',`${name} · last three rounds`);
  list.innerHTML=history.map(entry=>{
   const skill=SKILLS[entry[key]]?.name;
   return `<li aria-label="Round ${entry.round}: ${skill??'No skill'}"><span class="skill-history-round">R${entry.round}</span>${skill?skillCardArtwork(entry[key]):''}<span>${skill??'—'}</span></li>`;
  }).join('');
 }
}
function renderRoundImpact(result){
 if(result.winner!=='draw'){
  const pWon=result.winner==='player';
  const target=pWon?'e-fighter':'p-fighter';
  renderFighters(result.ph,result.eh,pWon||!result.damage?'happy':'hurt',!pWon||!result.damage?'happy':'hurt');
  $(pWon?'p-fighter':'e-fighter').classList.add(pWon?'attack-left':'attack-right');
  if(result.damage)$(target).classList.add('hit');
  floatDamage(target,result.damage?'−'+result.damage+' HP':'Immune');
  const hit=result.damageBreakdown;
  if(hit?.afterShield<hit?.beforeShield)$(target).classList.add('shield');
  const bonus=hit?.bonusDamage??0;
  const multiplier=(hit?.attackMultiplier??1)*(hit?.defenseMultiplier??1);
  if(result.damage&&(result.combo||multiplier>1||bonus)){
   const labels=[];
   if(result.combo)labels.push('Critical +10');
   if(bonus)labels.push('Double Slash +'+bonus);
   if(multiplier>1)labels.push('\u00d7'+multiplier+' damage');
   showFighterEffect(target,'impact',labels.join(' \u00b7 '));
  }
 }
 if(result.pHeal)showFighterEffect('p-fighter','heal',`+${result.pHeal} HP`);
 if(result.eHeal)showFighterEffect('e-fighter','heal',`+${result.eHeal} HP`);
}
const arena=$('battle-arena');
const arenaHome=document.createComment('battle arena');
arena.before(arenaHome);
function restoreArena(){
 if(arena.previousSibling!==arenaHome)arenaHome.after(arena);
}
function renderCupArena(slot,{score,names,shown,result,phase,message,history}){
 if(arena.parentElement!==slot)slot.append(arena);
 renderScore(score,names);
 setMsg(message);
 $('p-fighter').className=$('e-fighter').className='fighter';
 renderSkillHistory(history,names);
 clearSkillCards();
 renderFighters(...shown);
 if(phase==='reveal'&&(result.ps||result.es))revealSkillCards(result);
 if(phase==='impact'){
  if(result.ps==='shield')$('p-fighter').classList.add('shield');
  if(result.es==='shield')$('e-fighter').classList.add('shield');
  renderRoundImpact(result);
 }
}
async function animateRound(result){
 setClashClock(0);
 busy=true;
 const token=++serial;
 const hasSkills=Boolean(result.ps||result.es);
 renderControls();
 setMsg('Rock… paper…');
 renderFighters(selected,null);
 sound('pick');
 await wait(330);
 if(token!==serial)return;
 if(hasSkills){
  renderFighters(result.originalP??result.ph,result.originalE??result.eh);
  revealSkillCards(result);
  setMsg('Skills revealed!');
  await new Promise(resolve=>setTimeout(resolve,950));
  if(token!==serial)return;
  if(!reduced()){
   dismissSkillCards();
   await wait(160);
   if(token!==serial)return;
  }
  $('skill-reveal').classList.add('hidden');
 }
 renderFighters(result.ph,result.eh);
 setMsg('Clash!');
 if(result.ps)sound(result.ps);
 if(result.es&&result.es!==result.ps)sound(result.es);
 if(result.ps==='shield')$('p-fighter').classList.add('shield');
 if(result.es==='shield')$('e-fighter').classList.add('shield');
 await wait(300);
 if(token!==serial)return;
 const win=result.winner;
 let msg;
 if(win==='draw'){
  msg='It’s a tie!';
  sound('draw');
 }else{
  const pWon=win==='player';
  renderRoundImpact(result);
  msg=result.damage?pWon?(result.combo?'Triple trouble!':'Nice hit!'):'Ouch, little hero!':'Hit blocked!';
  sound(result.damage?pWon?'hit':'hurt':'shield');
  if((pWon?result.ps:result.es)==='trap')sound('trap');
 }
 if(win==='draw')renderRoundImpact(result);
 rememberSkills(duelSkillHistory,result);
 renderSkillHistory(duelSkillHistory);
 state=result.state;
 renderScore();
 setMsg(msg);
 if(hasSkills)await new Promise(resolve=>setTimeout(resolve,1250));
 else await wait(800);
 if(token!==serial)return;
 clearSkillCards();
 $('p-fighter').className=$('e-fighter').className='fighter';
 if(result.done){finish(win==='player',result.duel);return}
 if(!online){
  soloHistory.push({hero:result.originalP,winner:win});
  if(soloHistory.length>8)soloHistory.shift();
 }
 state.round++;
 if(online&&nextDeadline-performance.now()>CLASH_MS){
  await new Promise(resolve=>setTimeout(resolve,nextDeadline-performance.now()-CLASH_MS));
  if(token!==serial)return;
 }
 if(online)setClashClock(Math.max(1,nextDeadline-performance.now()));
 skill=null;
 selected=null;
 busy=false;
 rivalReady=false;
 commit();
 if(online)send({type:'status',round:state.round});
 renderScore();
 renderControls();
 renderFighters();
 const suddenDeath=state.round===DOUBLE_DAMAGE_ROUND;
 if(suddenDeath)sound('sudden-death');
 setMsg(suddenDeath?'Sudden death!':'Choose your tiny hero!');
}
function renderRematch(){
 const available=!rivalOffline&&socket?.readyState===1;
 const button=$('rematch-btn');
 button.disabled=!available||rematchRequested;
 button.classList.toggle('rematch-invite',available&&rivalRematch&&!rematchRequested);
 button.innerHTML=!available?'Rematch unavailable':rematchRequested?'Waiting for friend…':rivalRematch?`Accept rematch ${icon('check')}`:`Request rematch ${icon('rotate-ccw')}`;
 $('rival-offline')?.classList.toggle('hidden',!rivalOffline);
 $('rematch-status').textContent=!available?'':rematchRequested?'Request sent. Waiting for your friend.':rivalRematch?`${opponent} wants another duel!`:'';
}
function renderDuelSummary(summary){
 const players=summary.players;
 $('result-title').textContent='Duel complete';
 $('result-subtitle').textContent=`${summary.ranked?'Ranked':'Casual'} duel · ${state.round} rounds${summary.timeout?' · Time expired':''}`;
 $('duel-score').innerHTML=players.map((player,index)=>`<article class="duel-player ${player.won?'duel-winner':''}"><span class="duel-outcome">${summary.draw?'Draw':player.won?'Winner':'Runner-up'}</span>${mascot(player.avatar??'mystery')}<strong>${esc(player.name)}</strong><small>${index===0?'You':'Rival'}</small>${index===1?`<small id="rival-offline" class="duel-offline ${rivalOffline?'':'hidden'}" role="status">Offline</small>`:''}<b>${player.score}</b><span>Rounds won</span>${summary.ranked?`<span class="duel-points">+${player.points} ranked points</span>`:''}</article>`).join('');
}
let toastTimer;
function toast(message){
 const region=$('game-toast');
 clearTimeout(toastTimer);
 region.textContent=message;
 toastTimer=setTimeout(()=>{region.textContent='';},3200);
}
async function copyToClipboard(value,message){
 try{
  await navigator.clipboard.writeText(value);
  toast(message);
 }catch{toast('Could not copy. Try again.');}
}
async function shareDuel(){
 const button=$('share-result');
 if(!duelSummary||button.disabled)return;
 button.disabled=true;
 try{
  const canvas=await html2canvas($('result'),{
   backgroundColor:'#fff8ef',
   scale:2,
   logging:false,
   onclone:(_document,result)=>{result.style.animation='none';},
   ignoreElements:element=>element.tagName==='BUTTON'||element.id==='rematch-status'
  });
  const filename='tiny-clash-duel.png';
  if(native){
   const {Filesystem,Share}=window.Capacitor.Plugins;
   const {uri}=await Filesystem.writeFile({
    path:`${Date.now()}-${filename}`, directory:'CACHE', data:canvas.toDataURL('image/png').split(',')[1]
   });
   await Share.share({files:[uri],dialogTitle:'Share duel result'});
   return;
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('Could not create the screenshot.');
  const file=new File([blob],filename,{type:'image/png'});
  if(navigator.canShare?.({files:[file]})){
   try{
    await navigator.share({title:'Tiny Clash duel',files:[file]});
    return;
   }catch(error){
    if(error.name!=='NotAllowedError')throw error;
   }
  }
  const url=URL.createObjectURL(file);
  const download=document.createElement('a');
  download.href=url;
  download.download=filename;
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(error){
  if(error.name!=='AbortError'&&error.message!=='Share canceled')toast('Could not share the result. Try again.');
 }finally{
  button.disabled=false;
 }
}
function finish(won,summary){
 setClashClock(0);
 busy=false;
 duelSummary=online?summary:null;
 show('result');
 $('result').classList.toggle('friend-result',online);
 for(const id of ['rematch-btn','rematch-status'])$(id).classList.toggle('hidden',!online);
 for(const id of ['duel-score','share-result'])$(id).classList.toggle('hidden',!duelSummary);
 for(const id of ['result-art','result-stats'])$(id).classList.toggle('hidden',!!duelSummary);
 if(online)renderRematch();
 if(duelSummary)renderDuelSummary(duelSummary);
 else{$('result-art').innerHTML=mascot(lastHero,won?'happy':'sad');$('result-title').textContent=won?'You win!':'Oh, pebbles!';$('result-subtitle').textContent=won?'A little hero with a very big heart. Well played!':'Even tiny heroes need another try sometimes.';$('result-stats').innerHTML=[[state.round,'Total rounds'],[state.stats.won,'Rounds won'],[state.stats.damage,'Damage dealt'],[state.stats.skills,'Skills used']].map(([n,l])=>`<div class="stat"><strong>${n}</strong>${l}</div>`).join('');}
 try{const old=JSON.parse(localStorage.getItem('tc-stats')||'{"matches":0,"wins":0}');localStorage.setItem('tc-stats',JSON.stringify({matches:(old.matches||0)+1,wins:(old.wins||0)+(won?1:0)}))}catch{}
 if(!won)sound(summary?.draw?'draw':'lose');if(won){sound('win');if(!online&&!reduced())for(let i=0;i<22;i++){const n=document.createElement('i');n.className='confetti';n.style.cssText=`background:${['#f4c66a','#b6adcf','#f2a7a7','#8bc9a0'][i%4]};--x:${Math.round((Math.random()-.5)*380)}px;--y:${Math.round(50+Math.random()*300)}px;--r:${Math.round(Math.random()*540)}deg`; $('result-art').append(n)}}}
let duelInvites=[],invitedFriend='',multiplayerTab='friends';
function updateRoomButton(){
 const button=root.querySelector('[data-action=online]');
 const count=user?duelInvites.length:0;
 button.innerHTML=`${roomCode?'View room':'Play with a friend'} ${icon('users-round')}${!roomCode&&count?`<span class="online-invite-count" aria-label="${count} duel invitations">${count}</span>`:''}`;
}
function disconnect(){stopMatchSearch();setClashClock(0);finishing=false;matchId=null;online=false;rivalReady=false;roomCode='';roomWaiting=false;invitedFriend='';updateRoomButton();if(socket){const old=socket;socket=null;old.close()}$('room-indicator').classList.add('hidden');$('replay-btn').classList.remove('hidden');$('rematch-btn').classList.add('hidden');$('rematch-status').classList.add('hidden')}
function send(data){if(socket?.readyState===1)socket.send(JSON.stringify({...data,matchId}))}
function renderPendingRoom(){
 const details=invitedFriend?`<p>Invitation sent to <strong>${esc(invitedFriend)}</strong>.</p>`:
  `<p>Share this room code.</p><div class="room-code">${roomCode}</div><button class="secondary-btn" data-action="copy-room">${icon('copy')} Copy code</button>`;
 $('dialog-body').innerHTML=roomWaiting?`<h2 id="dialog-title">Waiting for a friend</h2>${details}<p id="room-message" role="status">Waiting for player 2…</p><button class="text-btn" data-action="leave-room">Leave room</button>`:
  '<h2 id="dialog-title">Connecting to room</h2><p id="room-message" role="status">Connecting…</p><button class="text-btn" data-action="leave-room">Cancel connection</button>';
}
let duelInviteAccount;
const shownDuelInvites=new Set();
async function refreshDuelInvites(){
 if(!user||!deployed())return;
 const account=user.id;
 try{
  const {invites}=await api('duel-invites');
  if(user?.id!==account)return;
  duelInvites=invites;
  updateRoomButton();
  if(duelInviteAccount!==account){
   duelInviteAccount=account;
   shownDuelInvites.clear();
  }
  for(const code of shownDuelInvites){
   if(!invites.some(invite=>invite.code===code))shownDuelInvites.delete(code);
  }
  if(dialog==='duel-invite'){
   const activeCode=$('dialog-body').querySelector('[data-action="accept-duel"]').dataset.code;
   if(!invites.some(invite=>invite.code===activeCode))close();
  }
  if(!dialog&&!socket&&(view==='menu'||view==='profile-screen')){
   const invite=invites.find(invite=>!shownDuelInvites.has(invite.code));
   if(invite){
    shownDuelInvites.add(invite.code);
    duelInviteTrigger=document.activeElement;
    dialog='duel-invite';
    $('dialog').classList.remove('hidden');
    $('dialog-body').innerHTML=`<h2 id="dialog-title">Duel invitation</h2><p><strong>${esc(invite.username)}</strong> invited you to a duel.</p>
    <button class="primary" data-action="accept-duel" data-code="${esc(invite.code)}">Accept duel ${icon('swords')}</button>
    <button class="text-btn" data-action="close">Later</button>`;
    root.querySelector('.modal .close').focus();
    return;
   }
  }
  const list=$('duel-invites');
  if(dialog!=='online'||!list)return;
  const html=invites.length?`<h3>Duel invitations</h3>${invites.map(invite=>`
   <div class="friend-row"><strong>${esc(invite.username)}</strong><button class="small-btn" data-action="accept-duel" data-code="${esc(invite.code)}">Accept ${icon('arrow-right')}</button></div>`).join('')}`:'';
  if(list.dataset.content!==html){list.innerHTML=html;list.dataset.content=html;}
 }catch{}
}
async function showDuelFriends(panel){
 if(!user){
  panel.innerHTML=`<p>Sign in to choose a friend and send a duel invitation.</p><button class="secondary-btn" data-action="login-form">Sign in</button>`;
  return;
 }
 panel.innerHTML='<div id="duel-invites" aria-live="polite"></div><div id="duel-friends"><p role="status">Loading friends…</p></div>';
 refreshDuelInvites();
 const list=$('duel-friends');
 try{
  const {players}=await api('friends');
  if(dialog!=='online'||!list.isConnected)return;
  const friends=players.filter(player=>player.following&&player.followsYou);
  list.innerHTML=friends.length?`<h3>Your friends</h3>${friends.map(friend=>`
   <div class="friend-row">${friendIdentity(friend,friend.online?'Online':'Offline')}
   <button class="small-btn" data-action="invite-duel" data-friend="${esc(friend.username)}" aria-label="Invite ${esc(friend.username)}">Invite ${icon('swords')}</button></div>`).join('')}`:
   profileEmpty('users-round','No mutual friends yet. Follow each other to send a duel invitation.');
 }catch(error){
  if(dialog==='online'&&list.isConnected)list.innerHTML=`<p role="status">${esc(error.message)}</p><button class="secondary-btn" data-action="multiplayer-friends">Try again</button>`;
 }
}
function multiplayer(tab=multiplayerTab){
 multiplayerTab=tab;
 dialog='online';
 $('dialog').classList.remove('hidden');
 if(socket){renderPendingRoom();return;}
 $('dialog-body').innerHTML=`<h2 id="dialog-title">Play together</h2>
 <nav class="profile-tabs multiplayer-tabs" aria-label="Multiplayer">
 <button data-action="multiplayer-friends" ${tab==='friends'?'aria-current="page"':''}>${icon('users-round')} Friends</button>
 <button data-action="multiplayer-room" ${tab==='room'?'aria-current="page"':''}>${icon('swords')} Room</button>
 </nav><section id="multiplayer-panel"></section><p id="room-message" role="status"></p>`;
 const panel=$('multiplayer-panel');
 if(tab==='friends'){showDuelFriends(panel);return;}
 panel.innerHTML=`<p>Create a private room or enter your friend's code.</p><p class="tiny-note">${user?'Signed in as '+esc(user.username):'Playing as Guest'} · Ranked when both players have accounts.</p>
 <button class="primary" data-action="create-room">Create room ${icon('users-round')}</button><div class="room-divider">or join a friend</div>
 <input id="join-code" class="room-input" maxlength="5" placeholder="ROOM CODE" autocomplete="off" aria-label="Room code"><button class="secondary-btn" data-action="join-room">Join room ${icon('arrow-right')}</button>`;
 if(!deployed())$('room-message').textContent='Online mode requires the Cloudflare Worker deployment.';
}
let matchSearchTimer;
function stopMatchSearch(){
 clearInterval(matchSearchTimer);
 $('match-search-art')?.classList.remove('is-searching');
}
function matchmaking(){
 disconnect();
 dialog='matchmaking';
 $('dialog').classList.remove('hidden');
 root.querySelector('.modal .close').focus();
 const body=$('dialog-body');
 if(!user){
  body.innerHTML='<h2 id="dialog-title">Play Online</h2><p>Sign in to find opponents with similar PTS.</p><button class="primary" data-action="login-form">Sign in</button>';
  return;
 }
 body.innerHTML=`<section class="match-search">
  <h2 id="dialog-title">Finding an opponent</h2>
  <div id="match-search-art" class="match-search-art" aria-hidden="true">
   <div class="match-search-mascot">${mascot('rock')}<span>${icon('search')}</span></div>
  </div>
  <p id="room-message" role="status">Searching for an online player with similar PTS…</p>
  <div class="match-search-time">${icon('clock')}<span>Wait time</span><strong id="match-search-time" role="timer" aria-label="Wait time">0:00</strong></div>
  <button class="secondary-btn" data-action="close">Cancel search</button>
 </section>`;
 if(!deployed()){$('room-message').textContent='Online server is not configured.';return;}
 const ws=connect('matchmaking');
 socket=ws;
 const started=performance.now(),timer=$('match-search-time');
 $('match-search-art').classList.add('is-searching');
 matchSearchTimer=setInterval(()=>{
  const seconds=Math.floor((performance.now()-started)/1000);
  timer.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
 },1000);
 ws.onmessage=event=>{
  if(socket!==ws)return;
  const match=JSON.parse(event.data);
  if(match.type==='matched')connectRoom(false,{matchedCode:match.code});
 };
 ws.onclose=()=>{
  if(socket!==ws)return;
  socket=null;
  stopMatchSearch();
  $('room-message').textContent='Search disconnected. Try again.';
  body.querySelector('[data-action=close]').outerHTML='<button class="primary" data-action="matchmaking">Search again</button>';
 };
}
function acceptDuel(code){
 if(dialog==='online'&&navigator.onLine){connectRoom(false,{joinCode:code});return;}
 enterOnline('Play with a friend',()=>{
  multiplayer('room');
  connectRoom(false,{joinCode:code});
 });
}
function connectRoom(create,{friend='',joinCode='',matchedCode=''}={}){
 if(!deployed()){$('room-message').textContent='Online server is not configured.';return}
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const code=matchedCode||(create?Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>alphabet[n&31]).join(''):(joinCode||$('join-code')?.value||'').trim().toUpperCase());
 if(!matchedCode&&!/^[A-HJ-NP-Z2-9]{5}$/.test(code)){$('room-message').textContent='Enter a valid 5-character room code.';return}
 if(dialog==='duel-invite'){
  duelInviteTrigger=null;
  dialog='online';
 }
 disconnect();
 roomCode=matchedCode?'':code;
 invitedFriend=friend;
 const params=new URLSearchParams({mode:create?'create':'join'});
 if(friend)params.set('friend',friend);
 const ws=connect(matchedCode?`matched-room/${code}`:`room/${code}?${params}`);
 socket=ws;updateRoomButton();if(!matchedCode)renderPendingRoom();else $('room-message').textContent='Opponent found. Connecting…';ws.onmessage=async e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.type==='waiting'){
 roomWaiting=true;
 if(dialog==='online')renderPendingRoom();
 }else if(m.type==='start'){online=true;roomWaiting=false;matchId=m.matchId;opponent=m.opponent;if(matchedCode)dialog=null;start(true,m.remaining);state=m.state;renderScore();renderControls();$('room-indicator').textContent=matchedCode?'Play Online':'Online · '+code;$('room-indicator').classList.remove('hidden');$('replay-btn').classList.add('hidden');setMsg('Choose your tiny hero!')}else if(m.type==='ready'&&m.round===state.round){rivalReady=m.ready;renderControls();if(!busy&&rivalReady)setMsg('Your rival is ready!')}else if(m.type==='rematch'&&m.matchId===matchId){const incoming=m.rival&&!rivalRematch&&!m.you;
 rivalRematch=m.rival;
 rematchRequested=m.you;
 if(view==='result'){
  renderRematch();
  if(incoming)sound('rematch');
 }
 }else if(m.type==='timeout'&&m.matchId===matchId&&view==='battle'){
 serial++;
 finishing=true;
 close();
 finish(m.duel.players[0].won,{...m.duel,timeout:true});
 }else if(m.type==='result'&&m.matchId===matchId&&m.result.state.round===state.round){finishing=m.result.done;nextDeadline=performance.now()+m.remaining;close();await animateRound(m.result)}else if(m.type==='error'){const msg=m.message;if(view==='battle'&&online){busy=false;renderControls();setMsg(msg)}else if(view==='result'&&online){rematchRequested=false;renderRematch();$('rematch-status').textContent=msg;}else if($('room-message'))$('room-message').textContent=msg}else if(m.type==='left'){if(!online)return;if(view==='result'||finishing){rivalOffline=true;renderRematch();}else{home();multiplayer();$('room-message').textContent='Your friend left the room.'}}};ws.onerror=()=>{if(socket===ws&&$('room-message'))$('room-message').textContent='Cannot connect. Check your connection and try again.'};ws.onclose=()=>{if(socket!==ws)return;socket=null;roomCode='';roomWaiting=false;invitedFriend='';updateRoomButton();if(dialog==='online'&&multiplayerTab==='friends')refreshDuelInvites();if(online&&(view==='result'||finishing)){rivalOffline=true;renderRematch();}if(online&&view!=='result'&&!finishing){home();multiplayer();$('room-message').textContent='Connection closed. Join or create a new room.'}else if(!online&&$('room-message')){if(matchedCode){$('room-message').textContent='Could not connect to the duel. Try again.';$('dialog-body').querySelector('[data-action=close]').outerHTML='<button class="primary" data-action="matchmaking">Search again</button>';}else if($('room-message').textContent==='Connecting…')$('room-message').textContent='Could not connect to room.';}};}
function click(e){const b=e.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;if(b.dataset.hero)return choose(b.dataset.hero);if(b.dataset.skill)return chooseSkill(b.dataset.skill);const mode=onlineModes[b.dataset.action];if(mode)return enterOnline(...mode);switch(b.dataset.action){case 'start':start();break;case 'retry-online':retryOnline?.();break;case 'view-follow-request':viewFollows();break;case 'dismiss-follow-popup':dismissFollowPopup();break;case 'rematch':if(online&&socket?.readyState===1&&view==='result'){rematchRequested=true;renderRematch();send({type:'rematch'});}break;case 'share-result':shareDuel();break;case 'settings':openSettings();break;case 'leaderboard':showLeaderboard();break;case 'login-form':authForm('login');break;case 'register-form':authForm('register');break;case 'delete-account':confirmAccountDeletion(b);break;case 'logout':confirmLogout(b);break;case 'confirm-logout':logout(b);break;case 'history-more':loadProfile(true);break;case 'profile':loadProfile();break;case 'edit-profile':editProfile();break;case 'friends':openFriends();break;case 'follow':changeFollow(b);break;case 'multiplayer-friends':multiplayer('friends');break;case 'multiplayer-room':multiplayer('room');break;case 'invite-duel':connectRoom(true,{friend:b.dataset.friend});break;case 'accept-duel':acceptDuel(b.dataset.code);break;case 'create-room':connectRoom(true);break;case 'join-room':connectRoom(false);break;case 'copy-room':copyToClipboard(roomCode,'Room code copied!');break;case 'home':home();break;case 'confirm-cup-cancel':if(dialog==='cancel-tournament'){close();tournament.cancel();}break;case 'tournament-back':if(!tournament.back())home();break;case 'leave-duel':open('leave-duel');break;case 'help':openGuide(b);break;case 'pause':if(!busy){open('pause')};break;case 'leave-room':disconnect();multiplayer();break;case 'close':close();break;case 'sound':muted=!muted;try{localStorage.setItem('tc-muted',String(muted))}catch{}soundUI();sound('pick');break;case 'clash':clash();break;}}
function key(e){if(e.key==='Escape'&&dialog){close();return}if(dialog||view!=='battle'||busy||e.ctrlKey||e.metaKey||e.altKey)return;if(['1','2','3'].includes(e.key)){e.preventDefault();choose(heroes[Number(e.key)-1])}else if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();clash()}}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,body){if(!deployed())throw Error('Accounts and rankings require the Cloudflare deployment.');const res=await request(path,{method:body===undefined?'GET':'POST',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});let data;try{data=await res.json()}catch{throw Error('Cloudflare API unavailable.')}if(!res.ok)throw Error(data.error||'Something went wrong.');return data;}
function updateAccount(){
 const button=$('account-chip');
 $('account-name').textContent=user?.username??'Guest';
 $('account-avatar').innerHTML=user?mascot(user.avatar??'rock'):icon('user-round');
 if(followAccount!==user?.id){
  followAccount=user?.id;
  shownFollows.clear();
  pendingFollowCount=0;
  dismissFollowPopup();
  if(user){refreshPendingFollows();registerAndroidPush();}
 }
 updateFollowIndicator();
 if(user)button.removeAttribute('aria-haspopup');
 else button.setAttribute('aria-haspopup','dialog');
}
function accountBody(){return $(dialog==='account'?'dialog-body':'profile-body');}
function accountDialog(html,modal=!user){
 accountEpoch++;
 if(!modal){
  close();
  show('profile-screen');
  accountBody().innerHTML=html;
 }else{
  dialog='account';
  accountBody().innerHTML=html.replace('id="profile-title"','id="dialog-title"');
  $('dialog').classList.remove('hidden');
  root.querySelector('.modal .close').focus();
 }
 return accountEpoch;
}
function current(epoch){return (dialog==='account'||view==='profile-screen')&&epoch===accountEpoch;}
function showAccount(){if(user)return loadProfile();authForm('login');}
function authForm(mode){
 const register=mode==='register',login=mode==='login';
 const title=login?'Sign in':'Create account';
 const email='<label>Email<input type="email" name="email" maxlength="254" required autocomplete="email"></label>';
 const username=register
  ?'<label>Username<input name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" autocomplete="username"></label>'
  :'<label>Username or email<input name="username" required maxlength="254" autocomplete="username"></label>';
 const password=`<label>Password<input name="password" type="password" minlength="6" maxlength="128" required autocomplete="${login?'current-password':'new-password'}"></label>`;
 const epoch=accountDialog(`<div class="eyebrow">TINY DUEL CLUB</div><h2 id="profile-title">${title}</h2>
 <form class="account-form" id="auth-form">
 ${register?email:''}${username}${password}
 <button type="submit" class="primary">${title}</button>
 <p id="auth-message" role="status" class="tiny-note"></p></form>
 <button class="secondary-btn" data-action="${login?'register-form':'login-form'}">${login?'Create account':'Back to sign in'}</button>
`,true);
 $('auth-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(accountBusy)return;
  accountBusy=true;
  const form=event.currentTarget,button=form.querySelector('button');
  button.disabled=true;
  try{
   const values=Object.fromEntries(new FormData(form));
   const data=await api('auth/'+mode,values);
   user=data.user;
   updateAccount();
   reportPresence();
   if(current(epoch))loadProfile();
  }catch(error){
   if(current(epoch))$('auth-message').textContent=error.message;
  }finally{
   accountBusy=false;
   button.disabled=false;
  }
 });
}
function confirmAccountDeletion(trigger){
 if(!user||accountBusy)return;
 signOutTrigger=trigger;
 dialog='delete-account';
 $('dialog-body').innerHTML=`<h2 id="dialog-title">Delete account?</h2>
 <p>Your profile, ranked points, friendships and invitations will be permanently removed. Shared results may remain with your account name removed.</p>
 <form class="account-form" id="delete-account-form">
 <label>Password<input name="password" type="password" required maxlength="128" autocomplete="current-password"></label>
 <button class="primary" type="submit">Delete account permanently</button>
 <button class="secondary-btn" type="button" data-action="close">Cancel</button>
 <p class="tiny-note" role="status"></p></form>`;
 $('dialog').classList.remove('hidden');
 const form=$('delete-account-form');
 form.elements.password.focus();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(accountBusy)return;
  accountBusy=true;
  const button=form.querySelector('[type=submit]');
  button.disabled=true;
  try{
   await api('auth/delete',{password:form.elements.password.value});
   accountEpoch++;
   user=null;
   profileCursor=null;
   $('profile-body').replaceChildren();
   duelInvites=[];
   updateAccount();
   updateRoomButton();
   home();
   $('account-chip').focus();
   toast('Account deleted.');
  }catch(error){
   form.querySelector('[role=status]').textContent=error.message;
  }finally{
   form.reset();
   accountBusy=false;
   button.disabled=false;
  }
 });
}
function confirmLogout(trigger){
 if(!user||accountBusy)return;
 signOutTrigger=trigger;
 dialog='signout';
 $('dialog-body').innerHTML=`<h2 id="dialog-title">Sign out?</h2><p>You’ll need to sign in again to access your profile.</p>
 <button class="primary" data-action="confirm-logout">${icon('log-out')} Sign out</button>
 <button class="secondary-btn" data-action="close" id="cancel-signout">Cancel</button>
 <p id="signout-error" class="tiny-note" role="status"></p>`;
 $('dialog').classList.remove('hidden');
 $('cancel-signout').focus();
}
async function logout(button){
 if(accountBusy||dialog!=='signout')return;
 accountBusy=true;
 button.disabled=true;
 try{
  await api('auth/logout',{});
  user=null;
  updateAccount();
  duelInvites=[];
  updateRoomButton();
  close();
  if(view==='profile-screen'){show('menu');showAccount();}
 }catch(error){
  if(dialog==='signout')$('signout-error').textContent=error.message;
 }finally{
  accountBusy=false;
  button.disabled=false;
 }
}
function profileEmpty(symbol,message){
 return `<p class="profile-empty">${icon(symbol)} <span>${message}</span></p>`;
}
function historyRows(rows){return rows.map(r=>`<div class="history-row"><span class="match-outcome ${r.won?'won':'lost'}">${r.drawn?'DRAW':r.won?'WIN':'LOSS'}</span><div><strong>vs. ${esc(r.opponent)}</strong><small>${new Date(r.ended_at).toLocaleDateString()} · ${r.rounds} rounds · ${r.ranked?'Ranked':'Casual'}</small></div><span>${r.damage} dmg</span></div>`).join('')}
function editProfile(){
 if(!user||accountBusy||view!=='profile-screen')return;
 dialog='edit-profile';
 const avatar=user.avatar??'rock';
 $('dialog-body').innerHTML=`<h2 id="dialog-title">Edit profile</h2>
 <form id="profile-edit-form" class="account-form">
  <label>Username<input name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" value="${esc(user.username)}" autocomplete="username"></label>
  <fieldset class="avatar-fieldset"><legend>Avatar</legend><div class="avatar-options">
   ${['rock','scissors','paper'].map(hero=>`<label class="choice" style="--tint:${HEROES[hero].tint}">
    <input type="radio" name="avatar" value="${hero}" ${hero===avatar?'checked':''}>
    ${mascot(hero)}<strong>${HEROES[hero].type}</strong>
   </label>`).join('')}
  </div></fieldset>
  <button class="primary" type="submit">Save changes</button>
  <p id="profile-edit-error" role="status" class="tiny-note"></p>
 </form>`;
 $('dialog').classList.remove('hidden');
 const form=$('profile-edit-form');
 form.elements.username.focus();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(accountBusy||dialog!=='edit-profile')return;
  accountBusy=true;
  const submit=form.querySelector('[type=submit]');
  submit.disabled=true;
  try{
   const result=await api('profile',Object.fromEntries(new FormData(form)));
   user=result.user;
   updateAccount();
   if(view==='profile-screen'){
    $('profile-title').textContent=user.username;
    $('profile-avatar').innerHTML=mascot(user.avatar);
   }
   if(dialog==='edit-profile')close();
   toast('Profile updated.');
  }catch(error){
   if(dialog==='edit-profile')$('profile-edit-error').textContent=error.message;
  }finally{
   accountBusy=false;
   submit.disabled=false;
  }
 });
}
function profileLayout(tab){
 return accountDialog(`<div class="profile-banner"><div class="profile-mascot" id="profile-avatar">${mascot(user.avatar??'rock')}</div><div class="profile-identity">
 <h2 id="profile-title">${esc(user.username)}</h2><p id="profile-member" class="tiny-note"></p>
 </div><button class="icon-btn profile-edit" type="button" id="edit-profile" data-action="edit-profile" aria-label="Edit profile" title="Edit profile" aria-haspopup="dialog">${icon('pencil')}</button></div>
 <nav class="profile-tabs" aria-label="Profile">
 <button data-action="profile" ${tab==='summary'?'aria-current="page"':''}>${icon('chart-no-axes-column')} Summary</button>
 <button data-action="friends" ${tab==='friends'?'aria-current="page"':''}>${icon('users-round')} Friends</button>
 <button data-action="leaderboard" ${tab==='leaderboard'?'aria-current="page"':''}>${icon('trophy')} Leaderboard</button>
 </nav><div id="profile-panel" class="profile-panel"></div>`);
}
async function loadProfile(more=false){
 if(!user)return showAccount();
 const epoch=more?accountEpoch:profileLayout('summary');
 const panel=$('profile-panel');
 if(!more)panel.innerHTML='<p role="status">Loading profile…</p>';
 if(more&&!profileCursor)return;
 const btn=$('history-more');
 if(btn)btn.disabled=true;
 try{
  const data=await api('profile'+(more?'?before='+encodeURIComponent(profileCursor):''));
  if(!current(epoch))return;
  profileCursor=data.next;
  if(more){
   $('history-list').insertAdjacentHTML('beforeend',historyRows(data.history));
   btn.classList.toggle('hidden',!profileCursor);
   btn.disabled=false;
   return;
  }
  const p=data.profile,rate=p.played?Math.round(100*p.wins/p.played):0;
  if(!user.avatar){user.avatar=p.avatar;updateAccount();}
  $('profile-avatar').innerHTML=mascot(user.avatar??'rock');
  $('profile-member').textContent='Member since '+new Date(p.created_at).toLocaleDateString();
  const stats=[['Duels',p.played],['Wins',p.wins],['Win rate',rate+'%'],['Ranked points',p.points]];
  panel.innerHTML=`<div class="profile-stats">${stats.map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong>${label==='Win rate'?`<meter min="0" max="100" value="${rate}" aria-label="Win rate"></meter>`:''}</div>`).join('')}</div>
  <section class="profile-history"><h3>Match history</h3><div id="history-list" class="history-list">${data.history.length?historyRows(data.history):profileEmpty('swords','No completed online duels yet.')}</div>
  <button id="history-more" class="secondary-btn ${profileCursor?'':'hidden'}" data-action="history-more">More matches</button></section>
  <div class="profile-actions"><button class="text-btn delete-account-action" data-action="delete-account">Delete account</button><button class="text-btn" data-action="logout">${icon('log-out')} Sign out</button></div>
  <p id="account-message" role="status" class="tiny-note"></p>`;
 }catch(error){
  if(!current(epoch))return;
  if(btn){btn.disabled=false;$('account-message').textContent=error.message;}
  else panel.innerHTML=`<p role="status">${esc(error.message)}</p><button class="secondary-btn" data-action="profile">Try again</button><button class="text-btn" data-action="logout">${icon('log-out')} Sign out</button><p id="account-message" role="status"></p>`;
 }
}
let friendQuery='',friendRequest=0;
function friendIdentity(player,relation){
 return `<div class="friend-identity"><span class="friend-avatar">${mascot(player.avatar??'rock')}</span><div><strong>${esc(player.username)}</strong><small>${player.points??0} PTS</small>${relation?`<small class="${player.online?'friend-online':''}">${relation}</small>`:''}</div></div>`;
}
function friendRows(players){
 return players.map(player=>{
  const mutual=player.following&&player.followsYou;
  const pending=player.followsYou&&!player.following;
  const relation=mutual?(player.online?'Online':'Offline'):player.following?'Following':pending?'Follow request':'';
  const username=esc(player.username);
  if(pending)return `<div class="friend-row">${friendIdentity(player,relation)}
   <div class="friend-request-actions">
    <button class="small-btn" data-action="follow" data-username="${username}" data-response="accept" aria-label="Accept request from ${username}">Accept</button>
    <button class="small-btn" data-action="follow" data-username="${username}" data-response="decline" aria-label="Decline request from ${username}">Decline</button>
   </div></div>`;
  return `<div class="friend-row">${friendIdentity(player,relation)}
  <button class="small-btn" data-action="follow" data-username="${username}" data-follow="${!player.following}" aria-label="${player.following?'Unfollow':'Follow'} ${username}">${icon(player.following?'user-round-minus':'user-round-plus')} ${player.following?'Unfollow':'Follow'}</button></div>`;
 }).join('');
}
let followAccount,pendingFollowCount=0,followPopupTimer,followPopupSender,followPoll,notificationTarget;
const shownFollows=new Set();
const pushHandles=[];
let pushListeners,pushRegistration,deviceToken,disposed=false;
function updateFollowIndicator(){
 const button=$('account-chip');
 button.classList.toggle('has-follow-request',pendingFollowCount>0);
 button.setAttribute('aria-label',user?'Profile: '+user.username+(pendingFollowCount?', pending friend requests':''):'Guest');
}
function dismissFollowPopup(){
 clearTimeout(followPopupTimer);
 followPopupSender=null;
 $('follow-popup').classList.add('hidden');
}
function viewFollows(){
 dismissFollowPopup();
 if(view==='menu'||view==='profile-screen')enterOnline('Friends',openFriends);
}
async function refreshPendingFollows(force=false){
 if(!user||!deployed()||document.visibilityState!=='visible')return;
 const account=user.id;
 if(!force&&followPoll?.account===account)return followPoll.promise;
 const poll={account};
 followPoll=poll;
 poll.promise=api('friends?pending=1').then(({players})=>{
  if(disposed||user?.id!==account||followPoll!==poll)return;
  const pending=players.filter(player=>player.followsYou&&!player.following);
  pendingFollowCount=pending.length;
  updateFollowIndicator();
  const names=new Set(pending.map(player=>player.username));
  for(const name of shownFollows)if(!names.has(name))shownFollows.delete(name);
  if(followPopupSender&&!names.has(followPopupSender))dismissFollowPopup();
  if(view!=='menu'&&view!=='profile-screen')return;
  const unseen=pending.filter(player=>!shownFollows.has(player.username));
  if(!unseen.length)return;
  unseen.forEach(player=>shownFollows.add(player.username));
  dismissFollowPopup();
  followPopupSender=unseen[0].username;
  $('follow-popup-message').textContent=unseen.length===1?followPopupSender+' followed you.':unseen.length+' players followed you.';
  $('follow-popup').classList.remove('hidden');
  followPopupTimer=setTimeout(dismissFollowPopup,7000);
 }).catch(()=>{}).finally(()=>{if(followPoll===poll)followPoll=null;});
 return poll.promise;
}
function openNotification(){
 if(!user||!notificationTarget)return;
 const {recipient,kind}=notificationTarget;
 notificationTarget=null;
 if(recipient!==user.id||!['menu','profile-screen'].includes(view))return;
 if(kind==='follow')viewFollows();
 if(kind==='duel')enterOnline(...onlineModes.online);
}
async function registerAndroidPush(){
 const push=window.Capacitor?.Plugins?.PushNotifications;
 if(!native||!androidPush||!push||!user||!deployed()||disposed)return;
 const account=user.id;
 try{
  pushListeners??=Promise.all([
   push.addListener('registration',({value})=>{
    deviceToken=value;
    if(user&&!disposed)api('push-device',{token:value}).catch(()=>{});
   }),
   push.addListener('pushNotificationReceived',event=>{
    if(event.data?.recipient!==user?.id)return;
    if(event.data.kind==='follow')refreshPendingFollows();
    if(event.data.kind==='duel')refreshDuelInvites();
   }),
   push.addListener('pushNotificationActionPerformed',event=>{
    notificationTarget=event.notification.data;
    openNotification();
   }),
  ]).then(handles=>{
   if(disposed)handles.forEach(handle=>handle.remove());
   else pushHandles.push(...handles);
  });
  await pushListeners;
  openNotification();
  if(user?.id!==account||disposed)return;
  if(deviceToken){await api('push-device',{token:deviceToken});return;}
  pushRegistration??=(async()=>{
   let {receive}=await push.checkPermissions();
   if(receive==='prompt')({receive}=await push.requestPermissions());
   if(receive==='granted'&&user&&!disposed)await push.register();
  })().finally(()=>{pushRegistration=null;});
  await pushRegistration;
 }catch{}
}
async function refreshFriends(){
 const list=$('friends-list');
 if(view!=='profile-screen'||!list)return;
 const epoch=accountEpoch,attempt=++friendRequest,query=friendQuery;
 try{
  const requests=[api('friends')];
  if(query)requests.push(api('friends?username='+encodeURIComponent(query)));
  const [connections,search]=await Promise.all(requests);
  if(!current(epoch)||attempt!==friendRequest)return;
  const items=friendRows(connections.players)||profileEmpty('users-round','No connections yet. Find a player by username to get started.');
  if(list.innerHTML!==items.trim())list.innerHTML=items;
  const results=$('friend-results');
  const found=!search?'':friendRows(search.players)||profileEmpty('search','No player found.');
  if(results.innerHTML!==found.trim())results.innerHTML=found;
  $('friend-message').textContent='';
 }catch(error){
  if(current(epoch)&&attempt===friendRequest)$('friend-message').textContent=error.message;
 }
}
function openFriends(){
 if(!user)return showAccount();
 profileLayout('friends');
 friendQuery='';
 $('profile-panel').innerHTML=`<form id="friend-search" class="friend-search"><label for="friend-username">Find a player</label><div><input id="friend-username" name="username" placeholder="Username" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" required><button class="small-btn" type="submit">${icon('search')} Search</button></div></form>
 <div id="friend-results" aria-live="polite"></div><section class="profile-history friend-connections"><h3>${icon('users-round')} Connections</h3><p class="tiny-note">Follow each other to see online status.</p><div id="friends-list"></div></section><p id="friend-message" class="tiny-note" role="status"></p>`;
 $('friend-search').addEventListener('submit',event=>{
  event.preventDefault();
  friendQuery=$('friend-username').value.trim();
  refreshFriends();
 });
 refreshFriends();
}
async function changeFollow(button){
 const epoch=accountEpoch,actor=user?.id;
 const {username,response,follow}=button.dataset;
 const buttons=button.closest('.friend-row').querySelectorAll('button');
 buttons.forEach(item=>{item.disabled=true;});
 try{
  if(response)await api('friends/respond',{username,accept:response==='accept'});
  else await api('friends/follow',{username,follow:follow==='true'});
  if(user?.id===actor)await Promise.all([current(epoch)&&refreshFriends(),refreshPendingFollows(true)]);
 }catch(error){
  if(current(epoch)&&$('friend-message'))$('friend-message').textContent=error.message;
 }finally{buttons.forEach(item=>{item.disabled=false;});}
}
function reportPresence(){
 if(user&&document.visibilityState==='visible')api('presence',{}).catch(()=>{});
}
function refreshSocial(){
 if(document.visibilityState!=='visible')return;
 reportPresence();
 refreshPendingFollows();
 refreshFriends();
 checkDuelInvites();
}
function checkDuelInvites(){
 if(document.visibilityState==='visible'&&!socket&&(view==='menu'||view==='profile-screen'))refreshDuelInvites();
}
const socialTimer=setInterval(refreshSocial,30000);
const inviteTimer=setInterval(checkDuelInvites,8000);
document.addEventListener('visibilitychange',refreshSocial);
async function showLeaderboard(){
 if(!user)return showAccount();
 const epoch=profileLayout('leaderboard');
 const panel=$('profile-panel');
 panel.innerHTML='<h3>Global leaderboard</h3><p role="status">Loading leaderboard…</p>';
 try{
  const {players}=await api('leaderboard');
  if(!current(epoch))return;
  panel.innerHTML=`<h3>Global leaderboard</h3><p class="tiny-note">Top 100 · 1 point per ranked win</p>
  <div class="history-list">${players.length?players.map((p,i)=>`<div class="leader-row ${user.username===p.username?'my-rank':''}"><span class="rank ${i<3?'podium':''}">${i+1}</span><div><strong>${esc(p.username)}</strong><small>${p.wins} wins / ${p.played} ranked</small></div><strong>${p.points} <small>pts</small></strong></div>`).join(''):profileEmpty('trophy','No ranked players yet.')}</div>`;
 }catch(error){
  if(current(epoch))panel.innerHTML=`<h3>Global leaderboard</h3><p role="status">${esc(error.message)}</p><button class="secondary-btn" data-action="leaderboard">Try again</button>`;
 }
}
const tournament=initTournament(root,{show,mascot,sound,esc,renderCupArena,restoreArena,dismissSkillCards,request,openSocket:connect,deployed,apiOrigin,icon,skillCards,skillDescription,rememberSkills,api,signedIn:()=>Boolean(user),toast,copyToClipboard,confirmCancel:()=>open('cancel-tournament'),closeCancel:()=>{if(dialog==='cancel-tournament')close();}});
let sessionRequest;
function loadSession(){
 if(!deployed()||!navigator.onLine)return;
 sessionRequest??=api('me').then(d=>{
  if(!accountBusy&&!user){user=d.user;updateAccount();reportPresence();refreshDuelInvites();}
 }).catch(()=>{}).finally(()=>{sessionRequest=null;});
 return sessionRequest;
}
loadSession();
function reconnectAccount(){
 loadSession();
 registerAndroidPush();
}
window.addEventListener('online',reconnectAccount);
if(native)window.tinyClashBack=nativeBack;
$('hero-mascots').innerHTML=['paper','rock','scissors'].map(h=>mascot(h)).join('');soundUI();root.addEventListener('click',click);document.addEventListener('keydown',key);return()=>{disposed=true;dismissFollowPopup();pushHandles.forEach(handle=>handle.remove());window.removeEventListener('online',reconnectAccount);if(native&&window.tinyClashBack===nativeBack)delete window.tinyClashBack;clearInterval(socialTimer);clearInterval(inviteTimer);document.removeEventListener('visibilitychange',refreshSocial);tournament.destroy();disconnect();serial++;root.removeEventListener('click',click);document.removeEventListener('keydown',key)}}

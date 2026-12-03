import { HEROES, SKILLS, heroes, universal, newGame, eligible, enemyMove, resolveRound, DOUBLE_DAMAGE_ROUND } from './engine.js';
import {initTournament} from './tournament.js';
export { HEROES, SKILLS, newGame, eligible, enemyMove, resolveRound } from './engine.js';
const outline='#403a36';
function face(x,y,mood='happy',scale=1){const eyes=mood==='hurt'?`<path d="M-15 -4l7 4-7 4M15 -4l-7 4 7 4" fill="none" stroke="${outline}" stroke-width="2.8" stroke-linecap="round"/>`:`<ellipse class="eye" cx="-12" cy="0" rx="3.6" ry="5.2" fill="${outline}"/><ellipse class="eye" cx="12" cy="0" rx="3.6" ry="5.2" fill="${outline}"/><circle cx="-11" cy="-1.8" r="1.15" fill="white"/><circle cx="13" cy="-1.8" r="1.15" fill="white"/>`;const mouth=mood==='hurt'?'<path d="M-4 12Q0 7 4 12"/>':mood==='sad'?'<path d="M-5 12Q0 6 5 12"/>':'<path d="M-5 9Q0 15 5 9"/>';return `<g transform="translate(${x} ${y}) scale(${scale})">${eyes}<ellipse cx="-22" cy="8" rx="6" ry="3.2" fill="#e99d9e" opacity=".8"/><ellipse cx="22" cy="8" rx="6" ry="3.2" fill="#e99d9e" opacity=".8"/><g fill="none" stroke="${outline}" stroke-width="2.3" stroke-linecap="round">${mouth}</g></g>`}
export function mascot(hero,mood='happy'){let body='';if(hero==='rock')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M39 100l-3 9m46-9 4 9M29 75q-13 6-10 14m74-16q13 5 9 13" fill="none"/><path d="M20 74Q14 56 31 38L47 23Q61 17 77 26L96 42Q109 61 103 82Q100 98 80 101L42 101Q22 98 20 74Z" fill="#b6adcf"/><path d="M26 57L43 37Q51 29 64 29" fill="none" stroke="#ded8ef" stroke-width="7"/><path d="M87 43l8 11" fill="none" stroke="#9b90b5" stroke-width="4"/></g>${face(61,65,mood)}`;
else if(hero==='paper')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"><path d="M41 100l-2 9m40-9 3 9M29 69q-12 2-11 12m76-12q12 3 10 12" fill="none"/><path d="M30 27Q30 22 37 22H72L93 43V95Q93 102 86 102H37Q30 102 30 95Z" fill="#f5dda4"/><path d="M72 22v17q0 5 5 5h16" fill="#fff0c7"/><path d="M39 33v20" stroke="#fff4d5" stroke-width="5"/><path d="M43 86h18m-18 6h10" stroke="#c7ab70" stroke-width="2" opacity=".7"/></g>${face(61,63,mood,.9)}`;
else if(hero==='scissors')body=`<g stroke="${outline}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M43 99l-4 10m41-10 4 10" fill="none"/><path d="M52 65 26 15q-3-6 4-4l39 40 12 15Z" fill="#cedce0"/><path d="M70 65 96 15q3-6-4-4L53 51 41 65Z" fill="#e1ebee"/><path d="M31 17l20 30m40-30L71 47" stroke="#f9ffff" stroke-width="3"/><path d="M42 60Q22 60 22 81t19 21q20 0 20-21T42 60ZM80 60Q60 60 60 81t20 21q20 0 20-21T80 60Z" fill="#f2a7a7"/><circle cx="41" cy="81" r="10" fill="#fff6ea"/><circle cx="81" cy="81" r="10" fill="#fff6ea"/><circle cx="61" cy="57" r="6.5" fill="#e9c47b"/></g>${face(61,40,mood,.63)}`;
else body=`<g stroke="#b1a28b" stroke-width="2" stroke-dasharray="5 5"><path d="M24 79Q16 51 36 31Q61 13 86 32Q105 50 100 80Q95 102 61 102Q29 102 24 79Z" fill="#e7decc"/></g><text x="61" y="77" text-anchor="middle" font-size="43" font-weight="900" fill="#b1a28b">?</text>`;
return `<svg class="mascot ${hero==='mystery'?'mystery':''}" viewBox="0 0 122 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="61" cy="112" rx="38" ry="5" fill="#4f4130" opacity=".10"/>${body}</svg>`}
export function initGame(root){const $=id=>root.querySelector('#'+id);const all=q=>root.querySelectorAll(q);let state=newGame(),selected=null,skill=null,committed=null,busy=false,view='menu',serial=0,dialog=null,lastHero='rock',audio=null,audioOutput=null,online=false,socket=null,roomCode='',roomWaiting=false,rivalReady=false,finishing=false,matchId=null,opponent='Guest',rivalRematch=false,rematchRequested=false,duelSummary=null,user=null,accountBusy=false,accountEpoch=0,profileCursor=null;const soloHistory=[];let muted=false;try{muted=localStorage.getItem('tc-muted')==='true'}catch{};const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;const wait=ms=>new Promise(r=>setTimeout(r,reduced()?Math.min(ms,40):ms));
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
function soundUI(){const b=root.querySelector('[data-action=sound]');b.textContent=muted?'♪̸':'♪';b.setAttribute('aria-pressed',String(!muted));b.title=muted?'Sound off':'Sound on'}
function show(name){view=name;$('account-chip').disabled=name==='battle'||(name==='result'&&online);['menu','battle','result','tournament'].forEach(id=>$(id).classList.toggle('hidden',id!==name))}
function close(){dialog=null;$('dialog').classList.add('hidden')}
function open(type){dialog=type;$('dialog').classList.remove('hidden');$('dialog-body').innerHTML=type==='help'?`<h2 id="dialog-title">How to play</h2><p>Three little heroes. One clever duel.</p><ul><li>Rock beats Scissors, Scissors beats Paper, and Paper beats Rock.</li><li>Win a round to deal 20 damage. Both fighters start at 100 HP.</li><li>Gain 1 energy each round (maximum 5). Pick one special or universal skill before clashing.</li><li>In solo battles, the rival starts with 1 energy and gains 1 bonus energy at the start of every third round.</li><li>Three wins in a row add 10 damage. From round 11, base damage doubles.</li><li>First to reach zero HP loses.</li></ul><button class="primary" data-action="close">Got it!</button>`:`<h2 id="dialog-title">A little breather.</h2><p>Your tiny heroes can wait a moment.</p><button class="primary" data-action="close">Resume duel</button><button class="text-btn" data-action="home">Leave to main menu</button>`;root.querySelector('.modal .close').focus()}
function commit(){committed=online?null:enemyMove(state,Math.random,soloHistory)}
function setMsg(a,b){$('battle-message').textContent=a;$('battle-detail').textContent=b}
function renderScore(score=state,names=['YOU','RIVAL']){
 $('p-score-name').textContent=names[0];
 $('e-score-name').textContent=names[1];for(const [prefix,s] of [['p',score.player],['e',score.enemy]]){$(prefix+'-health').style.width=s.hp+'%';$(prefix+'-health-text').textContent=s.hp+'/100';$(prefix+'-energy').innerHTML=Array.from({length:5},(_,i)=>`<i class="${i<s.energy?'on':''}"></i>`).join('');$(prefix+'-energy').setAttribute('aria-label',`${s.energy} of 5 energy`)}$('round-number').textContent=String(score.round).padStart(2,'0');$('energy-label').textContent=score.player.energy+' / 5 energy';const suddenDeath=score.round>=DOUBLE_DAMAGE_ROUND;$('battle-arena').classList.toggle('sudden-death',suddenDeath);$('damage-multiplier').classList.toggle('hidden',!suddenDeath);let tags=[];if(score.player.locked)tags.push(names[0]+' skills locked');if(score.enemy.locked)tags.push(names[1]+' skills locked');if(score.player.streak)tags.push(names[0]+' streak: '+score.player.streak+'/3');$('status-row').innerHTML=tags.map(t=>`<span>${t}</span>`).join('')}
function renderFighters(ph=selected,eh=null,pm='happy',em='happy'){$('p-fighter').innerHTML=mascot(ph||'mystery',pm);$('e-fighter').innerHTML=mascot(eh||'mystery',em)}
function renderControls(){$('choices').innerHTML=heroes.map((h,i)=>`<button class="choice ${h===selected?'selected':''}" style="--tint:${HEROES[h].tint}" data-hero="${h}" aria-pressed="${h===selected}" ${busy?'disabled':''}>${mascot(h)}<div><strong>${HEROES[h].name}</strong><small>${HEROES[h].type} · ${i+1}</small></div></button>`).join('');const options=[selected?HEROES[selected].skill:'special',...universal];$('skills').innerHTML=options.map(k=>{const sk=SKILLS[k]||{name:'Hero skill',icon:'✦',cost:0,desc:'Pick a hero to unlock its special ability.'};const cooldown=k==='mimic'?state.player.mimicCooldown:0;const ready=cooldown?`Ready in ${cooldown} round${cooldown===1?'':'s'}`:'';const disabled=busy||k==='special'||!eligible(state.player,selected,k);return `<button class="skill ${skill===k?'selected':''}" data-skill="${k}" title="${ready||sk.desc}" aria-label="${sk.name}, ${sk.cost||'no'} energy. ${ready||sk.desc}" aria-pressed="${skill===k}" ${disabled?'disabled':''}><span class="skill-icon">${sk.icon}</span><strong>${sk.name}</strong><small>${ready||(k==='special'?'—':'ϟ '+sk.cost)}</small></button>`}).join('');$('skill-detail').textContent=skill?SKILLS[skill].desc:state.player.locked?`Paper Trap! Skills locked for ${Number(state.player.locked)} more round${Number(state.player.locked)===1?'':'s'}.`:'Choose one skill, or save your energy for later.';$('clash').disabled=busy||!selected;$('clash').innerHTML=busy?(online?'Waiting / clashing… <span>✦</span>':'Clashing… <span>✦</span>'):'Clash! <span>↗</span>'}
function choose(h){if(busy||view!=='battle')return;selected=h;if(skill&&!eligible(state.player,h,skill))skill=null;lastHero=h;sound('pick');renderFighters();renderControls();setMsg('Ready to clash?','Pick a skill or go straight into battle.')}
function chooseSkill(k){if(busy||view!=='battle'||!eligible(state.player,selected,k)||!SKILLS[k])return;skill=skill===k?null:k;sound('pick');renderFighters();renderControls();}
function start(network=false){if(!network)disconnect();finishing=false;rivalReady=false;rivalRematch=false;rematchRequested=false;duelSummary=null;serial++;state=newGame();if(!network)state.enemy.energy=1;soloHistory.length=0;selected=null;skill=null;busy=false;lastHero='rock';commit();close();show('battle');renderScore();renderFighters();renderControls();setMsg('Choose your tiny hero!','Your rival is waiting for your move.');$('p-fighter').className=$('e-fighter').className='fighter';clearSkillCards();$('skill-history').classList.add('hidden');$('skill-history').open=false;$('skill-history-items').replaceChildren();sound('pick')}
function home(){tournament.stop();disconnect();serial++;busy=false;clearSkillCards();close();show('menu')}
function floatDamage(target,txt){const n=document.createElement('div');n.className='float-dmg';n.textContent=txt;$(target).append(n)}
async function clash(){if(busy||!selected||view!=='battle'||dialog)return;busy=true;if(online){renderControls();setMsg('Move locked!','Waiting for your friend to clash…');send({type:'move',round:state.round,hero:selected,skill});return}return animateRound(resolveRound(state,{hero:selected,skill},committed))}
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
}
function dismissSkillCards(){
 $('skill-reveal').classList.add('leaving');
}
function revealSkillCards(result,names=['You','Rival']){
 const row=$('skill-reveal');
 row.innerHTML=[[result.ps,names[0],'player'],[result.es,names[1],'enemy']].map(([key,label,side])=>{
  if(!key)return '';
  const {name,desc}=SKILLS[key];
  return `<div class="clash-skill clash-skill-${side}"><small>${esc(label)}</small>${skillArtwork(key)}<strong>${name}</strong><span>${desc}</span><b class="clash-skill-effect"></b></div>`;
 }).join('');
 row.classList.remove('hidden');
}
function showSkillEffects(result){
 const {winner,combo,pHeal,eHeal,ps,es,damageBreakdown:hit}=result;
 const pWon=winner==='player';
 for(const [key,side,won,heal] of [[ps,'player',pWon,pHeal],[es,'enemy',!pWon,eHeal]]){
  if(!key)continue;
  const effect=root.querySelector('.clash-skill-'+side+' .clash-skill-effect');
  if(key==='heal'){
   effect.textContent=heal?`+${heal} HP`:'HP already full';
  }else if(key==='mimic'){
   effect.textContent='Draw';
  }else if(key==='reverse'){
   effect.textContent=result.reversed?'Winning rules reversed':'Reverse canceled';
  }else if(hit){
   const base=combo?`(${hit.baseDamage} + 10)`:hit.baseDamage;
   const multiplier=won?hit.attackMultiplier:hit.defenseMultiplier;
   if((key==='slash'&&won)||key==='gamble'){
    const incoming=!won&&hit.attackMultiplier>1?`${base} × ${hit.attackMultiplier}`:base;
    const total=won?hit.beforeShield/hit.defenseMultiplier:hit.beforeShield;
    effect.textContent=`${incoming} × ${multiplier} = ${total} damage`;
   }else if(key==='shield'&&!won){
    effect.textContent=hit.afterShield===0?'Immune':`${hit.beforeShield} → ${hit.afterShield} damage`;
   }else if(key==='trap'&&won){
    effect.textContent=side==='player'?'Rival skills locked for 2 rounds':'Your skills locked for 2 rounds';
   }
  }
 }
}
function updateSkillHistory(result){
 $('skill-history-title').textContent=`Round ${result.state.round} skills`;
 const items=$('skill-history-items');
 items.replaceChildren();
 for(const [key,label,side] of [[result.ps,'You','player'],[result.es,'Rival','enemy']]){
  const entry=document.createElement('p');
  if(key){
   const effect=root.querySelector('.clash-skill-'+side+' .clash-skill-effect').textContent;
   entry.innerHTML=skillArtwork(key);
   entry.append(`${label}: ${SKILLS[key].name}${effect?' \u00b7 '+effect:''}`);
  }else{
   entry.textContent=`${label}: No skill`;
  }
  items.append(entry);
 }
 $('skill-history').classList.remove('hidden');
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
  const multiplier=(hit?.attackMultiplier??1)*(hit?.defenseMultiplier??1);
  if(result.damage&&(result.combo||multiplier>1)){
   const labels=[];
   if(result.combo)labels.push('Critical +10');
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
function renderCupArena(slot,{score,names,shown,result,phase,message,detail}){
 if(arena.parentElement!==slot)slot.append(arena);
 renderScore(score,names);
 setMsg(message,detail);
 $('p-fighter').className=$('e-fighter').className='fighter';
 $('skill-history').classList.add('hidden');
 clearSkillCards();
 renderFighters(...shown);
 if(phase==='reveal'&&(result.ps||result.es))revealSkillCards(result,names);
 if(phase==='impact'){
  if(result.ps==='shield')$('p-fighter').classList.add('shield');
  if(result.es==='shield')$('e-fighter').classList.add('shield');
  renderRoundImpact(result);
 }
}
async function animateRound(result){
 busy=true;
 const token=++serial;
 const hasSkills=Boolean(result.ps||result.es);
 renderControls();
 setMsg('Rock… paper…','Here comes the clash!');
 renderFighters(selected,null);
 sound('pick');
 await wait(330);
 if(token!==serial)return;
 if(hasSkills){
  renderFighters(result.originalP??result.ph,result.originalE??result.eh);
  revealSkillCards(result);
  setMsg('Skills revealed!','Here comes the clash!');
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
 setMsg('Clash!','May the best tiny hero win!');
 if(result.ps)sound(result.ps);
 if(result.es&&result.es!==result.ps)sound(result.es);
 if(result.ps==='shield')$('p-fighter').classList.add('shield');
 if(result.es==='shield')$('e-fighter').classList.add('shield');
 await wait(300);
 if(token!==serial)return;
 const win=result.winner;
 let msg,detail;
 if(win==='draw'){
  msg='It’s a tie!';
  detail='No damage this round.';
  sound('draw');
 }else{
  const pWon=win==='player';
  renderRoundImpact(result);
  msg=result.damage?pWon?(result.combo?'Triple trouble!':'Nice hit!'):'Ouch, little hero!':'Hit blocked!';
  detail=(pWon?'You dealt ':'Rival dealt ')+result.damage+' damage.';
  sound(result.damage?pWon?'hit':'hurt':'shield');
  if((pWon?result.ps:result.es)==='trap')sound('trap');
 }
 if(win==='draw')renderRoundImpact(result);
 if(result.reversed)detail+=' Rules reversed!';
 if(result.ps==='heal')detail+=` You healed +${result.pHeal} HP.`;
 if(result.es==='heal')detail+=` Rival healed +${result.eHeal} HP.`;
 if(hasSkills)showSkillEffects(result);
 updateSkillHistory(result);
 state=result.state;
 renderScore();
 setMsg(msg,detail);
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
 if(!online&&state.round%3===0)state.enemy.energy=Math.min(5,state.enemy.energy+1);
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
 setMsg(suddenDeath?'Things are getting serious!':msg,suddenDeath?'Sudden death: base damage is doubled.':'Next round! Choose your tiny hero.');
}
function renderRematch(){
 const available=socket?.readyState===1;
 const button=$('rematch-btn');
 button.disabled=!available||rematchRequested;
 button.classList.toggle('rematch-invite',available&&rivalRematch&&!rematchRequested);
 button.textContent=!available?'Rematch unavailable':rematchRequested?'Waiting for friend…':rivalRematch?'Accept rematch ✦':'Request rematch ↻';
 $('rematch-status').textContent=!available?'Your friend disconnected.':rematchRequested?'Request sent. Waiting for your friend.':rivalRematch?`${opponent} wants another duel!`:'';
}
function renderDuelSummary(summary){
 const players=summary.players;
 $('result-title').textContent='Duel complete';
 $('result-subtitle').textContent=`${summary.ranked?'Ranked':'Casual'} duel · ${state.round} rounds`;
 $('duel-score').innerHTML=players.map((player,index)=>`<article class="duel-player ${player.won?'duel-winner':''}"><span class="duel-outcome">${player.won?'Winner':'Runner-up'}</span>${mascot(player.hero,player.won?'happy':'sad')}<strong>${esc(player.name)}</strong><small>${index===0?'You':'Friend'}</small><b>${player.score}</b><span>Rounds won</span>${summary.ranked?`<span class="duel-points">+${player.points} ranked points</span>`:''}</article>`).join('');
}
async function shareDuel(){
 if(!duelSummary)return;
 const [a,b]=duelSummary.players;
 const [winner,loser]=a.won?[a,b]:[b,a];
 const text=`${winner.name} won against ${loser.name} in Tiny Clash!
Rounds won: ${winner.score}–${loser.score}. Play Tiny Clash with a friend!`;
 const url=new URL(location.pathname,location.origin).href;
 const status=$('share-status');
 status.classList.remove('hidden');
 try{
  if(navigator.share)await navigator.share({title:'Tiny Clash duel',text,url});
  else{
   await navigator.clipboard.writeText(`${text}
${url}`);
   status.textContent='Result and game link copied!';
  }
 }catch(error){
  if(error.name!=='AbortError')status.textContent='Could not share the result. Try again.';
 }
}
function finish(won,summary){
 busy=false;
 duelSummary=online?summary:null;
 show('result');
 $('result').classList.toggle('friend-result',online);
 for(const id of ['rematch-btn','rematch-status'])$(id).classList.toggle('hidden',!online);
 for(const id of ['duel-score','share-result'])$(id).classList.toggle('hidden',!duelSummary);
 $('share-status').textContent='';
 $('share-status').classList.add('hidden');
 for(const id of ['result-art','result-stats'])$(id).classList.toggle('hidden',!!duelSummary);
 if(online)renderRematch();
 if(duelSummary)renderDuelSummary(duelSummary);
 else{$('result-art').innerHTML=mascot(lastHero,won?'happy':'sad');$('result-title').textContent=won?'You win!':'Oh, pebbles!';$('result-subtitle').textContent=won?'A little hero with a very big heart. Well played!':'Even tiny heroes need another try sometimes.';$('result-stats').innerHTML=[[state.round,'Total rounds'],[state.stats.won,'Rounds won'],[state.stats.damage,'Damage dealt'],[state.stats.skills,'Skills used']].map(([n,l])=>`<div class="stat"><strong>${n}</strong>${l}</div>`).join('');}
 try{const old=JSON.parse(localStorage.getItem('tc-stats')||'{"matches":0,"wins":0}');localStorage.setItem('tc-stats',JSON.stringify({matches:(old.matches||0)+1,wins:(old.wins||0)+(won?1:0)}))}catch{}
 if(!won)sound('lose');if(won){sound('win');if(!online&&!reduced())for(let i=0;i<22;i++){const n=document.createElement('i');n.className='confetti';n.style.cssText=`background:${['#f4c66a','#b6adcf','#f2a7a7','#8bc9a0'][i%4]};--x:${Math.round((Math.random()-.5)*380)}px;--y:${Math.round(50+Math.random()*300)}px;--r:${Math.round(Math.random()*540)}deg`; $('result-art').append(n)}}}
function updateRoomButton(){
 const button=root.querySelector('[data-action=online]');
 button.innerHTML=roomCode?'View room <span>♡</span>':'Play with a friend <span>♡</span>';
}
function disconnect(){finishing=false;matchId=null;online=false;rivalReady=false;roomCode='';roomWaiting=false;updateRoomButton();if(socket){const old=socket;socket=null;old.close()}$('room-indicator').classList.add('hidden');$('replay-btn').classList.remove('hidden');$('rematch-btn').classList.add('hidden');$('rematch-status').classList.add('hidden')}
function send(data){if(socket?.readyState===1)socket.send(JSON.stringify({...data,matchId}))}
function renderPendingRoom(){
 $('dialog-body').innerHTML=roomWaiting?`<h2 id="dialog-title">Waiting for a friend</h2><p>Share this room code.</p><div class="room-code">${roomCode}</div><button class="secondary-btn" data-action="copy-room">Copy code</button><p id="room-message" role="status">Waiting for player 2…</p><button class="text-btn" data-action="leave-room">Leave room</button>`:`<h2 id="dialog-title">Connecting to room</h2><p id="room-message" role="status">Connecting…</p><button class="text-btn" data-action="leave-room">Cancel connection</button>`;
}
function multiplayer(){dialog='online';$('dialog').classList.remove('hidden');if(socket){renderPendingRoom();return}$('dialog-body').innerHTML=`<div class="eyebrow">PLAY TOGETHER</div><h2 id="dialog-title">Tiny friends!</h2><p>Create a private room or enter your friend's code.</p><p class="tiny-note">${user?'Signed in as '+esc(user.username):'Playing as Guest'} · Ranked when both players have accounts.</p><button class="primary" data-action="create-room">Create room ✦</button><div class="room-divider">or join a friend</div><input id="join-code" class="room-input" maxlength="5" placeholder="ROOM CODE" autocomplete="off" aria-label="Room code"><button class="secondary-btn" data-action="join-room">Join room →</button><p id="room-message" role="status"></p>`;if(location.protocol==='file:')$('room-message').textContent='Online mode requires the Cloudflare Worker deployment.'}
function connectRoom(create){if(!['http:','https:'].includes(location.protocol)){$('room-message').textContent='Online mode requires a deployed Cloudflare Worker.';return}const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const code=create?Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>alphabet[n&31]).join(''):$('join-code').value.trim().toUpperCase();if(!/^[A-HJ-NP-Z2-9]{5}$/.test(code)){$('room-message').textContent='Enter a valid 5-character room code.';return}disconnect();roomCode=code;const ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/room/${code}?mode=${create?'create':'join'}`);socket=ws;updateRoomButton();renderPendingRoom();ws.onmessage=async e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.type==='waiting'){
 roomWaiting=true;
 if(dialog==='online')renderPendingRoom();
 }else if(m.type==='start'){online=true;roomWaiting=false;matchId=m.matchId;opponent=m.opponent;start(true);state=m.state;renderScore();renderControls();$('room-indicator').textContent='Online · '+code;$('room-indicator').classList.remove('hidden');$('replay-btn').classList.add('hidden');setMsg('A new duel begins!', 'Playing against '+opponent+'. Choose your tiny hero.')}else if(m.type==='ready'&&m.round===state.round){rivalReady=m.ready;renderControls();if(!busy&&rivalReady)setMsg('Your friend is ready!','Choose your hero and lock in your move.')}else if(m.type==='rematch'&&m.matchId===matchId){const incoming=m.rival&&!rivalRematch&&!m.you;
 rivalRematch=m.rival;
 rematchRequested=m.you;
 if(view==='result'){
  renderRematch();
  if(incoming)sound('rematch');
 }
 }else if(m.type==='result'&&m.matchId===matchId&&m.result.state.round===state.round){finishing=m.result.done;close();await animateRound(m.result)}else if(m.type==='error'){const msg=m.message;if(view==='battle'&&online){busy=false;renderControls();setMsg('Oops!',msg)}else if(view==='result'&&online){rematchRequested=false;renderRematch();$('rematch-status').textContent=msg;}else if($('room-message'))$('room-message').textContent=msg}else if(m.type==='left'){if(!online)return;if(view==='result'||finishing){$('rematch-btn').disabled=true;$('rematch-status').textContent='Your friend left the room.';}else{home();multiplayer();$('room-message').textContent='Your friend left the room.'}}};ws.onerror=()=>{if(socket===ws&&$('room-message'))$('room-message').textContent='Cannot connect. Start the Cloudflare Worker first.'};ws.onclose=()=>{if(socket!==ws)return;socket=null;if(online&&(view==='result'||finishing)){$('rematch-btn').disabled=true;$('rematch-status').textContent='Your friend disconnected.';}if(online&&view!=='result'&&!finishing){home();multiplayer();$('room-message').textContent='Connection closed. Join or create a new room.'}else if(!online&&$('room-message'))$('room-message').textContent=$('room-message').textContent==='Connecting…'?'Could not connect to room.':$('room-message').textContent};}
function click(e){const b=e.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;if(b.dataset.hero)return choose(b.dataset.hero);if(b.dataset.skill)return chooseSkill(b.dataset.skill);switch(b.dataset.action){case 'start':start();break;case 'rematch':if(online&&socket?.readyState===1&&view==='result'){rematchRequested=true;renderRematch();send({type:'rematch'});}break;case 'share-result':shareDuel();break;case 'account':if(view==='menu'||(view==='result'&&!online))showAccount();break;case 'leaderboard':showLeaderboard();break;case 'login-form':authForm(false);break;case 'register-form':authForm(true);break;case 'logout':logout();break;case 'history-more':loadProfile(true);break;case 'profile':loadProfile();break;case 'online':multiplayer();break;case 'tournament':disconnect();close();tournament.open();break;case 'create-room':connectRoom(true);break;case 'join-room':connectRoom(false);break;case 'copy-room':navigator.clipboard?.writeText(roomCode).then(()=>{if($('room-message'))$('room-message').textContent='Room code copied!'}).catch(()=>{});break;case 'home':home();break;case 'help':open('help');break;case 'pause':if(!busy){if(online){open('pause');$('dialog-body').querySelector('p').textContent='Online battles cannot be paused for your friend.'}else open('pause')};break;case 'leave-room':disconnect();multiplayer();break;case 'close':close();break;case 'sound':muted=!muted;try{localStorage.setItem('tc-muted',String(muted))}catch{}soundUI();sound('pick');break;case 'clash':clash();break;}}
function key(e){if(e.key==='Escape'&&dialog){close();return}if(dialog||view!=='battle'||busy||e.ctrlKey||e.metaKey||e.altKey)return;if(['1','2','3'].includes(e.key)){e.preventDefault();choose(heroes[Number(e.key)-1])}else if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();clash()}}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deployed=()=>location.protocol==='https:'||location.protocol==='http:';
async function api(path,body){if(!deployed())throw Error('Accounts and rankings require the Cloudflare deployment.');const res=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});let data;try{data=await res.json()}catch{throw Error('Cloudflare API unavailable.')}if(!res.ok)throw Error(data.error||'Something went wrong.');return data;}
function updateAccount(){ $('account-chip').textContent=user?'♡ '+user.username:'♡ Guest';}
function accountDialog(html){dialog='account';accountEpoch++;$('dialog').classList.remove('hidden');$('dialog-body').innerHTML=html;return accountEpoch;}
function current(epoch){return dialog==='account'&&epoch===accountEpoch;}
function showAccount(){if(user)return loadProfile();accountDialog(`<div class="eyebrow">TINY DUEL CLUB</div><h2 id="dialog-title">Hello, little hero!</h2><p>Play as a guest, or create an account to save online matches and climb the global leaderboard.</p><button class="primary" data-action="register-form">Create account ✦</button><button class="secondary-btn" data-action="login-form">Sign in</button><button class="text-btn" data-action="close">Continue as guest</button>`);}
function authForm(register){const epoch=accountDialog(`<div class="eyebrow">TINY DUEL CLUB</div><h2 id="dialog-title">${register?'Join the club!':'Welcome back!'}</h2><form class="account-form" id="auth-form"><label>Username<input name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" autocomplete="username" placeholder="LittleHero"></label><label>Password<input name="password" type="password" minlength="6" maxlength="128" required autocomplete="${register?'new-password':'current-password'}" placeholder="At least 6 characters"></label>${register?'<p class="tiny-note">No email needed. Password recovery is not available yet.</p>':''}<button type="submit" class="primary">${register?'Create account':'Sign in'} ✦</button><p id="account-message" role="status" class="tiny-note"></p></form><button class="text-btn" data-action="${register?'login-form':'register-form'}">${register?'Already a member? Sign in':'New here? Create an account'}</button>`);$('auth-form').addEventListener('submit',async e=>{e.preventDefault();if(accountBusy)return;accountBusy=true;const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;try{const values=Object.fromEntries(new FormData(form));const data=await api('auth/'+(register?'register':'login'),values);user=data.user;updateAccount();if(current(epoch))loadProfile();}catch(e){if(current(epoch))$('account-message').textContent=e.message}finally{accountBusy=false;button.disabled=false;}});}
async function logout(){if(accountBusy)return;accountBusy=true;try{await api('auth/logout',{});user=null;updateAccount();if(dialog==='account')showAccount();}catch(e){if($('account-message'))$('account-message').textContent=e.message}finally{accountBusy=false}}
function historyRows(rows){return rows.map(r=>`<div class="history-row"><span class="match-outcome ${r.won?'won':'lost'}">${r.won?'WIN':'LOSS'}</span><div><strong>vs. ${esc(r.opponent)}</strong><small>${new Date(r.ended_at).toLocaleDateString()} · ${r.rounds} rounds · ${r.ranked?'Ranked':'Casual'}</small></div><span>${r.damage} dmg</span></div>`).join('')}
async function loadProfile(more=false){if(!user)return showAccount();const epoch=more?accountEpoch:accountDialog('<h2 id="dialog-title">Your little profile</h2><p>Loading your adventures…</p>');if(more&&!profileCursor)return;const btn=$('history-more');if(btn)btn.disabled=true;try{const data=await api('profile'+(more?'?before='+encodeURIComponent(profileCursor):''));if(!current(epoch))return;profileCursor=data.next;if(more){$('history-list').insertAdjacentHTML('beforeend',historyRows(data.history));$('history-more').classList.toggle('hidden',!profileCursor);$('history-more').disabled=false;return;}const p=data.profile;$('dialog-body').innerHTML=`<div class="eyebrow">YOUR LITTLE PROFILE</div><div class="profile-mascot">${mascot('rock')}</div><h2 id="dialog-title">${esc(p.username)}</h2><p class="tiny-note">Member since ${new Date(p.created_at).toLocaleDateString()}</p><div class="profile-stats"><div><strong>${p.played}</strong>Duels</div><div><strong>${p.wins}</strong>Wins</div><div><strong>${p.played?Math.round(100*p.wins/p.played):0}%</strong>Win rate</div><div><strong>${p.points}</strong>Points</div></div><h3>Match history</h3><div id="history-list" class="history-list">${data.history.length?historyRows(data.history):'<p class="tiny-note">No completed online duels yet.</p>'}</div><button id="history-more" class="secondary-btn ${profileCursor?'':'hidden'}" data-action="history-more">More matches</button><p class="tiny-note">Solo and abandoned duels are not saved. Ranked wins earn 3 points.</p><button class="text-btn" data-action="leaderboard">Global leaderboard ☆</button><button class="text-btn" data-action="logout">Sign out</button><p id="account-message" role="status" class="tiny-note"></p>`;}catch(e){if(current(epoch)){if(more){if(btn)btn.disabled=false;$('account-message').textContent=e.message;}else $('dialog-body').innerHTML=`<h2 id="dialog-title">Oops, little hero!</h2><p>${esc(e.message)}</p><button class="secondary-btn" data-action="logout">Sign out</button><p id="account-message" role="status"></p>`;}}}
async function showLeaderboard(){const epoch=accountDialog('<div class="eyebrow">GLOBAL RANKINGS</div><h2 id="dialog-title">Tiny champions!</h2><p>Loading leaderboard…</p>');try{const {players}=await api('leaderboard');if(!current(epoch))return;$('dialog-body').innerHTML=`<div class="eyebrow">GLOBAL RANKINGS</div><h2 id="dialog-title">Tiny champions!</h2><p>Top 100 · 3 points per ranked win · Both players must have accounts.</p><div class="history-list">${players.length?players.map((p,i)=>`<div class="leader-row ${user?.username===p.username?'my-rank':''}"><span class="rank ${i<3?'podium':''}">${i+1}</span><div><strong>${esc(p.username)}</strong><small>${p.wins} wins / ${p.played} ranked</small></div><strong>${p.points} <small>pts</small></strong></div>`).join(''):'<p>No ranked players yet. The first tiny champion awaits!</p>'}</div><p class="tiny-note">Rankings refresh approximately every 30 seconds.</p><button class="secondary-btn" data-action="${user?'profile':'account'}">${user?'My profile':'Join the club'}</button>`;}catch(e){if(current(epoch))$('dialog-body').innerHTML=`<h2 id="dialog-title">Leaderboard unavailable</h2><p>${esc(e.message)}</p>`;}}
const tournament=initTournament(root,{show,mascot,sound,esc,renderCupArena,restoreArena,dismissSkillCards});
if(deployed())api('me').then(d=>{if(!accountBusy&&!user){user=d.user;updateAccount();}}).catch(()=>{});
$('hero-mascots').innerHTML=['paper','rock','scissors'].map(h=>mascot(h)).join('');soundUI();root.addEventListener('click',click);document.addEventListener('keydown',key);return()=>{tournament.destroy();disconnect();serial++;root.removeEventListener('click',click);document.removeEventListener('keydown',key)}}

export const HEROES={rock:{name:'Rocky',type:'Rock',tint:'#eee9f6',skill:'shield'},paper:{name:'Papy',type:'Paper',tint:'#fff3d6',skill:'trap'},scissors:{name:'Snippy',type:'Scissors',tint:'#fde9e6',skill:'slash'}};
export const SKILLS={shield:{name:'Iron Shield',icon:'⬡',cost:3,desc:'Block hits of 20 damage or less. Take at most 30 damage this round.'},trap:{name:'Paper Trap',icon:'▧',cost:2,desc:'Win to block all rival skills for the next 2 rounds.'},slash:{name:'Double Slash',icon:'✂',cost:3,desc:'Double your damage if you win.'},reverse:{name:'Reverse',icon:'⇄',cost:1,desc:'Reverse the winning rules this round.'},heal:{name:'Heal',icon:'♥',cost:2,desc:'Recover 10 HP before the clash.'},gamble:{name:'Gamble',icon:'⚄',cost:2,desc:'Triple damage if you win; double damage taken if you lose.'},mimic:{name:'Mimic',icon:'≈',cost:0,desc:'Copy the rival’s hero and force a draw. Then wait 3 rounds.'}};
export const heroes=Object.keys(HEROES); export const universal=['reverse','heal','gamble','mimic'];
export const DOUBLE_DAMAGE_ROUND=11;
const beats={rock:'scissors',paper:'rock',scissors:'paper'};
const clamp=(v,max)=>Math.max(0,Math.min(max,v));
export function newGame(){return{round:1,player:{hp:100,energy:0,locked:0,streak:0,mimicCooldown:0},enemy:{hp:100,energy:0,locked:0,streak:0,mimicCooldown:0},stats:{won:0,draw:0,damage:0,skills:0}}}
export function eligible(side,hero,skill){return !skill||(!side.locked&&!(skill==='mimic'&&side.mimicCooldown>0)&&!!SKILLS[skill]&&side.energy>=SKILLS[skill].cost&&(universal.includes(skill)||HEROES[hero]?.skill===skill))}
// .475 of a certain prediction plus .525 uniform caps a counter at 65%.
const MAX_ADAPTATION=.475;
function predictHero(history){
 const scores=Object.fromEntries(heroes.map(hero=>[hero,0]));
 const last=history.at(-1),previous=history.at(-2);
 for(const [i,move] of history.entries()){
  const prior=history[i-1];
  let weight=(i+1)/history.length;
  scores[move.hero]+=weight;
  if(!prior||i===history.length-1)continue;
  if(prior.winner===last.winner)scores[move.hero]+=weight;
  if(prior.hero===last.hero){
   scores[move.hero]+=weight*3;
   if(history[i-2]?.hero===previous?.hero)scores[move.hero]+=weight*4;
  }
 }
 const total=Object.values(scores).reduce((sum,score)=>sum+score,0);
 const adaptation=MAX_ADAPTATION*clamp((history.length-1)/3,1);
 return Object.fromEntries(heroes.map(hero=>[
  hero,(1-adaptation)/heroes.length+(total?adaptation*scores[hero]/total:0)
 ]));
}
export function enemyMove(state,rng=Math.random,history=[]){
 const probabilities=predictHero(history.slice(-8));
 let pick=rng();
 const hero=heroes.find(candidate=>(pick-=probabilities[beats[candidate]])<0)??heroes.at(-1);
 const enemy=state.enemy;
 let skill=null,bestScore=-Infinity;
 for(const candidate of [null,'heal','gamble','mimic',HEROES[hero].skill,'reverse']){
  if(!eligible(enemy,hero,candidate))continue;
  let score=0;
  for(const opponent of heroes){
   const {state:next}=resolveRound(state,{hero:opponent},{hero,skill:candidate});
   const healedOrLost=next.enemy.hp-enemy.hp;
   const damageDealt=state.player.hp-next.player.hp;
   const healthValue=enemy.hp<=40?1.5:1;
   const outcome=next.enemy.hp===0?-220:next.player.hp===0?100:0;
   const trapValue=next.player.locked?8:0;
   const energyValue=(next.enemy.energy-enemy.energy)*2;
   score+=probabilities[opponent]*(healedOrLost*healthValue+damageDealt+outcome+trapValue+energyValue);
  }
  if(score>bestScore){
   bestScore=score;
   skill=candidate;
  }
 }
 return{hero,skill};
}

export function resolveRound(state,pMove,eMove){const s=JSON.parse(JSON.stringify(state));const p=s.player,e=s.enemy;let ph=pMove.hero,eh=eMove.hero,ps=pMove.skill,es=eMove.skill;if(!heroes.includes(ph)||!heroes.includes(eh)||!eligible(p,ph,ps)||!eligible(e,eh,es))throw Error('Invalid move');
if(ps)p.energy-=SKILLS[ps].cost;if(es)e.energy-=SKILLS[es].cost;if(ps)s.stats.skills++;p.locked=Math.max(0,Number(p.locked??0)-1);
e.locked=Math.max(0,Number(e.locked??0)-1);
const beforeP=p.hp,beforeE=e.hp;if(ps==='heal')p.hp=clamp(p.hp+10,100);if(es==='heal')e.hp=clamp(e.hp+10,100);const pHeal=p.hp-beforeP,eHeal=e.hp-beforeE;
const originalP=ph,originalE=eh;if(ps==='mimic')ph=originalE;if(es==='mimic')eh=originalP;let winner=ph===eh||ps==='mimic'||es==='mimic'?'draw':beats[ph]===eh?'player':'enemy';const reversed=(ps==='reverse')!==(es==='reverse');if(reversed&&winner!=='draw')winner=winner==='player'?'enemy':'player';
let damage=0,combo=false,damageBreakdown=null;if(winner==='draw'){s.stats.draw++;p.streak=e.streak=0;}else{const win=winner==='player'?p:e,lose=winner==='player'?e:p,ws=winner==='player'?ps:es,ls=winner==='player'?es:ps;win.streak++;lose.streak=0;const baseDamage=s.round>=DOUBLE_DAMAGE_ROUND?40:20;damage=baseDamage;if(win.streak===3){combo=true;win.streak=0;damage+=10;}const attackMultiplier=ws==='slash'?2:ws==='gamble'?3:1;
const defenseMultiplier=ls==='gamble'?2:1;
const beforeShield=damage*attackMultiplier*defenseMultiplier;
damage=ls==='shield'?(beforeShield<=20?0:Math.min(beforeShield,30)):beforeShield;
damageBreakdown={baseDamage,attackMultiplier,defenseMultiplier,beforeShield,afterShield:damage};damage=Math.min(lose.hp,damage);lose.hp-=damage;if(ws==='trap')lose.locked=2;if(winner==='player'){s.stats.won++;s.stats.damage+=damage;}}
p.mimicCooldown=ps==='mimic'?3:Math.max(0,(p.mimicCooldown??0)-1);
e.mimicCooldown=es==='mimic'?3:Math.max(0,(e.mimicCooldown??0)-1);
p.energy=clamp(p.energy+1,5);e.energy=clamp(e.energy+1,5);const done=p.hp===0||e.hp===0;return{state:s,winner,damage,combo,reversed,ph,eh,ps,es,pHeal,eHeal,done,originalP,originalE,damageBreakdown}}

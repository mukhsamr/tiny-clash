import {DurableObject} from 'cloudflare:workers';
import {createCup,cupMove,cupPlayer,cupView,expireCup,LOBBY_TTL,MIN_CUP_PLAYERS,MAX_CUP_PLAYERS,startCup} from './tournament-engine.js';

const TOKEN=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export class TournamentRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);
  this.ctx=ctx;
  this.env=env;
  this.store=ctx.storage.kv;
  this.buckets=new WeakMap();
 }

 fetch(request){
  const [client,server]=Object.values(new WebSocketPair());
  const user=JSON.parse(request.headers.get('X-TC-Identity')||'null');
  const code=new URL(request.url).pathname.split('/').at(-1);
  this.ctx.acceptWebSocket(server);
  server.serializeAttachment({name:user?.username,account:user?.id,code,viewer:null,opened:false});
  return new Response(null,{status:101,webSocket:client});
 }

 send(ws,data){
  try{ws.send(JSON.stringify(data));}catch{}
 }

 broadcast(cup,round){
  for(const ws of this.ctx.getWebSockets()){
   const client=ws.deserializeAttachment();
   if(!client?.opened)continue;
   if(round)this.send(ws,round);
   this.send(ws,{type:'cup',cup:cupView(cup,client.viewer)});
  }
 }

 async webSocketMessage(ws,payload){
  const now=Date.now();
  const bucket=this.buckets.get(ws);
  if(!bucket||now-bucket.start>=1000)this.buckets.set(ws,{start:now,count:1});
  else if(++bucket.count>12){ws.close(1008,'Too many messages');return;}
  const client=ws.deserializeAttachment();
  const fail=error=>this.send(ws,{type:'error',error});
  if(!client||typeof payload!=='string'||payload.length>600)return fail('Invalid message.');
  let message;
  try{message=JSON.parse(payload);}catch{return fail('Invalid message.');}
  if(!message||typeof message!=='object')return fail('Invalid message.');
  let cup=this.store.get('cup'),round;
  if(cup&&['lobby','playing'].includes(cup.phase)&&cup.deadline<=now)return fail('The turn or lobby deadline has passed.');
  if(message.type==='open'){
   if(client.opened)return fail('This connection is already open.');
   if(!['create','join','watch'].includes(message.mode)||!TOKEN.test(message.token??''))return fail('Invalid tournament entry.');
   let changed=false;
   if(!cup){
    if(message.mode!=='create')return fail('Tournament not found.');
    const archived=await this.env.DB.prepare('SELECT 1 FROM tournaments WHERE code=?').bind(client.code).first();
    if(archived||this.store.get('cup'))return fail('Room code unavailable. Try creating again.');
    const host={...cupPlayer(1,client.name||'Guest 1'),token:message.token,account:client.account};
    cup=createCup(client.code,MAX_CUP_PLAYERS,host,now);
    changed=true;
   }else if(message.mode==='create')return fail('Room code unavailable. Try creating again.');
   let seat=cup.players.find(p=>p.account?p.account===client.account:p.token===message.token);
   if(!seat&&message.mode==='join'){
    if(cup.phase!=='lobby'||cup.players.length>=cup.size)return fail('No open slots. Join as a spectator instead.');
    const id=Math.max(...cup.players.map(p=>p.id))+1;
    seat={...cupPlayer(id,client.name||'Guest '+id),token:message.token,account:client.account};
    cup.players.push(seat);
    cup.deadline=now+LOBBY_TTL;
    changed=true;
   }
   client.viewer=seat?.id??null;
   client.opened=true;
   ws.serializeAttachment(client);
   if(!changed){
    this.send(ws,{type:'cup',cup:cupView(cup,client.viewer)});
    return;
   }
  }else{
   if(!cup||!client.opened||!client.viewer)return fail('Spectators cannot play or manage this tournament.');
   if(message.type==='move'){
    const result=cupMove(cup,client.viewer,message,now);
    if(result.error)return fail(result.error);
    round=result.round;
   }else{
    if(client.viewer!==cup.host||cup.phase!=='lobby')return fail('Only the host can manage the lobby.');
    if(message.type==='bots'||message.type==='add-bot'){
     const count=message.type==='add-bot'?Math.min(cup.size,cup.players.length+1):cup.size;
     while(cup.players.length<count){
      const id=Math.max(...cup.players.map(p=>p.id))+1;
      cup.players.push(cupPlayer(id,'Bot '+id,true));
     }
     cup.deadline=now+LOBBY_TTL;
    }else if(message.type==='remove-bots'){
     cup.players=cup.players.filter(p=>!p.bot);
     cup.deadline=now+LOBBY_TTL;
    }else if(message.type==='start'){
     if(cup.players.length<MIN_CUP_PLAYERS)return fail('At least two participants are needed to start.');
     startCup(cup,now);
    }else if(message.type==='cancel'){
     cup.phase='cancelled';
     cup.deadline=now;
    }else return fail('Unknown tournament action.');
   }
  }
  this.store.put('cup',cup);
  this.broadcast(cup,round);
  await this.ctx.storage.setAlarm(cup.deadline);
 }

 webSocketClose(ws,code){
  try{ws.close(code===1006?1000:code);}catch{}
 }

 async alarm(){
  const cup=this.store.get('cup');
  if(!cup)return;
  const now=Date.now();
  if(cup.deadline>now){await this.ctx.storage.setAlarm(cup.deadline);return;}
  if(cup.phase==='lobby'||cup.phase==='playing'){
   const round=expireCup(cup,now);
   this.store.put('cup',cup);
   this.broadcast(cup,round);
  }
  if(cup.phase==='finished'){
   const summary=cupView(cup,null);
   try{
    await this.env.DB.prepare('INSERT INTO tournaments(code,ended_at,summary) VALUES(?,?,?) ON CONFLICT(code) DO NOTHING')
     .bind(cup.code,now,JSON.stringify(summary)).run();
   }catch(error){
    console.error('Tournament archive failed',error.message);
    await this.ctx.storage.setAlarm(now+30_000);
    return;
   }
  }
  if(cup.phase==='finished'||cup.phase==='cancelled'){
   for(const ws of this.ctx.getWebSockets()){try{ws.close(1000,'Tournament closed');}catch{}}
   await this.ctx.storage.deleteAlarm();
   await this.ctx.storage.deleteAll();
  }else await this.ctx.storage.setAlarm(cup.deadline);
 }
}

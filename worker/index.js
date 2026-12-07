import { DurableObject } from 'cloudflare:workers';
import { createRoom, applyMessage, expireRound, startMessages } from './room.js';
import { androidUpdate } from './android-update.js';
import { notifyAndroid } from './push.js';
import { accountApi, identity, limited, json, recordMatch, ANDROID_ORIGIN, androidRequest, allowedOrigin, inviteRecipient } from './accounts.js';
export {Matchmaker} from './matchmaker.js';
export {TournamentRoom} from './tournament.js';
const TTL=30*60*1000;
async function route(request,env,ctx){
  const url=new URL(request.url), match=url.pathname.match(/^\/api\/room\/([A-HJ-NP-Z2-9]{5})$/);
  const cup=url.pathname.match(/^\/api\/tournament\/([A-HJ-NP-Z2-9]{8})(\/result)?$/);
  const queue=url.pathname==='/api/matchmaking';
  const ranked=url.pathname.match(/^\/api\/matched-room\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/);
  try{
   if(url.pathname==='/api/android-update')return androidUpdate(request,env);
   if(queue||ranked){
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
    if(!allowedOrigin(request))return new Response('Forbidden origin',{status:403});
    const user=await identity(request,env,true);
    if(!user)return new Response('Sign in to play online',{status:401});
    if(!await limited(env,'ROOM_LIMIT',user.id))return new Response('Too many requests',{status:429});
    const headers=new Headers(request.headers);
    headers.set('X-TC-Identity',JSON.stringify(user));
    const binding=queue?env.MATCHMAKER:env.ROOMS;
    return await binding.get(binding.idFromName(queue?'online':ranked[1])).fetch(new Request(request,{headers}));
   }
   if(cup){
    if(!await limited(env,'ROOM_LIMIT',request.headers.get('CF-Connecting-IP')||'local'))return json({error:'Too many tournament requests.'},429);
    if(cup[2]){
     if(request.method!=='GET')return new Response(null,{status:405});
     const row=await env.DB.prepare('SELECT summary FROM tournaments WHERE code=?').bind(cup[1]).first();
     if(!row)return json({error:'Tournament result not found.'},404);
     const result=JSON.parse(row.summary);
     for(const player of result.players)delete player.accountId;
     return json({cup:result});
    }
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
    if(!allowedOrigin(request))return new Response('Forbidden origin',{status:403});
    const headers=new Headers(request.headers);
    headers.set('X-TC-Identity',JSON.stringify(await identity(request,env)));
    return await env.TOURNAMENTS.get(env.TOURNAMENTS.idFromName(cup[1])).fetch(new Request(request,{headers}));
   }
   if(match){if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
    if(!allowedOrigin(request))return new Response('Forbidden origin',{status:403});
    if(!await limited(env,'ROOM_LIMIT',request.headers.get('CF-Connecting-IP')||'local'))return new Response('Too many room requests',{status:429});
    const user=await identity(request,env,true),headers=new Headers(request.headers);headers.delete('X-TC-Identity');headers.set('X-TC-Identity',JSON.stringify(user));
    return await env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(new Request(request,{headers}));
   }
   if(url.pathname.startsWith('/api/')){if(!await limited(env,'API_LIMIT',request.headers.get('CF-Connecting-IP')||'local'))return json({error:'Too many requests. Try again shortly.'},429);return await accountApi(request,env,ctx);}
   return env.ASSETS.fetch(request);
  }catch(e){console.error('Tiny Clash request failed',e.message);return json({error:'Service temporarily unavailable.'},503)}
}
export default {
 async fetch(request,env,ctx){
  if(!new URL(request.url).pathname.startsWith('/api/')||!androidRequest(request))return route(request,env,ctx);
  const headers={
   'Access-Control-Allow-Origin':ANDROID_ORIGIN,
   'Access-Control-Allow-Credentials':'true',
   'Vary':'Origin'
  };
  if(request.method==='OPTIONS'){
   return new Response(null,{status:204,headers:{
    ...headers,'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type'
   }});
  }
  const response=await route(request,env,ctx);
  if(response.status===101)return response;
  const result=new Response(response.body,response);
  for(const [name,value] of Object.entries(headers))result.headers.set(name,value);
  return result;
 },
 async scheduled(event,env,ctx){
  const now=Date.now();
  ctx.waitUntil(env.DB.batch([
   env.DB.prepare('DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at<=? LIMIT 10000)').bind(now),
   env.DB.prepare('DELETE FROM duel_invites WHERE expires_at<=?').bind(now)
  ]));
 }
};
export class GameRoom extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;this.buckets=new WeakMap();this.sql=ctx.storage.sql;this.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');this.sql.exec('CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, value TEXT NOT NULL)');}
 load(){const row=this.sql.exec('SELECT value FROM room WHERE id=1').toArray()[0];return row?JSON.parse(row.value):null;}
 save(room){this.sql.exec('INSERT OR REPLACE INTO room (id,value) VALUES (1,?)',JSON.stringify(room));}
 sockets(){return this.ctx.getWebSockets();}
 send(ws,data){try{ws.send(JSON.stringify(data))}catch{}}
 emit(to,data,instance){for(const ws of this.sockets()){const a=ws.deserializeAttachment();if(a?.index===to&&a.roomInstance===instance)this.send(ws,data);}}
 async schedule(){const room=this.load(),pending=this.sql.exec('SELECT 1 FROM outbox LIMIT 1').toArray().length;const next=Math.min(room?.expiresAt??Infinity,room?.deadline??Infinity,pending?Date.now()+30000:Infinity);if(Number.isFinite(next))await this.ctx.storage.setAlarm(next);else await this.ctx.storage.deleteAlarm();}
 async flush(){for(const row of this.sql.exec('SELECT id,value FROM outbox LIMIT 20').toArray()){try{await recordMatch(this.env.DB,JSON.parse(row.value));this.sql.exec('DELETE FROM outbox WHERE id=?',row.id);}catch(e){console.error('Match persistence failed',e.message);break;}}}
 async fetch(request){
  const url=new URL(request.url);
  if(url.pathname==='/reserve'){
   const accounts=await request.json();
   this.save({...createRoom(),accounts,expiresAt:Date.now()+30_000});
   await this.schedule();
   return new Response(null,{status:204});
  }
  const matched=url.pathname.startsWith('/api/matched-room/');
  const mode=matched?'join':url.searchParams.get('mode'),friend=url.searchParams.get('friend');const pair=new WebSocketPair();const [client,server]=Object.values(pair);
  const user=JSON.parse(request.headers.get('X-TC-Identity')||'null');
  const recipient=mode==='create'&&friend!==null?await inviteRecipient(this.env.DB,user,friend):null;
  let room=this.load();let error;
  if(room&&(!room.matchId||room.expiresAt<=Date.now())){this.end('Room expired');room=null;}
  if(mode==='create'){if(room)error='Room code in use. Try creating again.';else if(friend!==null&&!recipient)error='You can only invite a mutual friend.';else room=createRoom();}
  else if(mode==='join'){if(!room||(!matched&&!this.sockets().length))error='Room not found. Check the code.';else if(matched&&!room.accounts?.includes(user?.id))error='This match is reserved.';else if(room.started||room.players.length>=2)error='This room is full.';else if(room.invite&&room.invite.recipientId!==user?.id)error='This room is invite-only.';else if(user&&room.identities.some(p=>p?.id===user.id))error='Use a different account to join.';}
  else error='Invalid room action.';
  if(error){server.accept();this.send(server,{type:'error',message:error});server.close(1008,'Room unavailable');return new Response(null,{status:101,webSocket:client});}
  const index=room.players.length;room.players.push(index);room.identities.push(user);if(!matched)room.expiresAt=Date.now()+TTL;this.ctx.acceptWebSocket(server);server.serializeAttachment({index,roomInstance:room.instance??=crypto.randomUUID()});
  if(recipient){
   room.invite={id:room.instance,recipientId:recipient.id};
   this.save(room);
   try{
    await this.env.DB.prepare('INSERT INTO duel_invites(id,sender_id,recipient_id,room_code,expires_at) VALUES(?,?,?,?,?)')
     .bind(room.instance,user.id,recipient.id,url.pathname.split('/').at(-1),room.expiresAt).run();
   }catch(error){
    this.send(server,{type:'error',message:'Could not send the invitation. Try again.'});
    if(this.load()?.instance===room.instance)this.end('Invitation failed');
    await this.schedule();
    return new Response(null,{status:101,webSocket:client});
   }
   const current=this.load();
   if(!current||current.instance!==room.instance||current.started){
    this.removeInvite(room);
    return new Response(null,{status:101,webSocket:client});
   }
   this.ctx.waitUntil(notifyAndroid(this.env,recipient.id,'duel',user.username));
  }
  if(room.players.length===2){
   room.started=true;
   room.expiresAt=Date.now()+TTL;
   const out=startMessages(room,Date.now());
   this.save(room);
   this.removeInvite(room);
   for(const e of out)this.emit(e.to,e.data,room.instance);
  }
  else {this.save(room);this.send(server,{type:'waiting'});}
  await this.schedule();return new Response(null,{status:101,webSocket:client});
 }
 async webSocketMessage(ws,message){
  const now=Date.now(),bucket=this.buckets.get(ws)||{start:now,count:0};if(now-bucket.start>=1000){bucket.start=now;bucket.count=0;}bucket.count++;this.buckets.set(ws,bucket);if(bucket.count>12){ws.close(1008,'Too many messages');return;}
  if(typeof message!=='string'||message.length>1024){ws.close(1008,'Invalid message');return;}
  const room=this.load(),attachment=ws.deserializeAttachment(),i=attachment?.index;if(!room||attachment.roomInstance!==room.instance||![0,1].includes(i))return;
  if(room.expiresAt<=now){this.end('Room expired');await this.schedule();return;}
  let m;try{m=JSON.parse(message)}catch{this.send(ws,{type:'error',message:'Invalid message.'});return;}
  if(m?.type==='move'&&now<room.opensAt)return;
  const wasDone=room.done,alreadyVoted=room.votes[i],out=applyMessage(room,i,m,now);
  if(out.length===1&&out[0].data.type==='error'){this.send(ws,out[0].data);return;}
  if((m?.type==='status'||(m?.type==='rematch'&&alreadyVoted))&&wasDone===room.done){for(const e of out)this.emit(e.to,e.data,room.instance);return;}
  room.expiresAt=now+TTL;
  await this.publish(room,out,!wasDone&&room.done);
 }
 async publish(room,out,completed){
  this.ctx.storage.transactionSync(()=>{
   this.save(room);
   if(completed&&room.identities.some(Boolean)){
    const record={id:room.matchId,endedAt:Date.now(),players:room.identities,winner:room.winner,ranked:room.identities.every(Boolean),rounds:room.states[0].round,damage:room.states.map(s=>s.stats.damage)};
    this.sql.exec('INSERT OR IGNORE INTO outbox(id,value) VALUES (?,?)',record.id,JSON.stringify(record));
   }
  });
  for(const e of out)this.emit(e.to,e.data,room.instance);
  await this.schedule();
  if(completed){await this.flush();await this.schedule();}
 }
 async webSocketClose(ws){this.leave(ws);await this.schedule();}
 async webSocketError(ws){this.leave(ws);await this.schedule();}
 leave(ws){const room=this.load();if(!room||ws.deserializeAttachment()?.roomInstance!==room.instance)return;this.end('Friend left',ws);}
 removeInvite(room){if(room.invite)this.ctx.waitUntil(this.env.DB.prepare('DELETE FROM duel_invites WHERE id=?').bind(room.invite.id).run());}
 end(reason,except){const room=this.load();if(!room)return;this.sql.exec('DELETE FROM room');this.removeInvite(room);for(const peer of this.sockets()){if(peer.deserializeAttachment()?.roomInstance!==room.instance)continue;if(peer!==except)this.send(peer,{type:'left'});try{peer.close(1000,reason)}catch{}}}
 async alarm(){
  const room=this.load(),now=Date.now();
  if(room&&room.expiresAt<=now)this.end('Room expired');
  else if(room){
   const out=expireRound(room,now);
   if(out.length){await this.publish(room,out,true);return;}
  }
  await this.flush();
  await this.schedule();
 }
}

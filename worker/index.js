import { DurableObject } from 'cloudflare:workers';
import { createRoom, applyMessage } from './room.js';
export default {
 async fetch(request,env){
  const url=new URL(request.url), match=url.pathname.match(/^\/api\/room\/([A-HJ-NP-Z2-9]{8})$/);
  if(match){if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
   if(request.headers.get('Origin')!==url.origin)return new Response('Forbidden origin',{status:403});
   return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  }
  if(url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  return env.ASSETS.fetch(request);
 }
};
export class GameRoom extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.sql=ctx.storage.sql;this.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');}
 load(){const row=this.sql.exec('SELECT value FROM room WHERE id=1').toArray()[0];return row?JSON.parse(row.value):null;}
 save(room){this.sql.exec('INSERT OR REPLACE INTO room (id,value) VALUES (1,?)',JSON.stringify(room));}
 sockets(){return this.ctx.getWebSockets();}
 send(ws,data){try{ws.send(JSON.stringify(data))}catch{}}
 emit(to,data){for(const ws of this.sockets())if(ws.deserializeAttachment()?.index===to)this.send(ws,data);}
 async fetch(request){
  const mode=new URL(request.url).searchParams.get('mode');const pair=new WebSocketPair();const [client,server]=Object.values(pair);
  let room=this.load();let error;
  if(mode==='create'){if(room||this.sockets().length)error='Room code already in use. Create a new room.';else room=createRoom();}
  else if(mode==='join'){if(!room||!this.sockets().length)error='Room not found. Check the code.';else if(room.started||room.players.length>=2)error='This room is full.';}
  else error='Invalid room action.';
  if(error){server.accept();this.send(server,{type:'error',message:error});server.close(1008,'Room unavailable');return new Response(null,{status:101,webSocket:client});}
  const index=room.players.length;room.players.push(index);this.ctx.acceptWebSocket(server);server.serializeAttachment({index});
  if(room.players.length===2){room.started=true;this.save(room);for(let i=0;i<2;i++)this.emit(i,{type:'start',state:room.states[i]});}
  else {this.save(room);this.send(server,{type:'waiting'});}
  await this.ctx.storage.setAlarm(Date.now()+30*60*1000);
  return new Response(null,{status:101,webSocket:client});
 }
 async webSocketMessage(ws,message){
  if(typeof message!=='string'||message.length>1024){ws.close(1008,'Invalid message');return;}
  const room=this.load(),i=ws.deserializeAttachment()?.index;if(!room||![0,1].includes(i))return;
  let m;try{m=JSON.parse(message)}catch{this.send(ws,{type:'error',message:'Invalid message.'});return;}
  const out=applyMessage(room,i,m);this.save(room);for(const e of out)this.emit(e.to,e.data);
  await this.ctx.storage.setAlarm(Date.now()+30*60*1000);
 }
 async webSocketClose(ws){this.leave(ws);}
 async webSocketError(ws){this.leave(ws);}
 leave(ws){const room=this.load();if(!room)return;this.sql.exec('DELETE FROM room');for(const peer of this.sockets()){if(peer!==ws&&!room.done)this.send(peer,{type:'left'});try{peer.close(1000,'Room ended')}catch{}}}
 async alarm(){const room=this.load();if(!room)return;this.sql.exec('DELETE FROM room');for(const ws of this.sockets()){this.send(ws,{type:'left'});try{ws.close(1000,'Room expired')}catch{}}}
}

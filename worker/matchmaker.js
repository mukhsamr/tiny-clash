import { DurableObject } from 'cloudflare:workers';

const EXPAND_MS=10_000;

export function findPair(entries,now){
 for(const first of entries){
  const candidates=entries.filter(second=>second!==first&&second.user.id!==first.user.id);
  candidates.sort((a,b)=>Math.abs(first.points-a.points)-Math.abs(first.points-b.points));
  const next=candidates[0];
  if(next&&(first.points===next.points||now-first.joinedAt>=EXPAND_MS))return [first,next];
 }
 return null;
}

export class Matchmaker extends DurableObject {
 async fetch(request){
  const user=JSON.parse(request.headers.get('X-TC-Identity'));
  const row=await this.env.DB.prepare('SELECT points FROM users WHERE id=?').bind(user.id).first();
  if(!row)return new Response('Account unavailable',{status:403});
  const [client,server]=Object.values(new WebSocketPair());
  for(const previous of this.ctx.getWebSockets()){
   if(previous.deserializeAttachment()?.user.id===user.id){
    previous.serializeAttachment(null);
    previous.close(1000,'Replaced by another search');
   }
  }
  this.ctx.acceptWebSocket(server);
  server.serializeAttachment({user,points:row.points,joinedAt:Date.now()});
  await this.match();
  return new Response(null,{status:101,webSocket:client});
 }

 async match(){
  const entries=this.ctx.getWebSockets()
   .filter(ws=>ws.readyState===1)
   .map(ws=>({...ws.deserializeAttachment(),ws}))
   .filter(entry=>entry.user)
   .sort((a,b)=>a.joinedAt-b.joinedAt);
  const now=Date.now();
  let pair;
  while((pair=findPair(entries,now))){
   for(const entry of pair){
    entries.splice(entries.indexOf(entry),1);
    entry.ws.serializeAttachment(null);
   }
   const code=crypto.randomUUID();
   try{
    const room=this.env.ROOMS.get(this.env.ROOMS.idFromName(code));
    const response=await room.fetch('https://room/reserve',{method:'POST',body:JSON.stringify(pair.map(entry=>entry.user.id))});
    if(!response.ok)throw Error('Could not reserve room');
    for(const {ws} of pair){
     try{ws.send(JSON.stringify({type:'matched',code}));ws.close(1000,'Match found');}catch{}
    }
   }catch{
    for(const {ws} of pair){
     try{ws.close(1011,'Could not create duel');}catch{}
    }
   }
  }
  const waiting=this.ctx.getWebSockets().map(ws=>ws.deserializeAttachment()).filter(Boolean);
  if(waiting.length>=2){
   const next=Math.min(...waiting.map(entry=>entry.joinedAt+EXPAND_MS));
   await this.ctx.storage.setAlarm(Math.max(Date.now()+1,next));
  }
 }

 webSocketMessage(ws){ws.close(1008,'Unexpected message');}
 async alarm(){await this.match();}
}

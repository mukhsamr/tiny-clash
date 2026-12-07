import {notifyAndroid} from './push.js';

const encoder=new TextEncoder();
const DAY=86400000, SESSION_AGE=30*DAY;
export const ANDROID_ORIGIN='https://tiny-clash.localhost';
export const androidRequest=req=>req.headers.get('Origin')===ANDROID_ORIGIN&&new URL(req.url).protocol==='https:';
export const allowedOrigin=req=>androidRequest(req)||req.headers.get('Origin')===new URL(req.url).origin;
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
export async function passwordHash(password,salt,pepper){
 if(!pepper||pepper.length<32)throw Error('AUTH_PEPPER missing or too short');
 const key=await crypto.subtle.importKey('raw',encoder.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const pre=await crypto.subtle.sign('HMAC',key,encoder.encode(password));
 const derived=await crypto.subtle.importKey('raw',pre,'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},derived,256));
}
export function sameHash(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
export const validUsername=s=>typeof s==='string'&&/^[A-Za-z0-9_]{3,20}$/.test(s);
export const validPassword=s=>typeof s==='string'&&s.length>=6&&s.length<=128;
const emailAddress=value=>{
 if(typeof value!=='string')return null;
 const email=value.trim().toLowerCase();
 return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;
};
const token=req=>{
 const cookies=req.headers.get('Cookie');
 return (androidRequest(req)?cookies?.match(/(?:^|;\s*)__Host-tc_android=([a-f0-9]{64})(?:;|$)/):cookies?.match(/(?:^|;\s*)tc_session=([a-f0-9]{64})(?:;|$)/))?.[1];
};
const cookie=(req,value,age)=>`${androidRequest(req)?'__Host-tc_android':'tc_session'}=${value}; Path=/; HttpOnly; SameSite=${androidRequest(req)?'None':'Lax'}; Max-Age=${age}${new URL(req.url).protocol==='https:'?'; Secure':''}`;
export function json(data,status=200,extra={}){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}})}
export async function identity(req,env,includeAvatar=false){
 const t=token(req);
 if(!t)return null;
 return env.DB.prepare(`SELECT u.id,u.username${includeAvatar?',u.avatar':''} FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`)
  .bind(await sha(t),Date.now()).first();
}
export async function limited(env,binding,key){return (await env[binding].limit({key})).success;}
const ip=req=>req.headers.get('CF-Connecting-IP')||'local';
async function body(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('Expected JSON');const reader=req.body?.getReader();if(!reader)throw Error('Missing body');let size=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw Error('Request too large')}parts.push(value)}const buf=new Uint8Array(size);let offset=0;for(const p of parts){buf.set(p,offset);offset+=p.length}return JSON.parse(new TextDecoder().decode(buf));}
async function newSession(req,env,user){
 const raw=random(32),sessionHash=await sha(raw),expires=Date.now()+SESSION_AGE;
 const insert=user.password_hash
  ?env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password_hash=?')
   .bind(sessionHash,expires,user.id,user.password_hash)
  :env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(sessionHash,user.id,expires);
 const statements=[insert];
 const old=token(req);
 if(old)statements.push(env.DB.prepare('DELETE FROM sessions WHERE token_hash=? AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=?)').bind(await sha(old),sessionHash));
 const [created]=await env.DB.batch(statements);
 if(!created.meta.changes)return json({error:'Your password changed. Sign in again.'},401);
 return json({user:{id:user.id,username:user.username}},200,{'Set-Cookie':cookie(req,raw,SESSION_AGE/1000)});
}
export function inviteRecipient(db,user,username){
 if(!user||!validUsername(username))return null;
 return db.prepare(`SELECT u.id FROM users u
  JOIN follows outgoing ON outgoing.follower_id=? AND outgoing.followed_id=u.id
  JOIN follows incoming ON incoming.follower_id=u.id AND incoming.followed_id=?
  WHERE u.username=?`).bind(user.id,user.id,username).first();
}
export async function accountApi(req,env,ctx){const url=new URL(req.url),path=url.pathname;
 if(req.method==='POST'&&!allowedOrigin(req))return json({error:'Forbidden origin.'},403);
 if(path==='/api/me'&&req.method==='GET')return json({user:await identity(req,env,true)});
 if(path==='/api/push-device'&&req.method==='POST'){
  const session=token(req);
  if(!androidRequest(req)||!session)return json({error:'Sign in on Android first.'},401);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  if(typeof data?.token!=='string'||!/^[A-Za-z0-9_:-]{20,1024}$/.test(data.token))return json({error:'Invalid device token.'},400);
  const sessionHash=await sha(session),now=Date.now();
  const [,result]=await env.DB.batch([
   env.DB.prepare('DELETE FROM android_push_devices WHERE session_hash=? AND token<>?').bind(sessionHash,data.token),
   env.DB.prepare(`INSERT INTO android_push_devices(token,session_hash)
    SELECT ?,token_hash FROM sessions WHERE token_hash=? AND expires_at>?
    ON CONFLICT(token) DO UPDATE SET session_hash=excluded.session_hash`).bind(data.token,sessionHash,now),
  ]);
  return result.meta.changes?json({ok:true}):json({error:'Sign in again.'},401);
 }
 if(path==='/api/auth/register'||path==='/api/auth/login'){
  if(req.method!=='POST')return json({error:'Method not allowed.'},405);
  if(!await limited(env,'AUTH_LIMIT',ip(req)))return json({error:'Too many attempts. Try again shortly.'},429);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  const {username,password}=data||{};
  const registering=path.endsWith('/register');
  const email=emailAddress(registering?data?.email:username);
  if(!validPassword(password)||!(validUsername(username)||(!registering&&email))){
   return json({error:'Enter a valid username or email and a 6–128 character password.'},400);
  }
  if(registering&&!email)return json({error:'Enter a valid email address.'},400);
  if(!await limited(env,'AUTH_LIMIT','name:'+await sha(username.trim().toLowerCase())))return json({error:'Too many attempts. Try again shortly.'},429);
  if(registering){
   const user={id:crypto.randomUUID(),username};
   const salt=random(16),hash=await passwordHash(password,salt,env.AUTH_PEPPER);
   const result=await env.DB.prepare('INSERT INTO users(id,username,email,password_hash,salt,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING')
    .bind(user.id,username,email,hash,salt,Date.now()).run();
   if(!result.meta.changes)return json({error:'Username or email is unavailable.'},409);
   return newSession(req,env,user);
  }
  const user=await env.DB.prepare(email?'SELECT id,username,password_hash,salt FROM users WHERE email=?':'SELECT id,username,password_hash,salt FROM users WHERE username=?')
   .bind(email??username).first();
  const hash=await passwordHash(password,user?.salt||'00000000000000000000000000000000',env.AUTH_PEPPER);
  if(!user||!sameHash(hash,user.password_hash))return json({error:'Incorrect username, email or password.'},401);
  return newSession(req,env,user);
 }
 if(path==='/api/auth/logout'&&req.method==='POST'){const t=token(req);if(t)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(t)).run();return json({ok:true},200,{'Set-Cookie':cookie(req,'',0)});}
 if(path==='/api/auth/delete'&&req.method==='POST'){
  const raw=token(req);
  if(!raw)return json({error:'Sign in first.'},401);
  const session=await sha(raw),db=env.DB;
  const user=await db.prepare('SELECT u.id,u.username,u.password_hash,u.salt FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?')
   .bind(session,Date.now()).first();
  if(!user)return json({error:'Sign in first.'},401);
  if(!await limited(env,'AUTH_LIMIT','delete:'+user.id))return json({error:'Too many attempts. Try again shortly.'},429);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  if(!validPassword(data?.password)||!sameHash(await passwordHash(data.password,user.salt,env.AUTH_PEPPER),user.password_hash))
   return json({error:'Incorrect password.'},401);
  const guard='EXISTS (SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires_at>?)';
  const confirmation=[session,user.id,Date.now()];
  const [, , ,removed]=await db.batch([
   db.prepare(`UPDATE matches SET p1_id=NULL,p1_name='Deleted player' WHERE p1_id=? AND ${guard}`).bind(user.id,...confirmation),
   db.prepare(`UPDATE matches SET p2_id=NULL,p2_name='Deleted player' WHERE p2_id=? AND ${guard}`).bind(user.id,...confirmation),
   db.prepare(`UPDATE tournaments SET summary=(
    SELECT json_set(tournaments.summary,'$.players',json_group_array(json(
     CASE WHEN json_extract(value,'$.accountId')=? OR (json_extract(value,'$.accountId') IS NULL
      AND json_extract(value,'$.bot')=0 AND json_extract(value,'$.name')=? COLLATE NOCASE)
      THEN json_remove(json_set(value,'$.name','Deleted player'),'$.accountId') ELSE value END)))
    FROM json_each(tournaments.summary,'$.players')
   ) WHERE ${guard} AND EXISTS (SELECT 1 FROM json_each(tournaments.summary,'$.players')
    WHERE json_extract(value,'$.accountId')=? OR (json_extract(value,'$.accountId') IS NULL
     AND json_extract(value,'$.bot')=0 AND json_extract(value,'$.name')=? COLLATE NOCASE))`)
    .bind(user.id,user.username,...confirmation,user.id,user.username),
   db.prepare(`DELETE FROM users WHERE id=? AND ${guard}`).bind(user.id,...confirmation)
  ]);
  if(!removed.meta.changes)return json({error:'Sign in first.'},401);
  return json({ok:true},200,{'Set-Cookie':cookie(req,'',0)});
 }
 if(path==='/api/tournament-active'&&req.method==='POST'){
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  if(!Array.isArray(data?.rooms)||data.rooms.length>15)return json({error:'Invalid room list.'},400);
  const codes=new Map();
  for(const room of data.rooms){
   if(typeof room?.code!=='string'||!(/^[A-HJ-NP-Z2-9]{8}$/).test(room.code)||
      typeof room.token!=='string'||!(/^[a-f0-9-]{36}$/i).test(room.token))continue;
   codes.set(room.code,room.token);
  }
  const user=await identity(req,env);
  if(user){
   const members=await env.DB.prepare('SELECT room_code FROM tournament_members WHERE user_id=? ORDER BY joined_at DESC LIMIT 25').bind(user.id).all();
   for(const member of members.results)if(!codes.has(member.room_code))codes.set(member.room_code,'');
  }
  const checked=await Promise.all([...codes].map(async([code,guestToken])=>{
   const room=env.TOURNAMENTS.get(env.TOURNAMENTS.idFromName(code));
   const response=await room.fetch(new Request('https://internal/active',{
    headers:{'X-TC-Identity':JSON.stringify(user),'X-TC-Guest':guestToken}
   }));
   if(response.status===404)return null;
   if(!response.ok)throw Error('Could not check tournament status.');
   return response.json();
  }));
  return json({rooms:checked.filter(Boolean)});
 }
 if(path==='/api/duel-invites'&&req.method==='GET'){
  const user=await identity(req,env);
  if(!user)return json({error:'Sign in first.'},401);
  const kind=url.searchParams.get('kind')==='tournament'?'tournament':'duel';
  const rows=await env.DB.prepare(`SELECT sender.username, invite.room_code AS code
   FROM duel_invites invite JOIN users sender ON sender.id=invite.sender_id
   JOIN follows outgoing ON outgoing.follower_id=? AND outgoing.followed_id=sender.id
   JOIN follows incoming ON incoming.follower_id=sender.id AND incoming.followed_id=?
   WHERE invite.recipient_id=? AND invite.kind=? AND invite.expires_at>? ORDER BY invite.expires_at DESC LIMIT 20`)
   .bind(user.id,user.id,user.id,kind,Date.now()).all();
  return json({invites:rows.results});
 }
 if(path==='/api/presence'&&req.method==='POST'){
  const session=token(req);
  if(!session)return json({error:'Sign in first.'},401);
  const now=Date.now();
  const result=await env.DB.prepare('UPDATE sessions SET seen_at=? WHERE token_hash=? AND expires_at>?')
   .bind(now,await sha(session),now).run();
  return result.meta.changes?json({ok:true}):json({error:'Sign in first.'},401);
 }
 if(path==='/api/friends/respond'&&req.method==='POST'){
  const user=await identity(req,env);
  if(!user)return json({error:'Sign in first.'},401);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  if(!validUsername(data?.username)||typeof data.accept!=='boolean')return json({error:'Invalid response.'},400);
  const sender=await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(data.username).first();
  if(!sender||sender.id===user.id)return json({error:'Player not found.'},404);
  const response=data.accept
   ?env.DB.prepare(`INSERT INTO follows(follower_id,followed_id)
    SELECT ?,follower_id FROM follows WHERE follower_id=? AND followed_id=? ON CONFLICT DO NOTHING`).bind(user.id,sender.id,user.id)
   :env.DB.prepare(`DELETE FROM follows WHERE follower_id=? AND followed_id=?
    AND NOT EXISTS (SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?)`).bind(sender.id,user.id,user.id,sender.id);
  await response.run();
  return json({ok:true});
 }
 if(path==='/api/friends'||path==='/api/friends/follow'){
  const user=await identity(req,env);
  if(!user)return json({error:'Sign in first.'},401);
  if(path.endsWith('/follow')){
   if(req.method!=='POST')return json({error:'Method not allowed.'},405);
   let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
   if(!validUsername(data?.username)||typeof data?.follow!=='boolean')return json({error:'Invalid follow request.'},400);
   const target=await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(data.username).first();
   if(!target||target.id===user.id)return json({error:'Player not found.'},404);
   const statement=data.follow
    ?'INSERT INTO follows(follower_id,followed_id) VALUES(?,?) ON CONFLICT DO NOTHING'
    :'DELETE FROM follows WHERE follower_id=? AND followed_id=?';
   const action=env.DB.prepare(statement).bind(user.id,target.id);
   if(data.follow&&env.FCM_SERVICE_ACCOUNT){
    const [result,back]=await env.DB.batch([action,env.DB.prepare('SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?').bind(target.id,user.id)]);
    if(result.meta.changes&&!back.results.length)ctx.waitUntil(notifyAndroid(env,target.id,'follow',user.username));
   }else await action.run();
   return json({ok:true});
  }
  if(req.method!=='GET')return json({error:'Method not allowed.'},405);
  const search=url.searchParams.get('username');
  if(search!==null&&!validUsername(search))return json({error:'Enter a valid username.'},400);
  const now=Date.now();
  const pending=search===null&&url.searchParams.get('pending')==='1';
  const query=pending?'incoming.follower_id IS NOT NULL AND outgoing.follower_id IS NULL':search===null
   ?'u.id IN (SELECT followed_id FROM follows WHERE follower_id=? UNION SELECT follower_id FROM follows WHERE followed_id=?)'
   :'u.username=? AND u.id<>?';
  const rows=await env.DB.prepare(`
   SELECT u.username, u.avatar, u.points, outgoing.follower_id IS NOT NULL AS following,
    incoming.follower_id IS NOT NULL AS followsYou,
    outgoing.follower_id IS NOT NULL AND incoming.follower_id IS NOT NULL AND EXISTS (
     SELECT 1 FROM sessions s WHERE s.user_id=u.id AND s.seen_at>? AND s.expires_at>?
    ) AS online
   FROM users u LEFT JOIN follows outgoing ON outgoing.follower_id=? AND outgoing.followed_id=u.id
   LEFT JOIN follows incoming ON incoming.followed_id=? AND incoming.follower_id=u.id
   WHERE ${query} ORDER BY (followsYou AND NOT following) DESC,online DESC,u.username
  `).bind(now-75000,now,user.id,user.id,...(pending?[]:[search??user.id,user.id])).all();
  return json({players:rows.results});
 }
 if(path==='/api/profile'&&req.method==='POST'){
  const user=await identity(req,env);
  if(!user)return json({error:'Sign in first.'},401);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  const username=typeof data?.username==='string'?data.username.trim():'';
  if(!validUsername(username))return json({error:'Use 3–20 letters, digits or underscores for your username.'},400);
  const avatar=data.avatar;
  if(!['rock','paper','scissors'].includes(avatar))return json({error:'Choose a valid avatar.'},400);
  const updated=await env.DB.prepare(`UPDATE users SET username=?,avatar=? WHERE id=?
   AND NOT EXISTS (SELECT 1 FROM users WHERE username=? AND id<>?)`)
   .bind(username,avatar,user.id,username,user.id).run();
  if(!updated.meta.changes)return json({error:'That username is already in use.'},409);
  return json({user:{...user,username,avatar}});
 }
 if(path==='/api/profile'&&req.method==='GET'){
  const user=await identity(req,env);if(!user)return json({error:'Sign in first.'},401);
  const before=url.searchParams.get('before');const cursor=before?.match(/^(\d{1,16}):([a-f0-9-]{36})$/);if(before&&!cursor)return json({error:'Invalid cursor.'},400);
  const date=cursor?Number(cursor[1]):Number.MAX_SAFE_INTEGER,id=cursor?cursor[2]:'~';
  const [profile,history]=await env.DB.batch([
   env.DB.prepare('SELECT username,avatar,created_at,played,wins,ranked_played,ranked_wins,points FROM users WHERE id=?').bind(user.id),
   env.DB.prepare(`SELECT id,ended_at,rounds,ranked,p2_name AS opponent,(drawn=0 AND winner=0) AS won,drawn,p1_damage AS damage FROM matches WHERE p1_id=? AND (ended_at,id)<(?,?) UNION ALL SELECT id,ended_at,rounds,ranked,p1_name AS opponent,(drawn=0 AND winner=1) AS won,drawn,p2_damage AS damage FROM matches WHERE p2_id=? AND (ended_at,id)<(?,?) ORDER BY ended_at DESC,id DESC LIMIT 21`).bind(user.id,date,id,user.id,date,id)]);
  const rows=history.results.slice(0,20),last=rows.at(-1);return json({profile:profile.results[0],history:rows,next:history.results.length>20?`${last.ended_at}:${last.id}`:null});
 }
 if(path==='/api/leaderboard'&&req.method==='GET'){
  const cache=caches.default,key=new Request(url.origin+'/api/leaderboard');const hit=await cache.match(key);if(hit)return hit;
  const rows=await env.DB.prepare('SELECT username,points,ranked_wins AS wins,ranked_played AS played FROM users WHERE ranked_played>0 ORDER BY points DESC,ranked_wins DESC,username ASC LIMIT 100').all();
  const res=json({players:rows.results},200,{'Cache-Control':'public, max-age=30'});ctx.waitUntil(cache.put(key,res.clone()));return res;
 }
 return json({error:'Not found.'},404);
}
export async function recordMatch(db,m){
 return db.prepare(`WITH players AS (
  SELECT ? AS p1,? AS p2
 ) INSERT INTO matches(id,ended_at,p1_id,p2_id,p1_name,p2_name,winner,ranked,rounds,p1_damage,p2_damage,drawn)
 SELECT ?,?,u1.id,u2.id,
  CASE WHEN p1 IS NULL THEN 'Guest' ELSE COALESCE(u1.username,'Deleted player') END,
  CASE WHEN p2 IS NULL THEN 'Guest' ELSE COALESCE(u2.username,'Deleted player') END,?,?,?,?,?,?
 FROM players LEFT JOIN users u1 ON u1.id=p1 LEFT JOIN users u2 ON u2.id=p2 WHERE 1
 ON CONFLICT(id) DO NOTHING`)
 .bind(m.players[0]?.id??null,m.players[1]?.id??null,m.id,m.endedAt,m.winner??0,m.ranked?1:0,m.rounds,m.damage[0],m.damage[1],m.winner===null?1:0).run();
}

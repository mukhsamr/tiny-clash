const encoder=new TextEncoder();
const DAY=86400000, SESSION_AGE=30*DAY;
const COOKIE='tc_session';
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
export const validPassword=s=>typeof s==='string'&&s.length>=12&&s.length<=128;
const token=req=>req.headers.get('Cookie')?.match(/(?:^|;\s*)tc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookie=(req,value,age)=>`${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(req.url).protocol==='https:'?'; Secure':''}`;
export function json(data,status=200,extra={}){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}})}
export async function identity(req,env){const t=token(req);if(!t)return null;return env.DB.prepare('SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').bind(await sha(t),Date.now()).first();}
export async function limited(env,binding,key){return (await env[binding].limit({key})).success;}
const ip=req=>req.headers.get('CF-Connecting-IP')||'local';
async function body(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('Expected JSON');const reader=req.body?.getReader();if(!reader)throw Error('Missing body');let size=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw Error('Request too large')}parts.push(value)}const buf=new Uint8Array(size);let offset=0;for(const p of parts){buf.set(p,offset);offset+=p.length}return JSON.parse(new TextDecoder().decode(buf));}
async function newSession(req,env,user){const raw=random(32);const statements=[env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await sha(raw),user.id,Date.now()+SESSION_AGE)];const old=token(req);if(old)statements.push(env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(old)));await env.DB.batch(statements);return json({user:{id:user.id,username:user.username}},200,{'Set-Cookie':cookie(req,raw,SESSION_AGE/1000)});}
export async function accountApi(req,env,ctx){const url=new URL(req.url),path=url.pathname;
 if(req.method==='POST'&&req.headers.get('Origin')!==url.origin)return json({error:'Forbidden origin.'},403);
 if(path==='/api/me'&&req.method==='GET')return json({user:await identity(req,env)});
 if(path==='/api/auth/register'||path==='/api/auth/login'){
  if(req.method!=='POST')return json({error:'Method not allowed.'},405);
  if(!await limited(env,'AUTH_LIMIT',ip(req)))return json({error:'Too many attempts. Try again shortly.'},429);
  let data;try{data=await body(req)}catch{return json({error:'Invalid request.'},400)}
  const {username,password}=data||{};if(!validUsername(username)||!validPassword(password))return json({error:'Use 3–20 letters, digits or underscores and a 12–128 character password.'},400);
  if(!await limited(env,'AUTH_LIMIT','name:'+username.toLowerCase()))return json({error:'Too many attempts. Try again shortly.'},429);
  if(path.endsWith('/register')){const user={id:crypto.randomUUID(),username};const salt=random(16),hash=await passwordHash(password,salt,env.AUTH_PEPPER);const result=await env.DB.prepare('INSERT INTO users(id,username,password_hash,salt,created_at) VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING').bind(user.id,username,hash,salt,Date.now()).run();if(!result.meta.changes)return json({error:'Username is unavailable.'},409);return newSession(req,env,user);}
  const user=await env.DB.prepare('SELECT id,username,password_hash,salt FROM users WHERE username=? COLLATE NOCASE').bind(username).first();const hash=await passwordHash(password,user?.salt||'00000000000000000000000000000000',env.AUTH_PEPPER);if(!user||!sameHash(hash,user.password_hash))return json({error:'Incorrect username or password.'},401);return newSession(req,env,user);
 }
 if(path==='/api/auth/logout'&&req.method==='POST'){const t=token(req);if(t)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(t)).run();return json({ok:true},200,{'Set-Cookie':cookie(req,'',0)});}
 if(path==='/api/profile'&&req.method==='GET'){
  const user=await identity(req,env);if(!user)return json({error:'Sign in first.'},401);
  const before=url.searchParams.get('before');const cursor=before?.match(/^(\d{1,16}):([a-f0-9-]{36})$/);if(before&&!cursor)return json({error:'Invalid cursor.'},400);
  const date=cursor?Number(cursor[1]):Number.MAX_SAFE_INTEGER,id=cursor?cursor[2]:'~';
  const [profile,history]=await env.DB.batch([
   env.DB.prepare('SELECT username,created_at,played,wins,ranked_played,ranked_wins,points FROM users WHERE id=?').bind(user.id),
   env.DB.prepare(`SELECT id,ended_at,rounds,ranked,p2_name AS opponent,(winner=0) AS won,p1_damage AS damage FROM matches WHERE p1_id=? AND (ended_at,id)<(?,?) UNION ALL SELECT id,ended_at,rounds,ranked,p1_name AS opponent,(winner=1) AS won,p2_damage AS damage FROM matches WHERE p2_id=? AND (ended_at,id)<(?,?) ORDER BY ended_at DESC,id DESC LIMIT 21`).bind(user.id,date,id,user.id,date,id)]);
  const rows=history.results.slice(0,20),last=rows.at(-1);return json({profile:profile.results[0],history:rows,next:history.results.length>20?`${last.ended_at}:${last.id}`:null});
 }
 if(path==='/api/leaderboard'&&req.method==='GET'){
  const cache=caches.default,key=new Request(url.origin+'/api/leaderboard');const hit=await cache.match(key);if(hit)return hit;
  const rows=await env.DB.prepare('SELECT username,points,ranked_wins AS wins,ranked_played AS played FROM users WHERE ranked_played>0 ORDER BY points DESC,ranked_wins DESC,username ASC LIMIT 100').all();
  const res=json({players:rows.results},200,{'Cache-Control':'public, max-age=30'});ctx.waitUntil(cache.put(key,res.clone()));return res;
 }
 return json({error:'Not found.'},404);
}
export async function recordMatch(db,m){return db.prepare('INSERT INTO matches(id,ended_at,p1_id,p2_id,p1_name,p2_name,winner,ranked,rounds,p1_damage,p2_damage) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(m.id,m.endedAt,m.players[0]?.id??null,m.players[1]?.id??null,m.players[0]?.username??'Guest',m.players[1]?.username??'Guest',m.winner,m.ranked?1:0,m.rounds,m.damage[0],m.damage[1]).run();}

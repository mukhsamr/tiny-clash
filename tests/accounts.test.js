import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {ANDROID_ORIGIN,accountApi,identity,recordMatch,passwordHash,validPassword,validUsername,sameHash} from '../worker/accounts.js';
function fixture(){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON;'+['0001_accounts.sql','0002_tournaments.sql','0003_account_email.sql','0004_friends.sql','0005_duel_invites.sql','0006_tournament_invites.sql','0007_tournament_members.sql','0008_profile_avatar.sql','0009_duel_points.sql','0010_android_push.sql'].map(name=>readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8')).join('\n'));const wrap=(sql,params=[])=>({isRead:sql.trimStart().startsWith('SELECT'),bind:(...p)=>wrap(sql,p),first:async()=>db.prepare(sql).get(...params)??null,all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>({meta:{changes:db.prepare(sql).run(...params).changes}})});const env={DB:{prepare:sql=>wrap(sql),batch:async statements=>{db.exec('BEGIN');try{const out=[];for(const s of statements){try{out.push(s.isRead?await s.all():await s.run())}catch(e){throw e}}db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}},AUTH_PEPPER:'test-only-pepper-not-for-production-12345',AUTH_LIMIT:{limit:async()=>({success:true})}};return {db,env};}
const request=(path,data,cookie,origin='https://tiny.test')=>new Request('https://tiny.test/api/'+path,{method:data===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
const register=async(env,username)=>{const response=await accountApi(request('auth/register',{username,email:username+'@example.test',password:'abc123'}),env,{});assert.equal(response.status,200);return {user:(await response.json()).user,cookie:response.headers.get('Set-Cookie').split(';')[0]};};
test('profile edits validate avatar and username and preserve account identity',async()=>{
 const {db,env}=fixture();
 try{
  const rocky=await register(env,'Rocky'),papy=await register(env,'Papy');
  const edit=(cookie,username,avatar)=>accountApi(request('profile',{username,avatar},cookie),env,{});
  const me=async(cookie)=>(await (await accountApi(request('me',undefined,cookie),env,{})).json()).user;
  assert.equal((await me(rocky.cookie)).avatar,'rock');
  assert.equal((await edit(undefined,'Snippy','scissors')).status,401);
  assert.equal((await edit(rocky.cookie,'Snippy','mystery')).status,400);
  assert.equal((await edit(rocky.cookie,'<Snippy>','scissors')).status,400);
  assert.equal((await edit(rocky.cookie,'PAPY','scissors')).status,409);
  assert.equal((await me(rocky.cookie)).avatar,'rock');
  assert.equal((await edit(rocky.cookie,'Snippy','scissors')).status,200);
  assert.deepEqual(await me(rocky.cookie),{id:rocky.user.id,username:'Snippy',avatar:'scissors'});
  assert.equal((await me(papy.cookie)).username,'Papy');
  assert.equal((await accountApi(request('auth/login',{username:'Snippy',password:'abc123'}),env,{})).status,200);
 }finally{db.close();}
});
test('mutual follows expose recent online sessions and unfollow removes visibility',async()=>{
 const {db,env}=fixture();
 try{
  const a=await register(env,'Rocky'),b=await register(env,'Papy');
  const call=(path,actor,data)=>accountApi(request(path,data,actor?.cookie),env,{});
  const players=async(path,actor)=>(await (await call(path,actor)).json()).players;
  assert.equal((await call('friends')).status,401);
  assert.equal((await call('friends/follow',a,{username:'Rocky',follow:true})).status,404);
  assert.equal((await call('profile',b,{username:'Papy',avatar:'paper'})).status,200);
  db.prepare('UPDATE users SET points=? WHERE id=?').run(7,b.user.id);
  assert.deepEqual(await players('friends?username=Papy',a),[{username:'Papy',avatar:'paper',points:7,following:0,followsYou:0,online:0}]);
  await call('presence',b,{});
  await call('friends/follow',a,{username:'papy',follow:true});
  await call('friends/follow',a,{username:'Papy',follow:true});
  assert.deepEqual(await players('friends',a),[{username:'Papy',avatar:'paper',points:7,following:1,followsYou:0,online:0}]);
  assert.deepEqual(await players('friends?pending=1',a),[]);
  assert.equal((await players('friends?pending=1',b))[0].username,'Rocky');
  assert.equal((await call('friends/respond',b,{username:'Rocky',accept:false})).status,200);
  assert.deepEqual(await players('friends?pending=1',b),[]);
  assert.equal((await call('friends/respond',b,{username:'Rocky',accept:true})).status,200);
  assert.deepEqual(await players('friends',b),[]);
  await call('friends/follow',a,{username:'Papy',follow:true});
  assert.equal((await call('friends/respond',b,{username:'Rocky',accept:true})).status,200);
  assert.equal((await call('friends/respond',b,{username:'Rocky',accept:false})).status,200);
  assert.deepEqual(await players('friends?pending=1',b),[]);
  assert.deepEqual(await players('friends?username=Papy',a),[{username:'Papy',avatar:'paper',points:7,following:1,followsYou:1,online:1}]);
  db.prepare('UPDATE sessions SET seen_at=? WHERE user_id=?').run(Date.now()-76000,b.user.id);
  assert.equal((await players('friends',a))[0].online,0);
  await call('presence',b,{});
  await call('auth/logout',b,{});
  assert.equal((await players('friends',a))[0].online,0);
  await call('friends/follow',a,{username:'Papy',follow:false});
  assert.deepEqual(await players('friends',a),[{username:'Papy',avatar:'paper',points:7,following:0,followsYou:1,online:0}]);
 }finally{db.close();}
});
test('registration requires a unique email and supports email and legacy username login',async()=>{
 const {db,env}=fixture();
 try{
  const call=(route,data)=>accountApi(request('auth/'+route,data),env,{});
  assert.equal((await call('register',{username:'Rocky',password:'abc123'})).status,400);
  const web=await register(env,'Rocky');
  assert.equal((await call('register',{username:'Papy',email:' ROCKY@example.test ',password:'abc123'})).status,409);
  const login=await call('login',{username:' ROCKY@example.test ',password:'abc123'});
  assert.equal(login.status,200);
  assert.deepEqual((await login.json()).user,web.user);
  db.prepare('UPDATE users SET email=NULL WHERE id=?').run(web.user.id);
  assert.equal((await call('login',{username:'Rocky',password:'abc123'})).status,200);
 }finally{db.close();}
});
test('Android signs into a web account with an origin-bound session',async()=>{
 const {db,env}=fixture();
 try{
  const web=await register(env,'Rocky');
  const login=await accountApi(request('auth/login',{username:'Rocky',password:'abc123'},undefined,ANDROID_ORIGIN),env,{});
  assert.equal(login.status,200);
  const cookie=login.headers.get('Set-Cookie');
  assert.match(cookie,/^__Host-tc_android=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=None; Max-Age=\d+; Secure$/);
  const session=cookie.split(';')[0];
  assert.deepEqual({...await identity(request('me',undefined,session,ANDROID_ORIGIN),env)},web.user);
  assert.equal(await identity(request('me',undefined,session),env),null);
  assert.equal(await identity(request('me',undefined,web.cookie,ANDROID_ORIGIN),env),null);
  assert.equal((await accountApi(request('auth/logout',{},session,ANDROID_ORIGIN),env,{})).status,200);
  assert.equal(await identity(request('me',undefined,session,ANDROID_ORIGIN),env),null);
  assert.deepEqual({...await identity(request('me',undefined,web.cookie),env)},web.user);
 }finally{db.close();}
});
test('password validation, salted and peppered digest',async()=>{assert(!validUsername('<script>'));assert(!validPassword('short'));const salt='a'.repeat(32);const a=await passwordHash('LongPassword123!',salt,'a'.repeat(32));assert.equal(a.length,64);assert(sameHash(a,await passwordHash('LongPassword123!',salt,'a'.repeat(32))));assert(!sameHash(a,await passwordHash('LongPassword123!',salt,'b'.repeat(32))));});
test('register, login, duplicate, session logout and cross-origin rejection',async()=>{const {db,env}=fixture();const a=await register(env,'Rocky');assert.equal((await identity(request('me',undefined,a.cookie),env)).username,'Rocky');assert.equal(db.prepare('SELECT token_hash FROM sessions').get().token_hash.length,64);assert(!a.cookie.includes(db.prepare('SELECT token_hash FROM sessions').get().token_hash));assert.equal((await accountApi(request('auth/register',{username:'rocky',email:'other@example.test',password:'LongPassword123!'}),env,{})).status,409);assert.equal((await accountApi(request('auth/login',{username:'Rocky',password:'WrongPassword123!'}),env,{})).status,401);assert.equal((await accountApi(request('auth/login',{username:'rocky',password:'abc123'}),env,{})).status,200);assert.equal((await accountApi(request('auth/logout',{},a.cookie,'https://evil.test'),env,{})).status,403);assert.equal((await accountApi(request('auth/logout',{},a.cookie),env,{})).status,200);assert.equal(await identity(request('me',undefined,a.cookie),env),null);db.close();});
test('real SQL: idempotent match record, guest casual history, ranked points and pagination',async()=>{const {db,env}=fixture();const a=await register(env,'Rocky'),b=await register(env,'Papy');const record={id:crypto.randomUUID(),endedAt:Date.now(),players:[a.user,b.user],winner:0,ranked:true,rounds:5,damage:[100,60]};await recordMatch(env.DB,record);await recordMatch(env.DB,record);await recordMatch(env.DB,{...record,id:crypto.randomUUID(),players:[a.user,null],ranked:false,winner:1});const p=db.prepare('SELECT played,wins,points,ranked_played FROM users WHERE id=?').get(a.user.id);assert.deepEqual({...p},{played:2,wins:1,points:1,ranked_played:1});for(let i=0;i<20;i++)await recordMatch(env.DB,{...record,id:crypto.randomUUID(),endedAt:record.endedAt-i-1,players:[null,a.user],ranked:false,winner:0});const first=await (await accountApi(request('profile',undefined,a.cookie),env,{})).json();assert.equal(first.history.length,20);assert(first.next);const next=await (await accountApi(request('profile?before='+encodeURIComponent(first.next),undefined,a.cookie),env,{})).json();assert.equal(next.history.length,2);assert.equal(new Set([...first.history,...next.history].map(x=>x.id)).size,22);assert.equal(db.prepare('SELECT username FROM users WHERE ranked_played>0 ORDER BY points DESC,ranked_wins DESC,username ASC LIMIT 1').get().username,'Rocky');assert.equal((await accountApi(request('profile'),env,{})).status,401);db.close();});

test('account deletion verifies the password, revokes every session and anonymizes shared results',async()=>{
 const {db,env}=fixture();
 try{
  const a=await register(env,'Rocky'),b=await register(env,'Papy');
  const call=(path,data,cookie=a.cookie,origin)=>accountApi(request(path,data,cookie,origin),env,{});
  const login=await call('auth/login',{username:'Rocky',password:'abc123'},'',ANDROID_ORIGIN);
  const androidCookie=login.headers.get('Set-Cookie').split(';')[0];
  await call('friends/follow',{username:'Papy',follow:true});
  db.prepare("INSERT INTO duel_invites(id,sender_id,recipient_id,room_code,expires_at) VALUES('invite',?,?,'ABCDE',?)").run(a.user.id,b.user.id,Date.now()+1000);
  db.prepare("INSERT INTO tournament_members VALUES(?,'ABCDEFGH',0)").run(a.user.id);
  db.prepare("INSERT INTO tournaments VALUES('ABCDEFGH',0,?)").run(JSON.stringify({players:[
   {id:1,name:'OldRocky',bot:false,accountId:a.user.id},{id:2,name:'Papy',bot:false,accountId:b.user.id}
  ]}));
  const match={id:'first',endedAt:0,players:[a.user,b.user],winner:1,ranked:true,rounds:5,damage:[20,100]};
  await recordMatch(env.DB,match);
  assert.equal((await call('auth/delete',{password:'incorrect'})).status,401);
  assert.equal((await call('auth/delete',{password:'abc123'},a.cookie,'https://other.test')).status,403);
  const deleted=await call('auth/delete',{password:'abc123'});
  assert.equal(deleted.status,200);
  assert.match(deleted.headers.get('Set-Cookie'),/Max-Age=0/);
  assert.equal(await identity(request('me',undefined,androidCookie,ANDROID_ORIGIN),env),null);
  for(const table of ['follows','duel_invites','tournament_members']){
   assert.equal(db.prepare('SELECT COUNT(*) AS total FROM '+table).get().total,0);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM users').get().total,1);
  await recordMatch(env.DB,{...match,id:'late'});
  for(const row of db.prepare('SELECT p1_id,p1_name,p2_id FROM matches').all()){
   assert.equal(row.p1_id,null);
   assert.equal(row.p1_name,'Deleted player');
   assert.equal(row.p2_id,b.user.id);
  }
  const {players}=JSON.parse(db.prepare('SELECT summary FROM tournaments').get().summary);
  assert.deepEqual(players[0],{id:1,name:'Deleted player',bot:false});
  assert.equal(players[1].name,'Papy');
 }finally{db.close();}
});

test('Android device tokens rotate and are removed with the signed-in session',async()=>{
 const {db,env}=fixture();
 try{
  await register(env,'Rocky');
  const android=(path,data,cookie)=>accountApi(request(path,data,cookie,ANDROID_ORIGIN),env,{});
  const login=await android('auth/login',{username:'Rocky',password:'abc123'});
  const cookie=login.headers.get('Set-Cookie').split(';')[0];
  const token='device_token_example_0001';
  const rotated='device_token_example_0002';
  assert.equal((await android('push-device',{token})).status,401);
  assert.equal((await android('push-device',{token:'invalid'},cookie)).status,400);
  assert.equal((await android('push-device',{token},cookie)).status,200);
  assert.equal((await android('push-device',{token:rotated},cookie)).status,200);
  assert.deepEqual(db.prepare('SELECT token FROM android_push_devices').all().map(row=>row.token),[rotated]);
  assert.equal((await android('auth/logout',{},cookie)).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM android_push_devices').get().count,0);
 }finally{db.close();}
});

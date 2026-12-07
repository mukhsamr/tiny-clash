const oauthUrl='https://oauth2.googleapis.com/token';
let credentials,accessToken;
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const encode=value=>base64url(new TextEncoder().encode(JSON.stringify(value)));

async function authorize(account){
 const iat=Math.floor(Date.now()/1000);
 const assertion=encode({alg:'RS256',typ:'JWT'})+'.'+encode({
  iss:account.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:oauthUrl,iat,exp:iat+3600
 });
 const pem=account.private_key.replace(/-----[^-]+-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),
  {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(assertion));
 const response=await fetch(oauthUrl,{method:'POST',body:new URLSearchParams({
  grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:assertion+'.'+base64url(new Uint8Array(signature))
 }),signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('FCM authorization failed');
 const data=await response.json();
 return {token:data.access_token,expires:iat+data.expires_in-60};
}

export async function notifyAndroid(env,recipient,kind,sender){
 if(!env.FCM_SERVICE_ACCOUNT)return;
 try{
  const {results:devices}=await env.DB.prepare(`SELECT d.token,d.session_hash FROM android_push_devices d
   JOIN sessions s ON s.token_hash=d.session_hash WHERE s.user_id=? AND s.expires_at>?`).bind(recipient,Date.now()).all();
  if(!devices.length)return;
  if(credentials!==env.FCM_SERVICE_ACCOUNT){credentials=env.FCM_SERVICE_ACCOUNT;accessToken=null;}
  const account=JSON.parse(credentials);
  if(!/^[a-z0-9-]+$/.test(account.project_id))throw Error('Invalid Firebase project ID');
  if(!accessToken||accessToken.expires<=Date.now()/1000)accessToken=await authorize(account);
  const follow=kind==='follow';
  const sends=await Promise.allSettled(devices.map(async device=>{
   const response=await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,{
    method:'POST',headers:{Authorization:'Bearer '+accessToken.token,'Content-Type':'application/json'},
    signal:AbortSignal.timeout(8000),body:JSON.stringify({message:{
     token:device.token,
     notification:{title:follow?'New follower':'Duel invitation',body:sender+(follow?' followed you.':' invited you to a duel.')},
     data:{kind,recipient},android:{ttl:follow?'86400s':'300s',priority:'high'}
    }})
   });
   if(response.ok)return;
   const error=await response.json();
   if(error.error?.details?.some(detail=>detail.errorCode==='UNREGISTERED')){
    await env.DB.prepare('DELETE FROM android_push_devices WHERE token=? AND session_hash=?').bind(device.token,device.session_hash).run();
    return;
   }
   throw Error('FCM delivery failed');
  }));
  if(sends.some(send=>send.status==='rejected'))console.error('Tiny Clash could not deliver an Android notification.');
 }catch{
  console.error('Tiny Clash could not prepare Android notifications.');
 }
}

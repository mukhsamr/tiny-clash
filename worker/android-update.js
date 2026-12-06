import {json} from './accounts.js';

export function androidUpdate(request,env){
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET','Cache-Control':'no-store'}});
 const version=env.ANDROID_UPDATE_VERSION_CODE;
 const download=env.ANDROID_UPDATE_URL;
 if(!version&&!download)return json({minimumVersionCode:0});

 const minimumVersionCode=Number(version);
 let url;
 try{url=new URL(download);}catch{}
 if(!/^\d+$/.test(version)||!Number.isSafeInteger(minimumVersionCode)||minimumVersionCode<1||
    url?.protocol!=='https:'||url.username||url.password){
  return json({error:'Android update information is unavailable.'},503);
 }
 return json({minimumVersionCode,downloadUrl:url.href});
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {androidUpdate} from '../worker/android-update.js';

const request=new Request('https://game.example/api/android-update');

test('Android update policy is public, uncached, and uses the configured version code',async()=>{
 const inactive=androidUpdate(request,{});
 assert.deepEqual(await inactive.json(),{minimumVersionCode:0});
 const active=androidUpdate(request,{ANDROID_UPDATE_VERSION_CODE:'3',ANDROID_UPDATE_URL:'https://game.example/tiny-clash.apk'});
 assert.equal(active.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await active.json(),{minimumVersionCode:3,downloadUrl:'https://game.example/tiny-clash.apk'});
});

test('Android update policy rejects partial or unsafe release settings',()=>{
 for(const settings of [
  {ANDROID_UPDATE_VERSION_CODE:'3'},
  {ANDROID_UPDATE_URL:'https://game.example/tiny-clash.apk'},
  {ANDROID_UPDATE_VERSION_CODE:'2.5',ANDROID_UPDATE_URL:'https://game.example/tiny-clash.apk'},
  {ANDROID_UPDATE_VERSION_CODE:'3',ANDROID_UPDATE_URL:'http://game.example/tiny-clash.apk'},
 ])assert.equal(androidUpdate(request,settings).status,503);
});

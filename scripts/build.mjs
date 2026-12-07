import {access,readFile,writeFile,mkdir} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [icons,markup,css,engine,tournament,game]=await Promise.all(['src/lib/lucide-icons.svg','src/lib/game-markup.html','src/lib/game.css','src/lib/engine.js','src/lib/tournament.js','src/lib/game.js'].map(read));
const inlineModule=source=>source.replace(/^(?:import |export \{).*\r?\n/gm,'').replaceAll('export ','');
const configuredOrigin=process.env.TINY_CLASH_API_ORIGIN;
const apiOrigin=configuredOrigin?new URL(configuredOrigin):null;
if(apiOrigin&&(apiOrigin.protocol!=='https:'||apiOrigin.username||apiOrigin.password||apiOrigin.href!==apiOrigin.origin+'/')){
 throw Error('TINY_CLASH_API_ORIGIN must be an HTTPS origin');
}
const js=[engine,tournament,game].map(inlineModule).join('\n');
const androidPush=await access(new URL('../android/app/google-services.json',import.meta.url)).then(()=>true,()=>false);
const screenshotLibrary=await readFile(new URL(import.meta.resolve('html2canvas/dist/html2canvas.min.js')),'utf8');
const html=(styles,logo)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff8ef"><link rel="icon" type="image/svg+xml" href="${logo}"><title>Tiny Clash — Small heroes. Big battles.</title><style>html,body{margin:0;min-height:100%;background:#fff8ef}${styles}</style></head><body>${icons}${markup}<script>${screenshotLibrary}</script><script type="module">${js}\ninitGame(document.getElementById('tiny-clash'),{androidApiOrigin:${JSON.stringify(apiOrigin?.origin??'')},androidPush:${androidPush}});</script></body></html>`;
const logoPath='./tiny-clash.svg';
const standaloneLogo='data:image/svg+xml;base64,'+Buffer.from(await read('public/tiny-clash.svg')).toString('base64');
const webCss=css.replaceAll('../../public/fonts/','./fonts/');
const standaloneFonts=await Promise.all(['fredoka','nunito'].map(async name=>{
 const font=await readFile(new URL('../public/fonts/'+name+'.woff2',import.meta.url));
 const license=await read('public/fonts/'+name+'-OFL.txt');
 return {name,source:'data:font/woff2;base64,'+font.toString('base64'),license};
}));
let standaloneCss=webCss;
for(const {name,source,license} of standaloneFonts){
 standaloneCss=standaloneCss.replace('./fonts/'+name+'.woff2',source)+'\n/* '+license+' */';
}
await mkdir(new URL('../public/',import.meta.url),{recursive:true});
await Promise.all([
 writeFile(new URL('../public/index.html',import.meta.url),html(webCss,logoPath)),
 writeFile(new URL('../tiny-clash.html',import.meta.url),html(standaloneCss,standaloneLogo))
]);

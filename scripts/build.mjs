import {readFile,writeFile,mkdir} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [markup,css,engine,game]=await Promise.all(['src/lib/game-markup.html','src/lib/game.css','src/lib/engine.js','src/lib/game.js'].map(read));
const js=engine.replaceAll('export ','')+'\n'+game.replace(/^import .*\nexport .*\n/,'').replaceAll('export ','');
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff8ef"><title>Tiny Clash — Small heroes. Big battles.</title><style>html,body{margin:0;min-height:100%;background:#fff8ef}${css}</style></head><body>${markup}<script type="module">${js}\ninitGame(document.getElementById('tiny-clash'));</script></body></html>`;
await mkdir(new URL('../public/',import.meta.url),{recursive:true});await Promise.all(['public/index.html','tiny-clash.html'].map(p=>writeFile(new URL('../'+p,import.meta.url),html)));

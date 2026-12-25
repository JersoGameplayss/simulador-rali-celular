// Monta uma planta em 3D com as folhas, cascas e galhos escaneados do Poly Haven (CC0) e a fotografa, recortada, com a luz do céu e a do sol.
//   TRES=pasta/do/three PH=pasta/do/polyhaven node ferramentas/plantas/assa.mjs ferramentas/plantas/de_lado.mjs destino "nome|altura em pontos|luzes|expressão" ...
//   (de_cima.mjs: "nome|pontos por metro|luzes|expressão", a planta vista de cima)
// A expressão devolve um THREE.Group e usa o que plantas.js e especies.js põem em window: arvoreAlta(), embauba(), jucara(), feto(), hortensia()...
// Em PH/ ficam os modelos (<nome>/<nome>.gltf) e, em PH/t/, as fotos de casca. O resultado é o que ferramentas/graciosa_texturas.py lê em ASSADO.
import {createRequire} from 'module'; import fs from 'fs'; import path from 'path'; import http from 'http'; import {fileURLToPath} from 'url';
const {chromium}=createRequire(import.meta.url)('playwright'), AQUI=path.dirname(fileURLToPath(import.meta.url))+'/', TRES=(process.env.TRES||path.join(AQUI,'../../node_modules/three'))+'/', PH=process.env.PH+'/';
const TY={'.js':'text/javascript','.html':'text/html','.json':'application/json','.gltf':'model/gltf+json','.jpg':'image/jpeg','.png':'image/png'};
const M=[['/three/',TRES+'build/'],['/addons/',TRES+'examples/jsm/'],['/ph/',PH],['/a/',AQUI]];
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]); if(u==='/'){r.writeHead(200,{'content-type':'text/html'});return r.end(`<script type="importmap">{"imports":{"three":"/three/three.module.js","three/addons/":"/addons/"}}</script><script type="module" src="/a/pagina.js"></script>`)}
 const m=M.find(([p])=>u.startsWith(p)); if(!m||u.includes('..')){r.writeHead(404);return r.end()} const p=m[1]+u.slice(m[0].length); fs.stat(p,(e,s)=>{if(e){r.writeHead(404);return r.end()} r.writeHead(200,{'content-type':TY[path.extname(p)]||'application/octet-stream','content-length':s.size}); fs.createReadStream(p).pipe(r)})}); await new Promise(o=>srv.listen(0,o));
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--max-old-space-size=8192']});
try{const pg=await b.newPage(); pg.on('pageerror',e=>console.log('ERRO',e.message)); pg.on('console',m=>{const t=m.text(); if(!/GPU stall|Failed to load/.test(t))console.log(t.slice(0,300))});
 await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForFunction(()=>window.pronto,null,{timeout:20000}); const f=(await import(path.resolve(process.argv[2]))).default; await f(pg,process.argv.slice(3),(n,u)=>fs.writeFileSync(n,Buffer.from(u.split(',')[1],'base64')));
}finally{await b.close();srv.close()}

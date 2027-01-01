// The website for the checks: files as they are, and api/ as Vercel runs it, with storage that lives in memory. PORT, then off to run without storage.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const port=+process.argv[2],root=process.cwd(),kv=new Map(),TYPE={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png',ttf:'font/ttf',woff:'font/woff',woff2:'font/woff2',wasm:'application/wasm',gz:'application/gzip',txt:'text/plain',xml:'text/xml',pdf:'application/pdf'};
const live=k=>{const v=kv.get(k);if(v&&v.e<Date.now()){kv.delete(k);return}return v},run=([c,k,v,,s])=>{const h=live(k);if(c==='GET')return h?h.v:null;if(c==='SET'){kv.set(k,{v:String(v),e:s?Date.now()+s*1000:Infinity});return'OK'}if(c==='INCR'){const n=+(h?.v||0)+1;kv.set(k,{v:String(n),e:h?.e||Infinity});return n}if(c==='EXPIRE'){if(h)h.e=Date.now()+v*1000;return h?1:0}if(c==='DEL')return kv.delete(k)?1:0;throw Error('unknown '+c)};
if(process.argv[3]!=='off'){process.env.KV_REST_API_URL='http://localhost:'+port+'/_kv';process.env.KV_REST_API_TOKEN='test'}
// storage answers in place: asking this same server over the network could wait past api/c.mjs's 5 seconds on a busy Mac
const net=globalThis.fetch;globalThis.fetch=(u,o)=>String(u)===process.env.KV_REST_API_URL+'/pipeline'?Promise.resolve(Response.json(JSON.parse(o.body).map(x=>({result:run(x)})))):net(u,o);
const api=fs.existsSync('api/c.mjs')?await import(pathToFileURL(path.join(root,'api/c.mjs'))):null;
http.createServer(async(q,s)=>{try{
  const u=new URL(q.url,'http://localhost:'+port),c=[];for await(const x of q)c.push(x);const body=Buffer.concat(c);
  if(u.pathname==='/_kv/ttl'){s.end(String(Math.round(((live(u.searchParams.get('k'))?.e||0)-Date.now())/1000)));return}
  const m=/^\/c\/([^/]+)$/.exec(u.pathname);if(api&&(m||u.pathname==='/api/c')){if(m)u.searchParams.set('id',m[1]);const f=api[q.method];if(!f){s.writeHead(405);s.end();return}const r=await f(new Request(u,{method:q.method,headers:q.headers,body:q.method==='POST'?body:undefined}));s.writeHead(r.status,Object.fromEntries(r.headers));s.end(Buffer.from(await r.arrayBuffer()));return}
  let f=path.join(root,decodeURIComponent(u.pathname));if(!f.startsWith(root)||u.pathname.startsWith('/api/'))throw 0;if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)&&fs.existsSync(f+'.html'))f+='.html';
  const b=fs.readFileSync(f);s.writeHead(200,{'Content-Type':TYPE[f.split('.').pop()]||'application/octet-stream','Cache-Control':'public, max-age=0, must-revalidate','Content-Length':b.length});s.end(q.method==='HEAD'?undefined:b);
}catch{s.writeHead(404);s.end('not found')}}).listen(port,'localhost');

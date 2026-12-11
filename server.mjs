// Static server + optional CoinGecko proxy. COINGECKO_API_KEY stays server-side.
import http from 'node:http'; import {readFile} from 'node:fs/promises'; import {extname,join} from 'node:path';
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.md':'text/plain'};
http.createServer(async(req,res)=>{
  if(req.url.startsWith('/api/coingecko/')){
    const path=req.url.replace('/api/coingecko/','');
    const r=await fetch(`https://pro-api.coingecko.com/api/v3/${path}`,{headers:process.env.COINGECKO_API_KEY?{'x-cg-pro-api-key':process.env.COINGECKO_API_KEY}:{}});
    res.writeHead(r.status,{'content-type':'application/json'}); return res.end(await r.text());
  }
  const file=req.url==='/'?'index.html':req.url.slice(1);
  try{const body=await readFile(join(process.cwd(),file));res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});res.end(body)}
  catch{res.writeHead(404);res.end('not found')}
}).listen(process.env.PORT||8787,()=>console.log('TailCheck Agent http://localhost:'+(process.env.PORT||8787)));

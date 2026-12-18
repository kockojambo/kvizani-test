import game from './game.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import {execFile} from 'node:child_process'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./rooms.sql',import.meta.url),'utf8'))
const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)||null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}}}}
const layout=readFileSync(new URL('./layout.css',import.meta.url),'utf8')
const port=Number(process.env.PORT||8787)
let nets={};try{nets=networkInterfaces()}catch{};const addresses=Object.values(nets).flat().filter(a=>a.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
const host=process.env.RENDER_EXTERNAL_URL
createServer(async(req,res)=>{
try{
const origin=host||'http://'+req.headers.host
if(!host&&!['localhost','127.0.0.1',...addresses.map(a=>a.address)].some(a=>req.headers.host===a+':'+port)){res.writeHead(403).end();return}
let body=''
for await(const b of req.setEncoding('utf8')){body+=b;if(body.length>65536){res.writeHead(413).end();return}}
const response=await game.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,body:body||undefined}),env)
if(new URL(origin+req.url).pathname==='/club.css' && response.status===200 && req.method==='GET'){const css=await response.text()+String.fromCharCode(10)+layout;res.writeHead(200,{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-cache'});res.end(css);return}
res.writeHead(response.status,Object.fromEntries(response.headers))
res.end(Buffer.from(await response.arrayBuffer()))
}catch{res.writeHead(400).end()}
}).listen(port,'0.0.0.0',()=>{
const links=host?[host]:addresses.map(a=>'http://'+a.address+':'+port)
console.log('Ведущий — откройте адрес вашей сети:',links,'Остановить игру — Ctrl+C')
if(!host&&process.platform==='darwin'&&links.length)execFile('open',[links[0]+'/play/'])
})
setInterval(()=>db.prepare('DELETE FROM game_rooms WHERE expires < ?').run(Date.now()),3600000).unref()

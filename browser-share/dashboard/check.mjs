import {DatabaseSync} from 'node:sqlite'
import {strict as assert} from 'node:assert'
import worker from './bundle.mjs'
const db=new DatabaseSync(':memory:')
const DB={prepare(sql){let a=[];return {bind(...v){a=v;return this},run(){return {meta:db.prepare(sql).run(...a)}},first(){return db.prepare(sql).get(...a)}}},batch(q){return q.map(z=>z.run())}}
const origin='https://share.heyluckyme.com'
const post=async (op,data,owner='f'.repeat(32))=>{
 const body=JSON.stringify({op,data,owner,id:'a'.repeat(64)})
 return worker.fetch(new Request(origin+'/pair',{method:'POST',headers:{origin,'Content-Length':String(body.length),'Content-Type':'application/json'},body}),{DB})
}
for(let p of ['/', '/app.js','/qr.js']){
 const s=await(await worker.fetch(new Request(origin+p),{DB})).text()
 if(p!='/')new Function(s)
 else assert(s.includes('id="demo"'))
}
const a='q'.repeat(400),b='j'.repeat(400)
assert.equal((await post('offer',a)).status,200)
assert.equal(await(await post('read')).text(),a)
assert.equal(await(await post('poll')).text(),'')
assert.equal((await post('answer',b)).status,200)
assert.equal((await post('answer',b)).status,409)
assert.equal((await post('read')).status,409)
await post('delete',null,'wrong')
assert.equal(await(await post('poll')).text(),b)
await post('delete')
assert.equal((await post('read')).status,410)
console.log('D1 pairing mock OK')

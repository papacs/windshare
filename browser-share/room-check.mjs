import assert from 'node:assert/strict'
import {Room} from './worker.js'
class Sock {
 readyState=1; messages=[]
 send(m){this.messages.push(m)}
 accept(){}
 close(code,why){this.readyState=3;this.reason=why}
 serializeAttachment(a){this.a=a}
 deserializeAttachment(){return this.a}
}
globalThis.WebSocketPair=class {constructor(){return [new Sock(),new Sock()]}}
globalThis.Response=class {constructor(_,opts){this.ws=opts.webSocket}}
const sockets=[]
let room=new Room({getWebSockets(tag){return sockets.filter(s=>!tag||s.tag===tag)},acceptWebSocket(s,[tag]){s.tag=tag;sockets.push(s)}})
async function join(role){await room.fetch({url:'https://example.org/join/a/'+role})}
await join('receive');assert.equal(sockets.length,0)
await join('send');await join('receive');await join('receive');assert.equal(sockets.length,2)
assert.deepEqual(sockets[0].messages,['ready','peer'])
room.webSocketMessage(sockets[0],'abc');assert.deepEqual(sockets[1].messages,['abc'])
room.webSocketMessage(sockets[1],'xyz');assert.equal(sockets[0].messages.at(-1),'xyz')
room.webSocketMessage(sockets[1],'x'.repeat(24577));assert.equal(sockets[1].reason,'limit')
room.webSocketClose(sockets[1]);assert.equal(sockets[0].reason,'end')
console.log('Room mock passed')

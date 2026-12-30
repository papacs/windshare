// Signaling only. Neither the link fragment nor any file is sent to this service.
export default {
  async fetch(req,env) {
    const u=new URL(req.url), match=u.pathname.match(/^\/join\/([a-f0-9]{64})\/(send|receive)$/)
    if(!match || req.headers.get('Origin')!==u.origin || req.headers.get('Upgrade')?.toLowerCase()!=='websocket')
      return new Response('Not found',{status:404})
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(req)
  }
}
export class Room {
  constructor(ctx){this.ctx=ctx}
  async fetch(req){
    const role=new URL(req.url).pathname.split('/').pop()
    const [client,s]=Object.values(new WebSocketPair())
    const sender=this.ctx.getWebSockets('send').find(x=>x.readyState===1)
    const busy=this.ctx.getWebSockets(role).some(x=>x.readyState===1)
    if(busy || (role==='receive'&&!sender)){
      s.accept()
      s.close(4001,busy?'busy':'offline')
    } else {
      this.ctx.acceptWebSocket(s,[role])
      s.serializeAttachment({count:0,role})
      if(role==='send') s.send('ready')
      else sender.send('peer')
    }
    return new Response(null,{status:101,webSocket:client})
  }
  webSocketMessage(s,msg){
    const a=s.deserializeAttachment()
    if(typeof msg!=='string'||msg.length>24576||++a.count>80){s.close(1008,'limit');return}
    s.serializeAttachment(a)
    for(const other of this.ctx.getWebSockets()) if(other!==s&&other.readyState===1) other.send(msg)
  }
  webSocketClose(s){
    for(const other of this.ctx.getWebSockets()) if(other.readyState===1) other.close(1000,'end')
    if(s.readyState<2)s.close(1000,'end')
  }
  webSocketError(s){this.webSocketClose(s)}
}

'use strict'
const $=id=>document.getElementById(id), say=t=>$('status').textContent=t
const enc=new TextEncoder(), dec=new TextDecoder(), random=n=>crypto.getRandomValues(new Uint8Array(n))
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
const size=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':n<1073741824?(n/1048576).toFixed(1)+' MB':(n/1073741824).toFixed(2)+' GB'
let sender, files=[], ws, pc, ch, timer, active, rows=[], stopped=false, wake, connected=false, sequence=Promise.resolve()
const urls=[], bufferLimit=256*1024*1024
let retained=0
function tab(send){
  $('send').hidden=!send;$('receive').hidden=send
  $('sendTab').ariaSelected=String(send);$('recvTab').ariaSelected=String(!send);say('')
}
$('sendTab').onclick=()=>tab(true);$('recvTab').onclick=()=>tab(false)
$('drop').onclick=()=>$('picker').click()
$('picker').onchange=e=>start([...e.target.files])
for(const name of ['dragover','dragleave','drop']) document.addEventListener(name,e=>{
  e.preventDefault();document.body.classList.toggle('drag',name==='dragover')
  if(name==='drop'&&!$('send').hidden)start([...e.dataTransfer.files])
})
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('url').value);$('copy').textContent='已复制'}
  catch{$('url').select();say('请长按或按 Ctrl+C 复制链接')}
}
$('reset').onclick=()=>location.replace(location.pathname+'?new='+Date.now())
$('join').onclick=()=>{
  try{let u=new URL($('address').value.trim());if(u.origin===location.origin&&/^#s=[a-f0-9]{32}$/.test(u.hash)){
    history.replaceState(null,'','/'+u.hash);return start(null,u.hash.slice(3))
  }}catch{}
  say('请粘贴本站生成的完整链接，包含 #s= 后面的内容。')
}
$('address').onkeydown=e=>{if(e.key==='Enter')$('join').click()}
function qr(link){
  const q=new QR(0,0);q.addData(link);q.make()
  const c=$('qr'),ctx=c.getContext('2d'),n=q.getModuleCount()
  c.height=c.width=(n+8)*5;ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.width)
  ctx.fillStyle='#11362c'
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*5,(y+4)*5,5,5)
}
async function stay(){
  try{if(!stopped&&ws&&!wake&&!document.hidden)wake=await navigator.wakeLock.request('screen')}catch{}
}
document.onvisibilitychange=()=>{if(wake?.released)wake=null;stay()}
function fail(msg){
  if(stopped)return
  if(!active&&rows.some(r=>r.finished)){
    msg=sender?'连接已结束，已送达的文件不受影响。':rows.some(r=>r.local)?'连接已结束，已收齐的文件仍可保存。请确认下载完成后再离开。':'连接已结束，已保存的文件不受影响。'
  }else if(active){
    const f=files[active.i]
    msg=(sender?'发送中断':'接收中断')+' · '+size(active.n)+' / '+size(f.size)+'\n'+(msg===network?'两台设备的直连已断开。':msg)
  }else if(connected&&msg===network)msg='直连已断开，请重新分享。'
  stopped=true;clearTimeout(timer);wake?.release()
  if(active?.sink)active.sink.abort().catch(()=>{})
  active=null;ws?.close();pc?.close();$('share').hidden=true
  for(const r of rows)r.btn.disabled=true
  say(msg);$('reset').textContent='返回首页'
}
const network='设备直连失败，文件尚未开始传输。请在系统浏览器打开，尝试同一 Wi-Fi 或换网络重试。'
function guard(fn){return e=>{sequence=sequence.then(()=>{if(!stopped)return fn(e)}).catch(()=>fail('连接或文件读写失败，请重新分享。'))}}
function deadline(ms=20000,msg=network){clearTimeout(timer);timer=setTimeout(()=>fail(msg),ms)}
async function start(selection,key){
  if(selection&&!selection.length)return
  sender=!!selection;files=selection||[]
  if(files.length>100||files.some(f=>f.name.length>512))return say('请每次选择不超过 100 个文件，并缩短过长的文件名。')
  document.querySelector('nav').hidden=$('send').hidden=$('receive').hidden=true
  $('reset').hidden=false;$('reset').textContent=sender?'结束分享':'断开连接'
  if(!window.RTCPeerConnection||!crypto.subtle)return fail('当前浏览器不支持直连，请用新版 Chrome、Edge 或 Safari 打开。')
  say(sender?'正在生成分享链接…':'正在连接发送方…');deadline()
  try{
    if(sender){key=hex(random(16));render()}
    const secret=Uint8Array.from(key.match(/../g),x=>parseInt(x,16))
    const room=hex(await crypto.subtle.digest('SHA-256',secret))
    const aes=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt'])
    const role=sender?'send':'receive'
    ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/join/'+room+'/'+role)
    stay()
    ws.onclose=e=>{if(!connected)fail(e.reason==='busy'?'已有设备连接，请让对方重新分享。':e.reason==='offline'?'发送方已离线或链接已失效。':network)}
    let chain=Promise.resolve()
    function signal(value){
      chain=chain.then(async()=>{
        const iv=random(12)
        const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(role)},aes,enc.encode(JSON.stringify(value)))
        if(ws.readyState===1)ws.send(btoa(String.fromCharCode(...iv,...new Uint8Array(data))))
      }).catch(()=>{if(!connected)fail(network)})
    }
    function peer(){
      pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
      pc.onicecandidate=e=>{if(e.candidate)signal({ice:e.candidate})}
      pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fail(network)}
      pc.ondatachannel=e=>setup(e.channel)
    }
    if(!sender)peer()
    ws.onmessage=guard(async({data})=>{
      if(connected)return
      if(data==='ready'&&sender){
        clearTimeout(timer);const link=location.origin+'/#s='+key
        $('url').value=link;qr(link);$('share').hidden=false;say('等待对方扫码或打开链接…');return
      }
      if(data==='peer'&&sender&&!pc){
        deadline();say('对方已打开链接，正在直连…');peer()
        setup(pc.createDataChannel('files'));await pc.setLocalDescription(await pc.createOffer())
        signal({sdp:pc.localDescription});return
      }
      const b=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      const obj=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:enc.encode(sender?'receive':'send')},aes,b.slice(12))))
      if(obj.sdp){
        await pc.setRemoteDescription(obj.sdp)
        if(!sender){await pc.setLocalDescription(await pc.createAnswer());signal({sdp:pc.localDescription})}
        for(const i of pending)await pc.addIceCandidate(i)
        pending=[]
      }else if(obj.ice){if(pc.remoteDescription)await pc.addIceCandidate(obj.ice);else pending.push(obj.ice)}
    })
    let pending=[]
  }catch{fail(network)}
}
function setup(channel){
  ch=channel;ch.binaryType='arraybuffer'
  ch.onopen=()=>{
    connected=true;clearTimeout(timer);$('share').hidden=true
    say(sender?'已直连 · 等待对方选择文件':'已直连 · 正在读取文件列表')
    if(sender){files.forEach(({name,size})=>send({name,size}));send({list:true})}
  }
  ch.onclose=()=>fail('连接已结束。已接收的文件仍可保存。')
  ch.onerror=()=>fail(network)
  ch.onmessage=guard(message)
}
function send(data){ch.send(JSON.stringify(data))}
function render(){
  rows=files.map((f,i)=>{
    const row=document.createElement('div');row.className='row file'
    row.innerHTML='<div><b dir="auto"></b><small></small><progress max="1" hidden></progress></div><button>接收</button>'
    const btn=row.querySelector('button'),label=row.querySelector('small'),bar=row.querySelector('progress')
    row.querySelector('b').textContent=f.name;label.textContent=size(f.size)
    btn.hidden=sender;btn.onclick=()=>request(i)
    $('list').append(row);return {label,bar,btn}
  })
}
function lock(v){for(const r of rows)r.btn.disabled=v}
async function request(i){
  if(active||stopped)return
  lock(true)
  const f=files[i]
  let sink
  try{
    if(window.showSaveFilePicker){
      say('请选择保存位置，确认后开始接收。')
      const handle=await showSaveFilePicker({suggestedName:f.name.replace(/[\\/:*?"<>|]/g,'_')})
      sink=await handle.createWritable()
    }else if(retained+f.size>bufferLimit){
      lock(false);return say('此浏览器需在内存中接收，本页合计最多 256 MB。请单独分享较小文件或用电脑 Chrome / Edge 接收。')
    }
    if(stopped){if(sink)await sink.abort();return}
    begin(i,sink);send({get:i})
  }catch(e){lock(false);say(e.name==='AbortError'?'已取消保存，可重新选择。':'无法写入，请更换保存位置或浏览器。')}
}
function begin(i,sink){
  active={i,sink,pending:0,parts:[],n:0,start:performance.now(),last:0}
  rows[i].bar.hidden=false;rows[i].bar.value=0;say(sender?'正在发送…':'正在接收…')
}
function progress(n){
  const a=active;a.n+=n
  const now=performance.now(),f=files[a.i],r=rows[a.i]
  if(now-a.last<160&&a.n<f.size)return
  a.last=now;r.bar.value=a.n/Math.max(1,f.size)
  r.label.textContent=Math.floor(100*r.bar.value)+'% · '+size(a.n)+' / '+size(f.size)+' · '+size(a.n*1000/Math.max(1,now-a.start))+'/s'
}
function drain(){
  if(ch.bufferedAmount<=2097152)return
  return new Promise((resolve,reject)=>{
    const done=()=>{ch.removeEventListener('bufferedamountlow',done);ch.removeEventListener('close',done);ch.readyState==='open'?resolve():reject(Error())}
    ch.addEventListener('bufferedamountlow',done)
    ch.addEventListener('close',done)
    if(ch.bufferedAmount<=ch.bufferedAmountLowThreshold||ch.readyState!=='open')done()
  })
}
async function pump(i){
  const f=files[i];begin(i)
  ch.bufferedAmountLowThreshold=524288
  const chunk=Math.min(pc.sctp?.maxMessageSize||16384,65536)
  for(let p=0;p<f.size;p+=1048576){
    const block=await f.slice(p,p+1048576).arrayBuffer()
    for(let j=0;j<block.byteLength;j+=chunk){
      if(ch.bufferedAmount>2097152)await drain()
      if(stopped)return
      const bytes=new Uint8Array(block,j,Math.min(chunk,block.byteLength-j))
      ch.send(bytes);progress(bytes.byteLength)
    }
  }
  if(!stopped){send({end:i});say('等待对方确认收齐…')}
}
function elapsed(a){
  const sec=Math.max(.01,(performance.now()-a.start)/1000)
  return ' · '+sec.toFixed(1)+' 秒 · '+size(a.n/sec)+'/s'
}
async function flush(a){
  if(!a.pending)return
  const one=new Blob(a.parts)
  a.parts=[];a.pending=0
  await a.sink.write(one)
}
function saveOptions(r,f,a,file){
  const tip=document.createElement('small')
  a.onclick=()=>{
    a.textContent='再次保存'
    tip.textContent='已请求下载，请查看浏览器的「下载」记录。'+(/\.apk$/i.test(f.name)?'部分浏览器会拦截 APK，请查看安全提示。':'')+'确认保存前请勿刷新。'
    say('文件已收齐，浏览器无法确认是否已落盘。')
  }
  r.btn.replaceWith(a)
  r.label.parentNode.append(tip)
  const payload={files:[file]}
  if(navigator.share&&navigator.canShare?.(payload)){
    const share=document.createElement('button')
    share.textContent='系统分享'
    share.style.cssText='margin-top:6px;padding:6px 10px;background:#e5f4ea;color:#145745;font-size:14px'
    share.onclick=async()=>{
      try{await navigator.share(payload);tip.textContent='已调用系统分享，请在目标应用中确认。'}
      catch(e){tip.textContent=e.name==='AbortError'?'已取消分享，文件仍可保存。':'当前系统不支持分享此文件，请用保存按钮。'}
    }
    tip.after(share)
  }
}
async function message({data}){
  if(typeof data!=='string'){
    if(sender||!active||active.n+data.byteLength>files[active.i].size)throw Error()
    active.parts.push(data)
    if(active.sink){
      active.pending+=data.byteLength
      if(active.pending>=1048576)await flush(active)
      if(stopped)return
    }
    progress(data.byteLength);return
  }
  const m=JSON.parse(data)
  if(sender){
    if(!active&&Number.isInteger(m.get)&&files[m.get])return pump(m.get)
    if(active&&m.done===active.i){rows[m.done].finished=true;rows[m.done].label.textContent=size(files[m.done].size)+' · 已送达'+elapsed(active);active=null;say('发送完成，可以继续传输。');return}
    throw Error()
  }
  if(!rows.length&&typeof m.name==='string'&&m.name.length<=512&&Number.isSafeInteger(m.size)&&m.size>=0&&files.length<100){
    files.push({name:m.name,size:m.size});return
  }
  if(m.list&&files.length&&!rows.length){render();say('已直连 · 选择要接收的文件');return}
  if(!active||m.end!==active.i||active.n!==files[m.end].size)throw Error()
  const r=rows[m.end],f=files[m.end]
  if(active.sink){
    say('文件已收齐，正在写入所选位置，请勿关闭…')
    await flush(active)
    if(stopped)return
    await active.sink.close()
    if(stopped)return
    r.btn.textContent='另存'
  }
  else {
    const a=document.createElement('a')
    const file=new File(active.parts,f.name,{type:/\.apk$/i.test(f.name)?'application/vnd.android.package-archive':'application/octet-stream'})
    a.href=URL.createObjectURL(file)
    urls.push(a.href);retained+=f.size;a.download=f.name;a.textContent='保存'
    saveOptions(r,f,a,file);r.local=true
  }
  r.finished=true;r.bar.value=1;r.label.textContent=size(f.size)+(active.sink?' · 已保存':' · 已接收')+elapsed(active)
  say(active.sink?'保存完成':'请点击「保存」下载到本机，再关闭页面。')
  active=null;lock(false);if(ch.readyState==='open')send({done:m.end})
}
if(/^#s=[a-f0-9]{32}$/.test(location.hash))start(null,location.hash.slice(3))
else if(location.hash.startsWith('#s=')){tab(false);say('链接不完整，请重新复制。')}
window.addEventListener("hashchange",()=>{if(!ws&&/^#s=[a-f0-9]{32}$/.test(location.hash))start(null,location.hash.slice(3))})

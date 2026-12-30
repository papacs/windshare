from pathlib import Path
import json
p=Path(__file__).resolve().parent
assets=p.parent/'public'
app=(assets/'app.js').read_text()
app=app[:app.index('    const role=')]+(p/'pair.txt').read_text()+app[app.index('function setup('):]
app=app.replace('ws, pc','cleanup=()=>{}, pc').replace('ws?.close()','cleanup()').replace('&&ws&&','&&pc&&').replace('if(!ws&&','if(!pc&&').replace('connected=true;','connected=true;cleanup();')
app=app.replace("if(window.showSaveFilePicker)","if(window.showSaveFilePicker&&!f.demo)").replace('files.forEach(({name,size})=>send({name,size}))','files.forEach(({name,size})=>send({name,size,demo:demoMode}))').replace('files.push({name:m.name,size:m.size})','files.push({name:m.name,size:m.size,demo:m.demo===true&&m.size===1048576})')
app+='''\nlet demoMode=false
$('demo').onclick=()=>{demoMode=true
 const buf=new Uint8Array(1048576)
 for(let i=0;i<buf.length;i++)buf[i]=i%251
 start([new File([buf],'轻传测速-1MiB.bin')])
}
'''
app=app.replace('const a=document.createElement(\'a\')',"""if(f.demo){
      const bytes=new Uint8Array(await new Blob(active.parts).arrayBuffer())
      if(!bytes.every((x,i)=>x===i%251))throw Error()
      r.label.dataset.check=' · 校验通过'
    }
    const a=document.createElement('a')""").replace("+' · 已送达'","+' · 已送达'").replace(":' · 已接收')",":' · 已接收')+(r.label.dataset.check||'')")
html=(assets/'index.html').read_text().replace('</button></section>','</button><button id="demo" style="background:transparent;color:#23634d;font-size:14px;padding:12px 4px 0">没有文件？用 1 MB 示例试传</button></section>',1)
pages={'/':html,'/qr.js':(assets/'qr.js').read_text(),'/app.js':app}
(p/'bundle.mjs').write_text((p/'handler.js').read_text()+'\nconst pages='+json.dumps(pages,ensure_ascii=False,indent=2)+'\n')

import asyncio,os,tempfile,time,hashlib
from pathlib import Path
from aiohttp import web
from playwright.async_api import async_playwright
rooms={}
async def signal(req):
 r,role=req.match_info['id'],req.match_info['role']
 w=web.WebSocketResponse()
 await w.prepare(req)
 if role=='send':rooms[r]=[w];await w.send_str('ready')
 elif r not in rooms:await w.close(code=4001,message=b'offline');return w
 else:rooms[r].append(w);await rooms[r][0].send_str('peer')
 async for m in w:
  assert len(m.data)<24576
  for p in rooms.get(r,[]):
   if p!=w:await p.send_str(m.data)
 for p in rooms.pop(r,[]):await p.close()
 return w
async def index(req):return web.FileResponse('browser-share/public/index.html')
async def main():
 app=web.Application();app.router.add_get('/join/{id}/{role}',signal);app.router.add_get('/',index);app.router.add_static('/','browser-share/public')
 runner=web.AppRunner(app);await runner.setup();await web.TCPSite(runner,'127.0.0.1',8123).start()
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox'])
  for reverse in [False,True]:
   a,c=[await b.new_page(viewport={'width':w,'height':830},is_mobile=w<600,has_touch=w<600) for w in ([390,1200] if reverse else [1200,390])]
   for t in [a,c]:
    t.set_default_timeout(45000);t.on('pageerror',lambda e:print('err',e));t.on('console',lambda m:print(m.type) if m.type=='error' else None)
   await a.goto(os.environ.get('SHARE_TEST_URL','http://127.0.0.1:8123/'))
   data=os.urandom(3*1024*1024+57)
   await a.set_input_files('#picker',[dict(name='中文.bin',mimeType='application/octet-stream',buffer=data),dict(name='zero.txt',mimeType='text/plain',buffer=b'')])
   await a.wait_for_selector('#qr:visible')
   link=await a.input_value('#url');print('qr',await a.locator('canvas').evaluate('e=>e.width'))
   if not reverse:await a.screenshot(path='/tmp/share.png')
   await c.add_init_script('delete window.showSaveFilePicker')
   if reverse:
    await c.goto(link.split('#')[0]);await c.click('#recvTab');await c.fill('#address',link);await c.click('#join')
   else:await c.goto(link)
   try:
    for i,content in enumerate([data,b'']):
     row=c.locator('.file').nth(i)
     await row.locator('button').click()
     async with c.expect_download() as x:await row.locator('a').click()
     assert (await (await x.value).path()).read_bytes()==content
     await a.locator('.file').nth(i).get_by_text('已送达',exact=False).wait_for()
     assert await c.evaluate('document.documentElement.scrollWidth<=innerWidth')
     print('passed',reverse,len(content))
   finally:print(await a.inner_text('#status'),await c.inner_text('#status'))
   await a.close();await c.close()
  if os.environ.get('SHARE_TEST_URL'):
   a=await b.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True)
   c=await b.new_page()
   await a.goto(os.environ['SHARE_TEST_URL'])
   await a.click('#demo')
   await a.wait_for_selector('#qr:visible')
   link=await a.input_value('#url')
   assert link.startswith(os.environ['SHARE_TEST_URL']+'#s=')
   await c.goto(link)
   await c.locator('.file button').click(timeout=45000)
   await c.get_by_text('校验通过',exact=False).wait_for()
   assert await a.evaluate('document.documentElement.scrollWidth<=innerWidth')
   print('demo verified')
   await a.close();await c.close()
   with tempfile.TemporaryDirectory() as folder:
    path=Path(folder)/'example-108MiB.bin'
    with path.open('wb') as fp:
     for _ in range(217):fp.write(os.urandom(512*1024))
    a=await b.new_page()
    c=await b.new_page(viewport={'width':390,'height':830},is_mobile=True,has_touch=True)
    await c.add_init_script('delete window.showSaveFilePicker')
    await a.goto(os.environ['SHARE_TEST_URL'])
    await a.set_input_files('#picker',str(path))
    await a.wait_for_selector('#qr:visible')
    await c.goto(await a.input_value('#url'))
    await c.wait_for_selector('.file button')
    then=time.monotonic()
    await c.locator('.file button').click()
    await c.wait_for_selector('.file a',timeout=130000)
    print('transfer seconds',round(time.monotonic()-then,2),await c.locator('.file small').first.inner_text())
    await a.get_by_text('已送达',exact=False).wait_for()
    await a.close()
    await c.get_by_text('已收齐的文件仍可保存',exact=False).wait_for(timeout=32000)
    async with c.expect_download(timeout=30000) as d:await c.locator('.file a').click()
    await c.get_by_text('已请求下载',exact=False).wait_for()
    target=await (await d.value).path()
    def digest(f):
     with f.open('rb') as stream:return hashlib.file_digest(stream,'sha256').digest()
    assert digest(path)==digest(target)
    print('108.5 MiB download verified after sender left')
  await b.close()
 await runner.cleanup()
asyncio.run(main())

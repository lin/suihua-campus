"""Run after npm run build. Pass output directory, seconds per phase and optional profiles."""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
seconds = int(sys.argv[2])
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler,directory='dist'))
threading.Thread(target=server.serve_forever, daemon=True).start()
probe = """() => {
 const gl=document.querySelector('#canvas-container canvas').getContext('webgl2')
 const fences=[], ext=gl.getExtension('WEBGL_debug_renderer_info')
 window.gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
 window.samples=[]
 let previous=performance.now()
 function record(){
   const t=performance.now()
   while(fences.length && gl.getSyncParameter(fences[0],gl.SYNC_STATUS)===gl.SIGNALED)
     gl.deleteSync(fences.shift())
   if(fences.length<10) fences.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0))
   if(window.phase) samples.push([phase,+(t-previous).toFixed(2),fences.length])
   previous=t
   requestAnimationFrame(record)
 }
 requestAnimationFrame(record)
}"""
def run(browser,profile):
    touch=profile!='desktop'
    w,h=(1920,1080) if not touch else (390,844) if profile=='portrait' else (844,390)
    page=browser.new_page(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,device_scale_factor=3 if touch else 1)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:400]) if m.type=='error' and 'favicon' not in m.location.get('url','') else None)
    page.goto(f'http://127.0.0.1:{server.server_port}',wait_until='domcontentloaded')
    page.wait_for_selector('#loading-overlay.hidden',state='attached',timeout=150000)
    page.wait_for_timeout(2000)
    page.evaluate(probe)
    client=page.context.new_cdp_session(page)
    def finger(kind,points=[]):
        client.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(points)]))
    def capture(name):
        page.screenshot(path=str(out/f'{profile}-{name}.png'),timeout=60000)
    for name in ['run','rain','court','winter']:
        page.evaluate('p=>window.phase=p',name)
        if name=='rain':
            page.evaluate("document.querySelector('[data-weather=precip]').click()")
        if name=='court':
            page.evaluate("document.querySelector('[data-weather=clear]').click()")
            if touch: page.locator('#m-btn-court').tap()
            else: page.locator('#btn-court').click()
            page.wait_for_timeout(160)
        if name=='winter':
            page.evaluate("""document.querySelector('[data-season=winter]').click();
              document.querySelector('[data-weather=precip]').click();document.querySelector('#btn-view').click()""")
        if name=='court':
            for _ in range(2):
                shoot_touch=touch and page.locator('#bball-shoot-btn').is_visible()
                if shoot_touch:
                    box=page.locator('#bball-shoot-btn').bounding_box()
                    finger('Start',[(box['x']+20,box['y']+15)])
                else: page.keyboard.down('j')
                page.wait_for_timeout(540)
                if shoot_touch: finger('End')
                page.keyboard.up('j')
                page.wait_for_timeout(500*seconds-540)
        else:
            if touch:
                box=page.locator('#joy-base').bounding_box()
                x,y=box['x']+box['width']/2,box['y']+box['height']/2
                finger('Start',[(x,y)])
                finger('Move',[(x,y-50)])
            else:
                page.keyboard.down('Shift')
                page.keyboard.down('w')
            page.wait_for_timeout(500*seconds)
            if touch: finger('Move',[(x+36,y-30)])
            else: page.keyboard.down('d')
            page.wait_for_timeout(500*seconds)
            if touch: finger('End')
            else:
                for k in ['w','d','Shift']: page.keyboard.up(k)
        page.evaluate("window.phase=null")
        capture(name)
        data=page.evaluate('({samples,gpu,score:document.querySelector("#bball-score").textContent})')
        data.update(errors=errors, viewport=[w,h])
        (out/f'{profile}.json').write_text(json.dumps(data))
        rows=[r for r in data['samples'] if r[0]==name]
        a=sorted(r[1] for r in rows)
        print(profile,name,len(a),round(sum(a)/1000,1),'seconds',round(len(a)*1000/sum(a),1),'fps',
              'p95/p99/max',a[int(len(a)*.95)],a[int(len(a)*.99)],a[-1],'>50',sum(t>50 for t in a),'queue',max(r[2] for r in rows),data['score'],errors[:1],flush=True)
    page.close()

with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--use-angle=metal'])
    for profile in sys.argv[3:] or ['desktop','mobile']: run(b,profile)
    b.close()
server.shutdown()

"""Smoke-test the review build using OS-level touch input in Mobile Safari or Android Chrome."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import json
import os
import subprocess
import sys
import time

from platforms import apple_phone, android_phone

ROOT = Path(__file__).resolve().parents[2]
SITE = 'http://127.0.0.1:8787'
DRIVER = 'http://127.0.0.1:4444'


class ReviewAssets(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        name = super().translate_path(path)
        if not Path(name).suffix and Path(name + '.html').is_file():
            return name + '.html'
        return name
    def log_message(self, *args):
        pass


def command(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    request = Request(DRIVER + path, method=method, data=data, headers={'Content-Type':'application/json'})
    try:
        with urlopen(request, timeout=240 if path=='/session' else 100) as response:
            return json.load(response)['value']
    except HTTPError as error:
        detail = error.read().decode()[:2000]
        raise RuntimeError(f'{method} {path}: {detail}') from error


def until(probe, description, seconds=12):
    deadline = time.monotonic()+seconds
    while time.monotonic()<deadline:
        result = probe()
        if result:
            return result
        time.sleep(.15)
    raise AssertionError(description)


class PhoneTest:
    def __init__(self, capabilities):
        self.session = command('POST','/session',{'capabilities':{'alwaysMatch':capabilities}})
        self.path = '/session/'+self.session['sessionId']
        self.safari = capabilities['browserName']=='Safari'
        self.xctest = 'appium:automationName' in capabilities
    def js(self, script, *args):
        return command('POST',self.path+'/execute/sync',{'script':script,'args':args})
    def visit(self, path):
        command('POST',self.path+'/url',{'url':SITE+path})
        self.js("""window.studioReviewTouches=0;window.studioEvents=[];
          for (const type of ['touchstart','touchend','touchcancel','click']) {
            document.addEventListener(type,e=>{
              if(!e.isTrusted) return;
              if(type==='touchstart') window.studioReviewTouches++;
              const t=e.changedTouches?.[0]||e;
              const b=e.target.closest('button')||e.target;
              window.studioEvents.push([type,b.id||b.getAttribute('aria-label')||b.className,
                  Math.round(t.clientX),Math.round(t.clientY)]);
            },{passive:true,capture:true});
          }""")
    def finger(self, points, kind='touch'):
        x,y = points[0]
        actions = [{'type':'pointerMove','duration':0,'x':x,'y':y},
                   {'type':'pointerDown','button':0},{'type':'pause','duration':80}]
        for x,y in points[1:]:
            actions.append({'type':'pointerMove','duration':max(50,350//(len(points)-1)),'x':x,'y':y})
        if len(points)>1 and self.safari:
            actions.append({'type':'pause','duration':180})
        actions.append({'type':'pointerUp','button':0})
        command('POST',self.path+'/actions',{'actions':[
            {'type':'pointer','id':kind,'parameters':{'pointerType':kind},'actions':actions}]})
    def tap(self, selector):
        self.js("""const el=document.querySelector(arguments[0]);
          if (el) el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});""",selector)
        def target():
            return self.js("""const e=document.querySelector(arguments[0]);
              if(!e||e.disabled) return null;
              const r=e.getBoundingClientRect(), x1=Math.max(0,r.left), x2=Math.min(innerWidth,r.right);
              const y1=Math.max(0,r.top), y2=Math.min(innerHeight,r.bottom);
              if(x2<=x1||y2<=y1) return null;
              for(const a of [.5,.3,.7]) for(const b of [.5,.7,.3]){
                const x=Math.round(x1+(x2-x1)*a),y=Math.round(y1+(y2-y1)*b);
                if(e.contains(document.elementFromPoint(x,y))) return [x,y];
              } return null;""",selector)
        if self.safari:
            time.sleep(.35)
        point=until(target,'No reachable touch target: '+selector)
        if not self.safari:
            self.finger([point])
            return
        # Mobile Safari converts WebDriver Element Click into a native tap.
        self.js("""const button=document.querySelector(arguments[0]);
          window.studioTap={touched:false,clicked:false};
          const tap=window.studioTap;
          for(const name of ['touchstart','click']) button.addEventListener(name,e=>{
            if(e.isTrusted) tap[name==='click'?'clicked':'touched']=true;
          },{passive:true,capture:true,once:true});""",selector)
        el=command('POST',self.path+'/element',{'using':'css selector','value':selector})
        element_id=el['element-6066-11e4-a52e-4f735466cecf']
        for method in ('element','mouse','touch'):
            if method=='element':
                command('POST',self.path+'/element/'+element_id+'/click',{})
            else:
                self.finger([until(target,'Touch target moved: '+selector)],method)
            try:
                until(lambda:self.js('return window.studioTap.clicked'),'Missing tap',1.6)
                assert self.js('return window.studioTap.touched'),'No trusted touch on '+selector
                return
            except AssertionError:
                diagnostics=self.js('return [window.studioTap,window.studioEvents.slice(-5),scrollY,innerHeight]')
                print('INPUT',method,selector,point,diagnostics,flush=True)
                if diagnostics[0]['clicked'] or diagnostics[0]['touched']:
                    raise
        raise AssertionError('Unable to tap '+selector)
    def swipe(self, start, end, axis):
        base=self.state()['offset']
        steps=6 if self.safari else 1
        points=[tuple(round(a+(b-a)*i/steps) for a,b in zip(start,end)) for i in range(steps+1)]
        for kind in (['mouse','touch'] if self.safari and not self.xctest else ['touch']):
            self.finger(points,kind)
            def moved():
                offset=self.state()['offset']
                return offset if all(abs(offset[i]-base[i])>=12 for i in axis) else None
            try:
                after=until(moved,'No motion in requested direction',2.5)
                time.sleep(.3)
                print('SWIPE',kind,base,after,flush=True)
                return
            except AssertionError:
                print('INPUT swipe',kind,points,base,self.state()['offset'],self.js('return window.studioEvents.slice(-5)'),flush=True)
        raise AssertionError('Finger swipe did not move the picture')
    def state(self):
        return self.js("""const d=document.querySelector('#painting-closeup'),s=d.querySelector('#closeup-stage');
          const img=d.querySelector('#closeup-image'), r=img.getBoundingClientRect(), a=s.getBoundingClientRect();
          const c=d.querySelector('#closeup-close').getBoundingClientRect();
          return {open:d.open,title:d.querySelector('h2').textContent,ready:img.complete&&img.naturalWidth>0,
            photo:img.currentSrc.split('/').pop(), fit:!s.classList.contains('is-zoomed'),
            native:[img.naturalWidth,img.naturalHeight],size:[Math.round(r.width),Math.round(r.height)],
            stage:[s.clientWidth,s.clientHeight],box:[a.left,a.top,a.width,a.height],
            offset:[s.scrollLeft,s.scrollTop],reachable:c.left>=-1&&c.right<=innerWidth+1&&c.top>=-1&&c.bottom<=innerHeight+1,
            whole:r.left>=a.left-1&&r.top>=a.top-1&&r.right<=a.right+1&&r.bottom<=a.bottom+1};""")
    def landscape_android(self):
        def landscape():
            return self.js("return innerWidth>innerHeight && [innerWidth,innerHeight,screen.orientation.type]")
        # Rotate the emulator display through Android's window manager.
        subprocess.run(['adb','shell','wm','user-rotation','lock','1'],check=True)
        try:
            size = until(landscape,'Display still in portrait',7)
        except AssertionError:
            subprocess.run(['adb','shell','wm','user-rotation','free'],check=True)
            subprocess.run(['adb','emu','rotate'],check=True)
            size = until(landscape,'Android did not rotate',20)
        time.sleep(1)
        print('LANDSCAPE',size,flush=True)
    def exercise(self, work, entry):
        print('OPEN',entry,work['title'],flush=True)
        selector = '#dialog-enlarge' if entry=='gallery' else '.studio-work-primary button'
        self.tap(selector)
        def ready():
            state=self.state()
            return state if state['open'] and state['ready'] and state['title']==work['title'] else None
        fitted=until(ready,'Did not show '+work['title'])
        assert fitted['fit'] and fitted['whole'] and fitted['reachable'] and fitted['photo']==work['image'],fitted
        assert min(fitted['size'])>0 and fitted['size']!=fitted['native'],fitted
        self.tap('#closeup-zoom')
        until(lambda:not self.state()['fit'],'Zoom tap failed')
        zoomed=self.state()
        assert zoomed['size']==zoomed['native'] and zoomed['reachable'],zoomed
        if work['title'] in ('Skyline State of Mind','Next Door to Everything'):
            l,t,w,h=zoomed['box']
            start=(l+w*.72,t+h*.68)
            if self.safari:
                self.swipe(start,(l+w*.36,start[1]),[0])
                self.swipe(start,(start[0],t+h*.38),[1])
            else:
                self.swipe(start,(l+w*.36,t+h*.38),[0,1])
        self.tap('#closeup-zoom')
        until(lambda:self.state()['fit'] and self.state()['whole'],'Painting did not fit again')
        self.tap('#closeup-close')
        until(lambda:not self.state()['open'],'Could not close enlarged painting')
        if entry=='gallery':
            assert self.js("return document.querySelector('#artwork-dialog').open && document.querySelector('#dialog-title').textContent===arguments[0]",work['title'])
            self.tap('#dialog-close')
            until(lambda:not self.js("return document.querySelector('#artwork-dialog').open"),'Could not return to grid')
        else:
            assert self.js("return document.querySelector('h1').textContent===arguments[0]",work['title'])
        print('PASS',entry,work['title'],fitted['size'],zoomed['size'],flush=True)
    def check(self, platform):
        self.visit('/gallery')
        identity=self.js('return {agent:navigator.userAgent,touch:navigator.maxTouchPoints,width:innerWidth,height:innerHeight}')
        print('BROWSER',json.dumps(identity),flush=True)
        assert ('iPhone' if platform=='ios' else 'Android') in identity['agent'] and identity['touch']>0,identity
        cards=until(lambda:self.js("""return Array.from(document.querySelectorAll('#artwork-grid article')).map(card=>{
            const button=card.querySelector('button.launch-art-image-button'),link=card.querySelector('.studio-artwork-page-link');
            if(!button||!link) return null;
            return {title:card.querySelector('h2').textContent, path:link.pathname,image:button.querySelector('img').src.split('/').pop()};
          }).filter(Boolean);"""),'Interactive gallery failed to start')
        assert len(cards)==9
        for i,work in enumerate(cards,1):
            self.tap(f'#artwork-grid article:nth-child({i}) button.launch-art-image-button')
            until(lambda:self.js("return document.querySelector('#artwork-dialog').open"),'Card did not open')
            self.exercise(work,'gallery')
        touches=self.js('return window.studioReviewTouches')
        assert touches>=9,touches
        print('Trusted gallery touch sequences:',touches,flush=True)
        for work in cards:
            self.visit(work['path'])
            self.exercise(work,'artwork page')
        if platform=='android':
            self.landscape_android()
            for work in cards[:2]:
                self.visit(work['path'])
                assert self.js('return innerWidth>innerHeight')
                self.exercise(work,'landscape artwork page')


def run_test(platform, driver_args, capabilities):
    with subprocess.Popen(driver_args) as driver:
        test=None
        try:
            def driver_ready():
                if driver.poll() is not None:
                    raise RuntimeError('Browser driver exited during launch')
                try: return command('GET','/status')
                except URLError: return None
            until(driver_ready,'Mobile browser driver could not start',135)
            print('Driver ready',driver_args[0],flush=True)
            test=PhoneTest(capabilities)
            try:
                test.check(platform)
            except Exception:
                print('LAST EVENTS',test.js('return window.studioEvents?.slice(-10)'),flush=True)
                print('LAST VIEW',test.state(),flush=True)
                raise
        finally:
            if test:
                try: command('DELETE',test.path)
                except (RuntimeError,URLError): pass
            driver.terminate()


def main(platform):
    site = ThreadingHTTPServer(('127.0.0.1',8787),partial(ReviewAssets,directory=str(ROOT/'cloudflare-dist')))
    thread=Thread(target=site.serve_forever,daemon=True)
    thread.start()
    try:
        setup = apple_phone if platform=='ios' else android_phone
        driver_args, capabilities = setup()
        try:
            run_test(platform, driver_args, capabilities)
            return
        except (RuntimeError, AssertionError, TimeoutError, URLError) as error:
            if platform!='ios':
                raise
            print('SafariDriver attempt:',type(error).__name__,str(error),flush=True)
        print('Starting Apple XCTest-based Safari session', flush=True)
        appium_home=Path(os.environ['RUNNER_TEMP'])/'mobile-test'
        os.environ['PATH']=str(appium_home/'bin')+os.pathsep+os.environ['PATH']
        subprocess.run(['npm','install','--global','--prefix',str(appium_home),'appium@3','--no-audit','--no-fund'],check=True)
        subprocess.run(['appium','driver','install','xcuitest'],check=True)
        run_test(platform,['appium','--address','127.0.0.1','--port','4444','--log-level','warn'],{
            'platformName':'iOS', 'browserName':'Safari', 'appium:automationName':'XCUITest',
            'appium:udid':capabilities['safari:deviceUDID'], 'appium:deviceName':'iPhone 12 Pro',
            'appium:safariInitialUrl':SITE+'/gallery', 'appium:wdaLaunchTimeout':150000,
            'appium:waitForIdleTimeout':2, 'appium:nativeWebTap':True, 'appium:nativeWebTapStrict':True,
        })
    finally:
        site.shutdown()


if __name__=='__main__':
    assert sys.argv[1] in ('ios','android')
    main(sys.argv[1])

"""Smoke-test the review build using OS-level touch input in Mobile Safari or Android Chrome."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import json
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
    def js(self, script, *args):
        return command('POST',self.path+'/execute/sync',{'script':script,'args':args})
    def visit(self, path):
        command('POST',self.path+'/url',{'url':SITE+path})
    def finger(self, points):
        x,y = points[0]
        actions = [{'type':'pointerMove','duration':0,'x':x,'y':y},
                   {'type':'pointerDown','button':0},{'type':'pause','duration':80}]
        for x,y in points[1:]:
            actions.append({'type':'pointerMove','duration':350,'x':x,'y':y})
        actions.append({'type':'pointerUp','button':0})
        command('POST',self.path+'/actions',{'actions':[
            {'type':'pointer','id':'finger','parameters':{'pointerType':'touch'},'actions':actions}]})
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
        self.finger([until(target,'No reachable touch target: '+selector)])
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
            self.finger([(round(l+w*.72),round(t+h*.68)),(round(l+w*.36),round(t+h*.38))])
            def moved():
                now=self.state()['offset']
                return now if all(abs(now[i]-zoomed['offset'][i])>=12 for i in (0,1)) else None
            after=until(moved,'Finger swipe did not pan the enlarged photo on both axes')
            print('SWIPE',entry,work['title'],zoomed['offset'],after,flush=True)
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
        self.js("""window.studioReviewTouches=0;document.addEventListener('touchstart',e=>{
          if(e.isTrusted)window.studioReviewTouches++;},{passive:true});""")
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
                try: return command('GET','/status')
                except URLError: return None
            until(driver_ready,'Mobile browser driver could not start',30)
            try:
                test=PhoneTest(capabilities)
            except (RuntimeError, TimeoutError) as error:
                if platform!='ios' or 'appium:automationName' in capabilities:
                    raise
                print('SafariDriver startup:',error,flush=True)
                return False
            test.check(platform)
            return True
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
        if run_test(platform, driver_args, capabilities):
            return
        print('Starting Apple XCTest-based Safari session', flush=True)
        subprocess.run(['npm','install','--global','appium@3','--no-audit','--no-fund'],check=True)
        subprocess.run(['appium','driver','install','xcuitest'],check=True)
        run_test(platform,['appium','--address','127.0.0.1','--port','4444','--log-level','warn'],{
            'platformName':'iOS', 'browserName':'Safari', 'appium:automationName':'XCUITest',
            'appium:udid':capabilities['safari:deviceUDID'], 'appium:deviceName':'iPhone 12 Pro',
            'appium:safariInitialUrl':SITE+'/gallery', 'appium:wdaLaunchTimeout':150000,
            'appium:waitForIdleTimeout':2,
        })
    finally:
        site.shutdown()


if __name__=='__main__':
    assert sys.argv[1] in ('ios','android')
    main(sys.argv[1])

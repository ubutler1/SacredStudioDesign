"""Prepare a fresh iOS or Android session for this review build."""
from io import BytesIO
from pathlib import Path
import json
import os
import re
import subprocess
import tempfile
import time
import urllib.request
import zipfile


def output(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


def apple_phone():
    def available(kind):
        return json.loads(output('xcrun', 'simctl', 'list', kind, 'available', '-j'))[kind]
    major = os.environ['STUDIO_IOS_MAJOR']
    runtimes = [r for r in available('runtimes') if '.SimRuntime.iOS-' in r['identifier']
                and r['version'].split('.')[0] == major]
    runtime = max(runtimes, key=lambda r: tuple(map(int, r['version'].split('.'))))
    runtime_id = runtime['identifier']
    create = subprocess.run(['xcrun', 'simctl', 'create', 'Studio iPhone 12 Pro',
                             'com.apple.CoreSimulator.SimDeviceType.iPhone-12-Pro', runtime_id],
                            capture_output=True, text=True)
    if create.returncode == 0:
        udid, model = create.stdout.strip(), 'iPhone 12 Pro'
    else:
        phones = [d for d in available('devices').get(runtime_id, []) if d['name'].startswith('iPhone')]
        selected = min(phones, key=lambda d: ('Max' in d['name'], 'Pro' not in d['name'], d['name']))
        udid, model = selected['udid'], selected['name']
    print(f'iOS {runtime["version"]}, {model}, Apple Simulator', flush=True)
    simulator = Path(output('xcode-select', '-p')) / 'Applications' / 'Simulator.app'
    # Only simctl starts the phone. Launching the GUI first can race the boot request.
    subprocess.run(['xcrun', 'simctl', 'bootstatus', udid, '-b'], check=True, stdout=subprocess.DEVNULL)
    print('iPhone boot complete', flush=True)
    subprocess.run(['open', '-a', str(simulator), '--args', '-CurrentDeviceUDID', udid], check=True)
    subprocess.run(['sudo', '/usr/bin/safaridriver', '--enable'], check=True)
    for attempt in range(3):
        opened = subprocess.run(['xcrun', 'simctl', 'openurl', udid, 'http://127.0.0.1:8787/gallery'])
        if opened.returncode == 0:
            break
        time.sleep(5)
    opened.check_returncode()
    time.sleep(8)
    return ['/usr/bin/safaridriver', '-p', '4444'], {
        'browserName':'Safari', 'platformName':'iOS', 'safari:useSimulator':True,
        'safari:deviceUDID':udid
    }


def android_phone():
    pkg = 'com.android.chrome'
    package_info = output('adb', 'shell', 'dumpsys', 'package', pkg)
    version = re.search(r'versionName=([0-9]+(?:\.[0-9]+){2,3})', package_info)
    if not version:
        raise RuntimeError('The Android system image does not include Chrome')
    version = version[1]
    major = version.split('.')[0]
    print('Android', output('adb','shell','getprop','ro.build.version.release'),
          output('adb','shell','getprop','ro.product.model'), 'emulator, installed Chrome', version, flush=True)
    if int(major) >= 115:
        base = 'https://googlechromelabs.github.io/chrome-for-testing/'
        def metadata(doc):
            with urllib.request.urlopen(base+doc, timeout=30) as response: return json.load(response)
        build = '.'.join(version.split('.')[:3])
        match = metadata('latest-patch-versions-per-build-with-downloads.json')['builds'].get(build)
        if not match:
            match = metadata('latest-versions-per-milestone-with-downloads.json')['milestones'][major]
        url = next(f['url'] for f in match['downloads']['chromedriver'] if f['platform']=='linux64')
        assert url.startswith('https://storage.googleapis.com/chrome-for-testing-public/')
    else:
        base = 'https://chromedriver.storage.googleapis.com/'
        with urllib.request.urlopen(base+'LATEST_RELEASE_'+major,timeout=30) as response:
            release = response.read().decode().strip()
        assert re.fullmatch(r'[0-9.]+',release)
        url = base+release+'/chromedriver_linux64.zip'
    with urllib.request.urlopen(url,timeout=60) as response:
        with zipfile.ZipFile(BytesIO(response.read())) as archive:
            file = next(name for name in archive.namelist() if Path(name).name=='chromedriver')
            driver = Path(os.getenv('RUNNER_TEMP',tempfile.gettempdir()))/'studio-phone-chromedriver'
            driver.write_bytes(archive.read(file))
            driver.chmod(0o700)
    return [str(driver),'--port=4444'], {
        'browserName':'chrome','platformName':'android',
        'goog:chromeOptions':{'androidPackage':pkg, 'args':['--no-first-run','--disable-fre','--no-default-browser-check']}
    }

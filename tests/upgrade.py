"""Serve two revisions on one origin to exercise the R01 → R02 storage transition."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import tempfile,subprocess,tarfile,io,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as old, sync_playwright() as pw:
    archive=subprocess.check_output(['git','archive','27b171a738a1ef54938f16f9413cef7ebc454861'],cwd=ROOT)
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:tar.extractall(old,filter='data')
    directory=[old]
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*args,**kw):super().__init__(*args,directory=directory[0],**kw)
        def log_message(self,*args):pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(viewport={'width':375,'height':667},service_workers='block',is_mobile=True)
    p.goto('http://127.0.0.1:'+str(server.server_port))
    def click(a):p.locator('[data-a="'+a+'"]').click()
    def state():return p.evaluate("async()=>(await import('./js/storage.js')).read('active')")
    click('g1');click('start');click('reveal');click('fault');click('pause')
    snapshot=state();assert min(snapshot['scores'])==-10
    directory[0]=str(ROOT);p.reload();click('resume');click('unpause')
    assert state()['id']==snapshot['id'] and state()['scores']==snapshot['scores']
    assert p.locator('.secret').inner_text()==snapshot['card']['text']
    click('skip');assert state()['card']['id'] in {x['id'] for x in __import__('json').loads((Path(old)/'data/words.json').read_text())}
    click('pause');click('home');p.on('dialog',lambda d:d.accept());click('abandon')
    click('g1');click('start');click('reveal')
    assert state()['contentRevision']==2 and state()['card']['id'].startswith('W-')
    print('R01 scores, card and deck restored; next game uses R02')
    b.close();server.shutdown()

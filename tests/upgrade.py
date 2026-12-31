"""Serve two revisions on one origin to exercise the R01–R02.2 → R02.3 storage transition."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import tempfile,subprocess,tarfile,io,threading,sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
source=sys.argv[1] if len(sys.argv)>1 else 'R01'
revisions={'R01':'27b171a738a1ef54938f16f9413cef7ebc454861','R02':'68a475efc582a758eaa96a65e53884be77e874c2','R02.1':'7ad4acaf400d5a82db78bf5a65a3590e39354d47','R02.2':'37b6d6492cd743425fd9eb605d7b5774d9e7d3f4'}
with tempfile.TemporaryDirectory() as old, sync_playwright() as pw:
    archive=subprocess.check_output(['git','archive',revisions[source]],cwd=ROOT)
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
    click('g1')
    click('remove');p.wait_for_timeout(350);click('remove')
    if source=='R02':p.locator('#diff').select_option('HARD')
    click('start');click('reveal');click('fault');click('pause')
    snapshot=state();assert min(snapshot['scores'])==-10
    directory[0]=str(ROOT);p.reload();click('resume');click('unpause')
    assert not state()['cfg'].get('duel') and len(state()['people'])==2
    assert state()['id']==snapshot['id'] and state()['scores']==snapshot['scores']
    assert p.locator('.secret').inner_text()==snapshot['card']['text']
    click('skip')
    if source=='R02':assert state()['card']['difficulty']=='HARD'
    deck='data/words.json' if source=='R01' else 'data/r02/words.json'
    assert state()['card']['id'] in {x['id'] for x in __import__('json').loads((Path(old)/deck).read_text())}
    click('pause');click('home');p.on('dialog',lambda d:d.accept());click('abandon')
    click('g1');click('start');click('reveal')
    assert state()['cfg']['duel'] and state()['contentRevision']==2 and state()['card']['id'].startswith('W-')
    print(source,'scores, card and deck restored; new game in DUEL R02.3')
    b.close();server.shutdown()

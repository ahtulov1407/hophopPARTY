"""Verify same-tab launch, browser Back, displayed funds and persisted casino records."""
import sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
CASINO='https://ahtulov1407.github.io/hophopCASINO/'
PARTY='https://ahtulov1407.github.io/hophopPARTY/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':750},is_mobile=True,service_workers='block')
    if '--candidate' in sys.argv:
        def serve(route):
            path=urlparse(route.request.url).path.removeprefix('/hophopPARTY/') or 'index.html'
            route.fulfill(path=ROOT/path)
        p.route(PARTY+'**',serve)
    def wallet():
        p.wait_for_function("()=>document.querySelector('#wallet-balance')?.textContent.includes('$')")
        return p.locator('.wallet strong').all_text_contents()
    def ledger():
        return p.evaluate("""async()=>{
          const databases=await indexedDB.databases()
          const name=databases.find(x=>x.name==='hophop-casino')?.name
          if(!name)throw Error('Missing casino ledger')
          const read=req=>new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
          const db=await read(indexedDB.open(name))
          const tx=db.transaction(['profiles','journal'])
          const rows=await Promise.all(['profiles','journal'].map(k=>read(tx.objectStore(k).getAll())))
          db.close()
          if(!rows.every(x=>x.length))throw Error('Empty casino ledger')
          return JSON.stringify(rows,(_,v)=>typeof v==='bigint'?String(v):v)
        }""")
    p.goto(CASINO)
    before=wallet();records=ledger()
    p.locator('a[href="'+PARTY+'"]').first.click()
    assert p.title()=='hophopPARTY R02.3'
    def click(a):p.locator('[data-a='+a+']').click()
    click('g3');click('remove');p.wait_for_timeout(350);click('remove');click('start')
    click('reveal');click('ok')
    p.wait_for_function("async()=>(await (await import('./js/storage.js')).read('active')).scores.every(x=>x===10)")
    assert ledger()==records
    p.go_back()
    assert p.url.startswith(CASINO) and wallet()==before and ledger()==records
    print('Casino → DUEL (+10 PP each) → casino: five wallet figures and persisted ledger match',flush=True)
    browser.close()

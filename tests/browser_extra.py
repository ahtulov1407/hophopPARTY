"""Mobile UI checks for persistence, offline start, feedback, editing and history."""
from playwright.sync_api import sync_playwright
from browser import URL
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':375,'height':667},is_mobile=True)
    ctx.add_init_script("""window.vibrations=[];Object.defineProperty(navigator,'vibrate',{value:p=>{vibrations.push(p);return true}})
    window.tg=[];window.Telegram={WebApp:{ready:()=>tg.push('ready'),expand:()=>tg.push('expand')}};""")
    p=ctx.new_page();p.goto(URL);p.wait_for_selector('[data-a=g5]')
    def click(a):p.locator('[data-a="'+a+'"]').click()
    assert p.evaluate("tg.join(',')")=='ready,expand'
    click('settings');assert p.locator('#sound').is_checked() and p.locator('#vib').is_checked()
    click('editor');p.locator('#cardtext').fill('Контрольный бумажный дракон');click('savecard')
    p.wait_for_function("()=>!!document.querySelector('#cardid')?.value")
    p.reload();click('settings');click('editor');p.locator('#search').fill('Контрольный бумажный дракон');click('find')
    assert p.locator('#cardid option').count()==2
    p.evaluate("async()=>{await navigator.serviceWorker.ready}");p.reload();p.wait_for_selector('[data-a=g5]')
    ctx.set_offline(True);p.reload();p.wait_for_selector('[data-a=g7]');click('g1');click('start');click('reveal')
    assert p.locator('.secret').inner_text();ctx.set_offline(False)
    p.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden}""")
    assert p.locator('h1').inner_text()=='Пауза'
    p.wait_for_timeout(1100);r=p.evaluate("async()=>(await (await import('./js/storage.js')).read('active')).remaining")
    p.wait_for_timeout(1100);assert p.evaluate("async()=>(await (await import('./js/storage.js')).read('active')).remaining")==r
    click('home');p.on('dialog',lambda d:d.accept());click('abandon')
    print('Offline start, editor, Telegram bridge mock and visibility pause passed',flush=True)
    p.evaluate("""async()=>{window.samples=[];const raw=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(node,...args){if(node instanceof AudioDestinationNode){
        if(!window.tap){window.tap=this.context.createAnalyser();raw.call(tap,node)}
        return raw.call(this,tap)}return raw.call(this,node,...args)};}""")
    for beat in ['OLD SCHOOL','UNDERGROUND','BOOM BAP','TRAP','MONARCHY']:
        p.evaluate("async b=>{const a=await import('./js/audio.js');a.startBeat(b)}",beat)
        p.wait_for_function("""()=>{if(!window.tap)return false;const a=new Float32Array(tap.fftSize);tap.getFloatTimeDomainData(a);return a.some(x=>Math.abs(x)>0.001)}""")
        p.evaluate("async()=>(await import('./js/audio.js')).stopBeat()")
        p.wait_for_timeout(350)
    assert p.evaluate('vibrations.length')>0
    print('Five beat generators produced audio samples; vibration API invoked',flush=True)
    for i in range(21):
        click('games');click('g1');p.locator('#ranked').uncheck();click('start');click('early');click('finish')
    p.wait_for_function("()=>document.querySelectorAll('.panel').length===20")
    print('History capped at 20 completed sessions',flush=True)
    browser.close()

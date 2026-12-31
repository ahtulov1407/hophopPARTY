"""Play all seven DUEL modes via mobile UI, including save/resume and clock expiry."""
from playwright.sync_api import sync_playwright
from browser import URL

def play(browser,game):
    context=browser.new_context(viewport={'width':320 if game%2 else 390,'height':750},is_mobile=True,has_touch=True)
    p=context.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.clock.install()
    p.goto(URL)
    def click(a):
        p.locator('[data-a="'+a+'"]').click(timeout=5000)
        p.clock.run_for(380)
    def state():
        return p.evaluate("async()=>(await import('./js/storage.js')).read('active')")
    click('g'+str(game));click('remove');click('remove')
    assert 'DUEL' in p.locator('section').inner_text() and not p.locator('#team,#t0,#t1').count()
    p.locator('#p0').fill('Лена');p.locator('#p1').fill('Артём')
    if game!=7:
        for i,level in enumerate(['EASY','MEDIUM','HARD']):
            p.locator('#diff'+level).set_checked(bool((game if game<6 else 7)&(1<<i)))
        assert not p.locator('#cat3').is_checked() and not p.locator('#cat4').is_checked()
    if game==5:p.locator('#goal').fill('10')
    click('start')
    stages=set()
    for _ in range(500):
        s=state()
        assert s['cfg']['duel'] and not s['cfg']['team']
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        g=s['game'];stages.add(g);phase=s['phase']
        if phase=='end':
            assert s['scores'][0]>s['scores'][1]
            assert 'Победитель' in p.locator('section').inner_text()
            click('finish')
            assert all(x in p.locator('section').inner_text() for x in ['Лена','Артём','DUEL'])
            break
        if phase=='table':click('advance');continue
        if g==4 and s.get('qtype')=='estimation' and phase in ['play','handoff']:
            assert '2718281828' not in p.locator('section').inner_text()
        if phase=='handoff':
            assert not p.locator('#draft').count()
            if s.get('card') and 'question' in s['card']:
                assert s['card']['question'] not in p.locator('body').inner_text()
            click('reveal');continue
        if phase=='mcHandoff':
            assert not p.locator('#draft').count()
            click('perform');continue
        if phase=='perform':
            assert s['activeBeat']==('TRAP' if s['side']==0 else 'BOOM BAP')
            assert 'сольный куплет' in p.locator('.secret').inner_text()
            p.clock.fast_forward(600000)
            assert state()['phase']=='perform'
            p.locator('#lines').fill('4')
            if s['side']==0:
                p.locator('#rhymes').fill('3')
                p.locator('input[id^=vote]').fill('2')
            vote=p.locator('input[id^=vote]')
            assert vote.count()==1
            if game==7:
                vote.fill('5');click('rapdone')
                assert state()['phase']=='perform' and state()['scores']==s['scores']
                vote.fill('2' if s['side']==0 else '0')
            click('rapdone')
            expected=list(s['scores'])
            expected[s['side']]+=5 if s['side']==0 else 0
            assert state()['scores']==expected
            continue
        assert phase=='play'
        if g in [1,3]:
            click('ok')
            after=state()
            assert after['scores']==[v+10 for v in s['scores']] and after['actor']==s['actor'] and after['card']['id']!=s['card']['id']
            if game==1 and s['turn']==0:
                click('pause');p.reload();click('resume');click('unpause')
                assert state()['id']==s['id'] and state()['card']==after['card']
            if s['side']==1:
                click('fault');click('person'+str(s['actor']))
            click('endturn')
        elif g==2:
            if s['side']==0:
                click('ok')
            else:
                click('skip')
                if state()['pending']:click('person'+str(s['actor']))
            click('endturn')
        elif g==4:
            if s['side']==0:
                p.locator('#draft').fill(str(2718281828 if s['qtype']=='estimation' else s['card']['acceptedAnswers'][0]))
                click('submit')
            else:
                assert p.locator('#draft').input_value()==''
                click('blank')
        else:
            assert s['remaining']<=300000 and s['remaining']>=290000
            p.locator('#soloBeat').select_option('TRAP' if s['side']==0 else 'BOOM BAP')
            p.locator('#draft').fill('сольный куплет')
            click('block')
            assert state()['block']!=s['block'] and state()['draft']=='сольный куплет'
            p.clock.fast_forward(301000)
            p.wait_for_selector('[data-a=perform]')
    else:raise AssertionError('No result')
    if game==6:assert stages=={1,2,3,4,7}
    assert not errors,errors
    context.close()
    print('DUEL G0'+str(game)+' complete',flush=True)

def difficulty(browser):
    for mask in range(1,8):
        ctx=browser.new_context(viewport={'width':320,'height':650},is_mobile=True)
        p=ctx.new_page();p.goto(URL)
        def click(action):p.locator('[data-a='+action+']').click()
        click('g3');click('remove');p.wait_for_timeout(350);click('remove')
        levels=['EASY','MEDIUM','HARD']
        for level in levels:p.locator('#diff'+level).uncheck()
        assert p.locator('[data-a=start]').is_disabled()
        selected=[level for i,level in enumerate(levels) if mask&(1<<i)]
        for level in selected:p.locator('#diff'+level).check()
        click('start');click('reveal')
        s=p.evaluate("async()=>(await import('./js/storage.js')).read('active')")
        assert s['cfg']['duel'] and s['cfg']['difficulty']==selected and s['card']['difficulty'] in selected
        ctx.close()
    print('DUEL: empty selection blocked, all seven difficulty selections launched',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        difficulty(browser)
        for game in range(1,8):play(browser,game)
        browser.close()

"""REM-005: exercise real team setup, timed turns and six hosts on a mobile viewport."""
from playwright.sync_api import sync_playwright
from browser import URL

def exercise(browser, mode, discipline):
    ctx=browser.new_context(viewport={'width':375,'height':667},is_mobile=True,has_touch=True)
    # Choose the first mixed discipline deterministically via the normal shuffle.
    if mode in (5,6):
        ctx.add_init_script('Math.random=()=>'+('0.01' if discipline==1 else '0.45'))
    p=ctx.new_page()
    p.clock.install()
    p.goto(URL)
    def click(action):
        p.locator('[data-a="'+action+'"]').click()
        p.clock.run_for(340)
    def state():
        return p.evaluate("async()=>(await import('./js/storage.js')).read('active')")
    click('g'+str(mode))
    click('add');click('add')
    if mode!=6:p.locator('#team').check()
    p.locator('#time'+str(discipline)).select_option('30')
    click('start')
    teams=[[],[]]
    previous=None
    for turn in range(6):
        s=state()
        assert s['game']==discipline and s['phase']=='handoff'
        side,actor=s['side'],s['actor']
        assert side!=previous and actor in s['sides'][side] and actor not in teams[side]
        previous=side
        teams[side].append(actor)
        click('reveal')
        p.wait_for_selector('#clock')
        p.clock.run_for(4000)
        first=int(p.locator('#clock').inner_text().split()[0])
        assert first<=27,(first,state()['remaining'],state()['cfg']['time'])
        seen={state()['card']['id']}
        scores=list(s['scores'])
        for action in ['ok','ok','ok','skip','skip','skip','fault']:
            click(action)
            after=state()
            assert after['phase']=='play' and after['side']==side and after['actor']==actor
            assert not after['pending'] and not p.locator('[data-a^=person]').count()
            assert int(p.locator('#clock').inner_text().split()[0])<=first
            assert after['card']['id'] not in seen
            seen.add(after['card']['id'])
            scores[side]+={'ok':10,'skip':0,'fault':-10}[action]
            assert after['scores']==scores
        assert p.locator('[data-a=skip]').is_disabled()
        p.clock.fast_forward(27000)
        p.wait_for_selector('[data-a=advance]' if turn==5 else '[data-a=reveal]')
        assert state()['scores']==scores
    assert [len(x) for x in teams]==[3,3] and state()['phase']=='table'
    ctx.close()
    print(f'G0{mode} / G0{discipline}: six timed turns, six hosts, verified team PP',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        cases=[(1,1),(3,3),(5,1),(5,3),(6,1),(6,3)]
        for mode,discipline in cases:exercise(browser,mode,discipline)
        browser.close()

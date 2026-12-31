"""Run against the local static app. Requires Playwright for Python and Chromium."""
import os
from playwright.sync_api import sync_playwright
URL=os.environ.get('PARTY_TEST_URL','http://127.0.0.1:8173')
def run(browser,game):
    context=browser.new_context(viewport={'width':320 if game%2 else 390,'height':750},is_mobile=True,has_touch=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.clock.install()
    page.goto(URL)
    def click(a):
        page.locator('[data-a="'+a+'"]').click(timeout=4000)
        page.clock.run_for(330)
    def snap():
        return page.evaluate("async()=>{const {read}=await import('./js/storage.js');return read('active')}")
    def width():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click(f'g{game}')
    assert not page.locator('#cat3').is_checked() and not page.locator('#cat4').is_checked()
    levels=['EASY','MEDIUM','HARD']
    start=page.locator('[data-a="start"]')
    if game!=7:
        for mask in range(8):
            for bit,level in enumerate(levels):
                page.locator('#diff'+level).set_checked(bool(mask & (1<<bit)))
            assert start.is_enabled()==bool(mask)
            width()
        selected=[levels[(game-1)%3]]
        for level in levels:
            page.locator('#diff'+level).set_checked(level in selected)
        if game in [4,5,6]:
            page.locator('details').filter(has=page.locator('#exactdiffEASY')).locator('summary').click()
            page.locator('#exactdiff'+selected[0]).uncheck()
            assert start.is_disabled()
            page.locator('#exactdiff'+selected[0]).check()
            assert start.is_enabled()
    if not page.locator('#team').count()==0:page.locator('#team').check()
    if game==5:page.locator('#goal').fill('1')
    click('start')
    for _ in range(500):
        s=snap()
        width()
        if game!=7:
            assert s['cfg']['difficulty']==selected
            if s.get('card'):
                assert s['card']['difficulty'] in selected
        phase=s['phase']
        if phase=='end':
            click('finish')
            assert page.locator('h1').inner_text()=='История'
            break
        if phase=='table':
            click('advance');continue
        if phase=='handoff':
            assert not page.locator('#draft').count()
            if s.get('card') and 'question' in s['card']:assert s['card']['question'] not in page.locator('body').inner_text()
            click('reveal');continue
        if phase=='mcHandoff':
            assert 'контрольная строка' not in page.locator('body').inner_text()
            click('perform');continue
        if phase=='perform':
            assert page.locator('#draft').count()==0
            page.locator('#lines').fill('3')
            page.locator('#rhymes').fill('2' if s['side']==0 else '0')
            click('rapdone');continue
        assert phase=='play',phase
        if s['game']==4:
            if s['side']==0:
                card=s['card']
                page.locator('#draft').fill(str(card['answer'] if s['qtype']=='estimation' else card['acceptedAnswers'][0]))
                click('submit')
            else:click('blank')
        elif s['game']==7:
            page.locator('#draft').fill('контрольная строка');before=snap()['block'];click('block')
            assert snap()['block']!=before
            page.clock.fast_forward(301000);page.wait_for_selector('[data-a="perform"]')
        else:
            if game==1 and not getattr(run,'restored',False):
                for i in range(3):click('skip')
                assert page.locator('[data-a="skip"]').is_disabled()
                secret=snap()['card']['text']
                click('pause');remaining=snap()['remaining'];page.clock.fast_forward(60000)
                assert snap()['remaining']==remaining
                page.reload();click('resume');assert secret not in page.locator('body').inner_text()
                click('unpause');assert page.locator('.secret').inner_text()==secret
                run.restored=True
            if s['side']==0:click('ok')
            elif s['game']!=2:click('fault')
            click('endturn')
    else:raise AssertionError('End not reached')
    assert not errors,errors
    context.close()
    print('Browser G0'+str(game)+' complete',flush=True)
if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        for game in [1,2,3,4,5,6,7]:run(browser,game)
        browser.close()

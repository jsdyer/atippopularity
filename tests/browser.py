"""Run after building dist. All requests stay local."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright


def exercise(browser, url, width):
    errors = []
    p = browser.new_page(viewport={'width':width, 'height':800})
    p.set_default_timeout(20000)
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.route('**/assets/tool-metrics.js', lambda r: r.fulfill(body='',content_type='text/javascript'))
    p.goto(url)
    p.wait_for_selector('#patterns')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.locator('#leaders li').count()==10
    p.click('[data-rank=months]')
    p.wait_for_selector('#rank-heading:text("Most months")')
    p.locator('#leaders li').nth(2).get_by_role('button',name='Use ',exact=False).last.click()
    p.wait_for_selector('#patterns')
    selected=p.locator('.calendar-card h3').all_inner_texts()
    p.reload()
    p.wait_for_selector('#patterns')
    assert p.locator('.calendar-card h3').all_inner_texts()==selected
    p.locator('.calendar-card').first.locator('td button').first.click()
    p.locator('.readout button').first.click()
    p.wait_for_selector('#ranking')
    assert p.input_value('#from')==p.input_value('#to')
    p.go_back()
    p.wait_for_function("document.querySelector('#from').value !== document.querySelector('#to').value")
    p.click('#jump-search')
    p.fill('#q','no-such-record-zzzzz')
    p.wait_for_selector('#status:text("No packages")')
    assert p.is_hidden('#patterns')
    p.click('#reset')
    p.wait_for_selector('#patterns')
    p.locator('#leaders .lead-button').first.click()
    p.wait_for_selector('dialog[open]')
    p.reload()
    p.wait_for_selector('dialog[open]')
    p.get_by_role('button',name='Close',exact=True).click()
    p.wait_for_function("!location.hash.includes('record=')")
    p.click('#next')
    p.wait_for_selector('#page:text("Page 2")')
    assert not errors,errors
    p.close()
    p=browser.new_page(viewport={'width':width,'height':800},java_script_enabled=False)
    p.goto(url+'request-patterns/')
    assert p.locator('td.burst a').inner_text()=='999'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.close()


if __name__ == '__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='dist'))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            for width in (320,1100):
                exercise(b,f'http://127.0.0.1:{server.server_port}/',width)
            b.close()
            print('Desktop and phone checks passed')
    finally:
        server.shutdown()

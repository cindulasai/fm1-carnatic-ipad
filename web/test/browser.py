# SPDX-License-Identifier: GPL-3.0-only
"""The built app in WebKit (Safari's engine) at an iPad's size, by touch.   python web/test/browser.py [SHOTDIR]
Needs: pip install playwright && playwright install webkit; web/build.sh first."""
import functools, http.server, pathlib, sys, threading

from playwright.sync_api import sync_playwright

dist = pathlib.Path(__file__).resolve().parent.parent / "dist"
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm", ".js": "text/javascript"}

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(dist)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"


def shot(page, name):
    if shots:
        page.screenshot(path=str(shots / f"{name}.png"))


def at(page, expr):
    """A point of the panel, given in its own units, as page pixels."""
    return page.evaluate(f"""() => {{ const r = document.getElementById('panel').getBoundingClientRect();
        const l = Panel.layout(Panel.H * innerWidth / innerHeight), k = r.width / l.w, [x, y] = {expr};
        return [r.left + x * k, r.top + y * k]; }}""")


def tap(page, expr):
    x, y = at(page, expr)
    page.touchscreen.tap(x, y)
    page.wait_for_timeout(400)


def pixels(page):
    return page.evaluate("document.getElementById('panel').toDataURL()")


button = lambda n: f"(b => [b.x + b.w / 2, b.y + b.h / 2])(l.buttons.find(b => b.name === '{n}'))"

with sync_playwright() as p:
    browser = p.webkit.launch()
    context = browser.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=2)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(url)
    page.wait_for_timeout(500)
    shot(page, "1-start")
    page.locator("#go").tap()
    page.wait_for_selector("#start", state="hidden", timeout=15000)
    page.wait_for_timeout(1500)
    shot(page, "2-panel")
    before = pixels(page)
    tap(page, button("PLAY"))
    page.wait_for_timeout(2500)
    assert pixels(page) != before, "PLAY changed nothing"
    shot(page, "3-playing")
    tap(page, "[l.encs[1][0] + l.encs[1][2] / 2, l.encs[1][1] + 40]")        # the middle of a strip: its list
    assert page.locator("#sheet[open]").count() == 1, "no list"
    shot(page, "4-list")
    n = page.locator("#body button").count()
    assert n > 1
    page.locator("#body button").nth(min(3, n - 1)).tap()
    page.wait_for_timeout(600)
    assert page.locator("#sheet[open]").count() == 0
    tap(page, "l.menu")
    assert page.locator("#sheet[open]").count() == 1
    shot(page, "5-menu")
    page.get_by_role("button", name="Back up").tap()
    page.get_by_role("button", name="Save the file").wait_for(timeout=5000)
    page.locator("#close").tap()
    # restore: a wrong file changes nothing and says so
    tap(page, "l.menu")
    with page.expect_file_chooser() as chooser:
        page.get_by_role("button", name="Restore").tap()
    chooser.value.set_files(files=[{"name": "x.fm1backup", "mimeType": "application/octet-stream", "buffer": b"nonsense"}])
    page.get_by_role("button", name="Restore").tap()
    page.wait_for_function("document.getElementById('notice').textContent.includes('Nothing was changed')")
    # the settings are kept, and it opens with no internet
    assert page.evaluate("""() => new Promise(ok => { const q = indexedDB.open('fm1-carnatic'); q.onsuccess = () => {
        const g = q.result.transaction('s').objectStore('s').get('save'); g.onsuccess = () => ok(g.result ? g.result.length : 0); }; })""") > 200000
    page.evaluate("navigator.serviceWorker && navigator.serviceWorker.ready")
    has_sw = page.evaluate("'serviceWorker' in navigator")
    if has_sw:
        page.wait_for_timeout(1000)
        server.shutdown()
        server.server_close()
        page.reload()
        page.locator("#go").tap()
        page.wait_for_selector("#start", state="hidden", timeout=15000)
        shot(page, "6-offline")
    page.set_viewport_size({"width": 820, "height": 1180})
    page.wait_for_timeout(300)
    assert page.locator("#turn").is_visible()
    shot(page, "7-portrait")
    # (WebKit's screenshot adds a style of its own, which the page's policy rightly refuses)
    assert not [e for e in errors if not (shots and "stylesheet" in e)], errors
    print("browser: all passed" + ("" if has_sw else " (offline NOT checked: no service worker in this browser)"))
    browser.close()

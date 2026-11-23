"""Run with python3 tests/browser.py and a local Google Chrome installation."""
from pathlib import Path
from tempfile import TemporaryDirectory
from contextlib import contextmanager
from playwright.sync_api import sync_playwright, expect

EXT = Path(__file__).resolve().parents[1] / "extension"
FORM = """<form><label>Förnamn *<input id=a></label><input name=lastName>
<label for=c>Postort</label><input id=c><label>Postnummer<input id=d></label>
<label>Meddelande<textarea></textarea></label><label>Leveransval<input id=e></label>
<label>Telefon<input id=f autocomplete=off></label></form>"""
URL = "https://checkout.test/"

@contextmanager
def browser():
    with TemporaryDirectory() as profile, sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(profile, channel="chrome", headless=True,
            args=["--enable-unsafe-extension-debugging"], ignore_default_args=["--disable-extensions"])
        try:
            connection = ctx.browser.new_browser_cdp_session()
            ext_id = connection.send("Extensions.loadUnpacked", {"path": str(EXT)})["id"]
            yield ctx, ext_id
        finally:
            ctx.close()

def run():
    with browser() as (ctx, ext_id):
        page = ctx.new_page()
        ctx.route("https://*.test/**", lambda route: route.fulfill(body=FORM, content_type="text/html; charset=utf-8"))
        page.goto(URL)
        def attr(selector, value):
            expect(page.locator(selector)).to_have_attribute("autocomplete", value)
        attr("#a", "given-name")
        attr("[name=lastName]", "family-name")
        attr("#c", "address-level2")
        attr("#d", "postal-code")
        attr("#f", "off")
        assert page.locator("textarea").get_attribute("autocomplete") is None
        page.evaluate("document.querySelector('#a').replaceWith(document.querySelector('#a').cloneNode())")
        page.locator("#a").evaluate("(e) => e.removeAttribute('autocomplete')")
        attr("#a", "given-name")
        page.locator("label[for=c]").evaluate("e => e.textContent='Meddelande'")
        expect(page.locator("#c")).not_to_have_attribute("autocomplete", "address-level2")
        page.reload()

        worker = next(w for w in ctx.service_workers if ext_id in w.url)
        def badge(expected):
            for _ in range(60):
                actual = worker.evaluate("""async () => {
                  const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
                  return chrome.action.getBadgeText({tabId: tab.id});
                }""")
                if actual == expected:
                    return
                page.wait_for_timeout(50)
            raise AssertionError(f"Expected badge {expected!r}, got {actual!r}")

        badge("4")
        page.evaluate("""() => {
          const frame = document.createElement("iframe");
          frame.src = "https://another.test/";
          document.body.append(frame);
        }""")
        badge("8")
        page.locator("#a").evaluate("e => e.parentElement.style.display = 'none'")
        badge("7")
        assert worker.evaluate("""async () => {
          const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
          return chrome.action.getTitle({tabId:tab.id});
        }""").endswith("7 synliga av 8 märkta fält")
        page.locator("#a").evaluate("e => e.parentElement.style.display = ''")
        badge("8")
        page.locator("iframe").evaluate("frame => frame.remove()")
        badge("4")
        def choose(choice, selector="#e"):
            page.locator(selector).click(button="right")
            page.keyboard.press("Escape")
            worker.evaluate("""async ([url, choice]) => {
              const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
              await chrome.tabs.sendMessage(tab.id, {choice}, {frameId: 0});
            }""", [URL, choice])
        choose("organization")
        badge("5")
        attr("#e", "organization")
        page.reload()
        attr("#e", "organization")
        other = ctx.new_page()
        other.goto("https://another.test/")
        expect(other.locator("#a")).to_have_attribute("autocomplete", "given-name")
        other_field = other.locator("#e")
        other_field.evaluate("e => e.id = 'different'")
        other_field = other.locator("#different")
        expect(other_field).to_have_attribute("autocomplete", "organization")
        other_field.evaluate("e => e.setAttribute('aria-label','Postort')")
        expect(other_field).to_have_attribute("autocomplete", "address-level2")
        other_field.evaluate("e => e.removeAttribute('aria-label')")
        expect(other_field).to_have_attribute("autocomplete", "organization")
        page.bring_to_front()
        choose("forget")
        expect(other_field).not_to_have_attribute("autocomplete", "organization")
        choose("organization", "#c")
        attr("#c", "organization")
        page.reload()
        attr("#c", "organization")
        other.reload()
        expect(other.locator("#c")).to_have_attribute("autocomplete", "address-level2")
        choose("forget", "#c")
        attr("#c", "address-level2")
        other.close()
        badge("4")
        expect(page.locator("#e")).not_to_have_attribute("autocomplete", "organization")

        cdp = ctx.new_cdp_session(page)
        tree = cdp.send("DOM.getDocument")["root"]["nodeId"]
        node = cdp.send("DOM.querySelector", {"nodeId": tree, "selector": "#a"})["nodeId"]
        backend = cdp.send("DOM.describeNode", {"nodeId": node})["node"]["backendNodeId"]
        fields = {"NAME_FIRST":"Lisa", "NAME_LAST":"Exempel", "ADDRESS_HOME_CITY":"Örebro",
                  "ADDRESS_HOME_ZIP":"70210", "ADDRESS_HOME_COUNTRY":"SE"}
        cdp.send("Autofill.trigger", {"fieldId":backend, "address":{"fields":[
            {"name":k,"value":v} for k,v in fields.items()]}})
        for selector, value in zip(("#a","[name=lastName]","#c","#d","textarea"),
                                   ("Lisa","Exempel","Örebro","70210","")):
            expect(page.locator(selector)).to_have_value(value)
        page.locator("form").evaluate("form => form.remove()")
        badge("")
        print(ctx.browser.version, "OK: rules, rerender, site correction, reload, reset, native address fill")

if __name__ == "__main__":
    run()

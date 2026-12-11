from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)[:200]))
    page.goto("http://localhost:3000/?airport=tapis_bagages_1", wait_until="networkidle", timeout=45000)
    page.wait_for_timeout(3000)
    page.screenshot(path="/home/z/verify-9-airport.png")
    print("OK  9-airport-zone")
    # Click "Signaler un problème" if present to see problem photo cards
    for label in ["Signaler", "problème", "probleme"]:
        try:
            page.get_by_text(label, exact=False).first.click(timeout=3000)
            page.wait_for_timeout(2000)
            page.screenshot(path="/home/z/verify-10-airport-problems.png")
            print(f"OK  10-airport-problems (clicked '{label}')")
            break
        except Exception:
            continue
    browser.close()
print("CONSOLE ERRORS:", " | ".join(errors[:8]) if errors else "none")

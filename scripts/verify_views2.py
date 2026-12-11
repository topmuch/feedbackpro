from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)[:200]))
    for url, name in [
        ("http://localhost:3000/?cityPlate=plate-test-001", "4-city-home"),
    ]:
        try:
            page.goto(url, wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(3000)
            page.screenshot(path=f"/home/z/verify-{name}.png", full_page=False)
            print(f"OK  {name}")
        except Exception as e:
            print(f"FAIL {name}: {str(e)[:150]}")
    browser.close()
print("CONSOLE ERRORS:", " | ".join(errors[:8]) if errors else "none")

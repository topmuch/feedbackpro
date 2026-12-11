from playwright.sync_api import sync_playwright

shots = [
    ("http://localhost:3000/?hotel=room-f27e7eb0", "1-hotel-room-home"),
    ("http://localhost:3000/?hotel=table-5cf54a40", "2-hotel-table-home"),
    ("http://localhost:3000/", "3-main-page"),
]

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)[:200]))
    for url, name in shots:
        try:
            page.goto(url, wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(2500)
            page.screenshot(path=f"/home/z/verify-{name}.png")
            print(f"OK  {name}  title={page.title()}")
        except Exception as e:
            print(f"FAIL {name}: {str(e)[:150]}")
    browser.close()

print("CONSOLE ERRORS:", " | ".join(errors[:10]) if errors else "none")

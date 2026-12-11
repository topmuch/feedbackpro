from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)[:200]))
    page.goto("http://localhost:3000/?vipTable=vip-test-001", wait_until="networkidle", timeout=45000)
    page.wait_for_timeout(3000)
    try:
        page.get_by_text("Enter the lounge").click()
        page.wait_for_timeout(3000)
        page.screenshot(path="/home/z/verify-7-vip-services.png")
        print("OK  7-vip-services")
        # try scrolling to see cards
        page.mouse.wheel(0, 600)
        page.wait_for_timeout(1200)
        page.screenshot(path="/home/z/verify-8-vip-services-scrolled.png")
        print("OK  8-vip-services-scrolled")
    except Exception as e:
        print("FAIL:", str(e)[:150])
    browser.close()
print("CONSOLE ERRORS:", " | ".join(errors[:8]) if errors else "none")

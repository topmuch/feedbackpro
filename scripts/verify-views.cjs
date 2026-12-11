/* Verification script: screenshot hotel scan views + check console errors */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); // mobile PWA size
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)));

  const shots = [
    { url: 'http://localhost:3000/?hotel=room-f27e7eb0', name: '1-hotel-room-home' },
    { url: 'http://localhost:3000/?hotel=table-5cf54a40', name: '2-hotel-table-home' },
    { url: 'http://localhost:3000/', name: '3-main-page' },
  ];

  for (const s of shots) {
    try {
      await page.goto(s.url, { waitUntil: 'networkidle', timeout: 45000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `/home/z/verify-${s.name}.png`, fullPage: false });
      console.log(`OK  ${s.name}  title=${await page.title()}`);
    } catch (e) {
      console.log(`FAIL ${s.name}: ${String(e).slice(0, 150)}`);
    }
  }

  console.log('CONSOLE ERRORS:', errors.length ? errors.slice(0, 10).join(' | ') : 'none');
  await browser.close();
})();

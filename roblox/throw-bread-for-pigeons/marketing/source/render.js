// Renders marketing/icon.png and marketing/thumbnail.png from thumb.html (needs Playwright).
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const jobs = [
    { name: 'thumbnail.png', w: 1920, h: 1080, icon: false },
    { name: 'icon.png', w: 512, h: 512, icon: true },
  ];
  for (const j of jobs) {
    const page = await browser.newPage({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: 1 });
    await page.goto('file://' + __dirname + '/thumb.html');
    await page.evaluate(({ w, h, icon }) => {
      document.body.style.setProperty('--w', w + 'px');
      document.body.style.setProperty('--h', h + 'px');
      if (icon) document.body.classList.add('icon');
    }, j);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: __dirname + '/../' + j.name }); // into marketing/
    await page.close();
  }
  await browser.close();
})();

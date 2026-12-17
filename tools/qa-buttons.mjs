import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const out = process.env.SHOTS || 'shots/buttons';
mkdirSync(out, { recursive: true });
const errors = [];
async function check(width, height) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, isMobile: true, hasTouch: true });
  page.on('pageerror', e => errors.push(e.message));
  const home = async () => {
    await page.goto('http://127.0.0.1:' + (process.env.PORT || '5173') + '/');
    await page.waitForSelector('.floating-ai');
    await wait(450);
  };
  const tap = async selector => {
    await page.waitForSelector(selector, {visible:true, timeout:5000});
    await page.click(selector);
    await wait(650);
  };
  async function shot(name, selector) {
    await page.waitForSelector(selector, {visible:true, timeout:6000});
    await wait(450);
    const failures = await page.$eval(selector, root => {
      const issues = [];
      const box = el => el.getBoundingClientRect();
      for (const el of root.querySelectorAll('button')) {
        const r = box(el);
        if (!r.height) continue;
        const label = el.innerText || el.getAttribute('aria-label') || el.className;
        const content = el.querySelector('.ai-banner__pill,.ai-banner__copy') || el;
        if (content.scrollWidth > content.clientWidth+2 || content.scrollHeight > content.clientHeight+2) issues.push('overflow '+label);
        if (el.closest('.hscroll,.tabs')) continue;
        if (r.left < -1 || r.right > innerWidth+1) issues.push('width '+label);
        if (r.bottom > innerHeight+1 && !el.closest('.scroll')) issues.push('height '+label);
      }
      const total = root.querySelector('.cart__total-value');
      if (total && box(total).height > 32) issues.push('wrapped total');
      const banner = root.querySelector('.ai-banner--search');
      if (banner) {
        const label = box(banner.querySelector('.ai-banner__copy'));
        const art = box(banner.querySelector('.ai-banner__ill'));
        if (label.right > art.left || label.bottom > box(banner).bottom) issues.push('banner overlap');
      }
      const footer = root.querySelector('.sheet__footer');
      if (footer) {
        const buttons = [...footer.querySelectorAll('button')];
        for (const button of buttons) {
          if (box(button).width < footer.clientWidth-33 || box(button).height < 44) issues.push('footer '+button.innerText);
        }
      }
      return issues;
    });
    console.log(width, name, failures);
    errors.push(...failures.map(f=>[width,name,f]));
    await page.screenshot({path:out+'/'+width+'-'+name+'.png'});
  }
  try {
    await home();
    await shot('01-favorites','.shop');
    await tap('.floating-ai');
    await shot('02-intro','.sheet');
    await tap('.sheet .send');
    await tap('.welcome__caps button:nth-child(2)');
    await tap('.quick button');
    await shot('03-chat','.chat .quick');
    await tap('.quick button');
    await tap('.quick button');
    await shot('04-why','.sheet');
    await tap('.sheet__footer button');
    await shot('05-sources','.sheet');
    await tap('.sheet__footer button');
    await shot('06-consultant','.sheet');
    await home();
    await tap('.grid .pcard__media');
    await shot('07-product','.shop');
    await tap('.pdp__add');
    await tap('.tabbar [aria-label=cart]');
    await shot('08-cart','.shop');
    await tap('.tabbar [aria-label=profile]');
    await shot('09-profile','.shop');
    await tap('.profile__row');
    await shot('10-feedback','.sheet');
    await tap('.sheet__close');
    await tap('.shop .btn');
    await tap('.onb .btn');
    for (const name of ['11-priorities','12-budget','13-dislikes']) {
      await tap('.onb__chips button');
      await shot(name,'.onb');
      await tap('.onb .btn');
    }
    await shot('14-routine','.onb');
    await home();
    await tap('.tabbar [aria-label=search]');
    await shot('15-search','.shop');
  } finally { await browser.close(); }
}
const results = await Promise.allSettled([[320,568],[375,812],[430,932]].map(size=>check(...size)));
for (const result of results) if(result.status==='rejected') errors.push(String(result.reason));
if(errors.length) { console.error(errors); process.exitCode=1; }

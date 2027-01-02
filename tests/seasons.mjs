import {launch} from './screen.mjs';
import assert from 'node:assert/strict';
const {browser,click,key,shot,start,errors,page}=await launch(960,600);
try{
  page.setDefaultTimeout(35000);
  await click('#where');await click('[data-start=steps]');
  await start();
  await page.waitForFunction(()=>document.getElementById('area').textContent==='Lakeside Steps');
  await shot('summer-steps');
  for(const [season,label] of [['winter','winter-ice'],['summer','august-docks']]){
    await key('Escape');await click('#panel [data-do=options]');
    await page.selectOption('#season',season);
    await page.waitForFunction(s=>JSON.parse(localStorage.getItem('mendota.v1')).season===s,season);
    await click('#panel [data-do=close]');await click('#panel [data-do=resume]');
    await key('m');
    await click('[data-place=mendota]');await click('[data-action=travel]');
    await page.waitForSelector('#hud:visible');
    await page.waitForFunction(()=>document.getElementById('area').textContent==='Goodspeed Family Pier');
    await shot(label);
    await key('m');await click('[data-place=steps]');await click('[data-action=route]');
    await page.waitForSelector('#nav:visible');
    assert.match(await page.locator('#nav-info').textContent(),/Lakeside Steps.*\d+ m/);
    await click('#nav [data-do=clear]');
  }
  assert.equal(errors.length,0,errors.map(String).join('\n'));
  console.log('Both configurations travelled, rendered and routed successfully.');
}finally{await browser.close()}

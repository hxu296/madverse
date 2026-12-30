/** Verify the developer performance HUD, hotkey, map heatmap, and probe API.
 * Usage: URL=http://127.0.0.1:4173/ [CHROME=/path/to/chrome] node tests/perf-hud.mjs */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const url=process.env.URL||'http://localhost:4173/';
const chrome=process.env.CHROME||[
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].find(p=>existsSync(p));

const browser=await chromium.launch({
  executablePath:chrome,
  headless:true,
  args:['--enable-webgl','--ignore-gpu-blocklist'],
});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});

  const target=new URL(url);
  target.searchParams.set('start','terrace');
  target.searchParams.set('mode','walk');
  target.searchParams.set('quality','balanced');
  target.searchParams.set('perflog','0');

  await page.goto(target.href,{waitUntil:'networkidle',timeout:45000});
  await page.waitForFunction(()=>Boolean(window.__madversePerf),{timeout:30000});
  const play=page.getByRole('button',{name:/Play solo/i});
  if(await play.isVisible())await play.click();
  await page.waitForFunction(()=>{
    const l=document.querySelector('#loading');
    return document.body.classList.contains('playing')&&(!l||l.hidden);
  },{timeout:30000});
  await page.waitForTimeout(800);

  // 1. Hidden by default
  assert.equal(await page.locator('#perf-hud').count(),0,'HUD should not be mounted while off');
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'off');

  // 2. Shift+P cycles Off -> Full -> Compact -> Off without triggering Photo Mode
  await page.keyboard.press('Shift+KeyP');
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'full');
  assert.equal(await page.locator('#perf-hud').isVisible(),true);
  assert.equal(await page.locator('#photo').isHidden(),true,'Shift+P must not open Photo Mode');

  // Inspect view & Details drawers
  await page.locator('#perf-hud [data-act="inspect"]').click();
  await page.waitForTimeout(200);
  const inspectText=await page.locator('#perf-hud [data-k="inspect"]').innerText();
  assert.match(inspectText,/Heaviest in current view/i);
  await page.locator('#perf-hud [data-act="details"]').click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#perf-hud [data-k="details"]').isVisible(),true);

  // 3. Map heatmap legend appears when HUD is on, hides when HUD is off
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#perf-map-legend').isVisible(),true,'Heatmap legend should show when HUD is on');
  await page.locator('#perf-map-legend [data-act="toggle"]').click();
  assert.equal(await page.locator('#perf-map-legend [data-act="toggle"]').innerText(),'Show');
  await page.locator('#perf-map-legend [data-act="toggle"]').click();
  assert.equal(await page.locator('#perf-map-legend [data-act="toggle"]').innerText(),'Hide');

  // Cycle Full -> Compact -> Off while map is open
  await page.keyboard.press('Shift+KeyP');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'compact');
  await page.keyboard.press('Shift+KeyP');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'off');
  assert.equal(await page.locator('#perf-map-legend').isHidden(),true,'Heatmap legend must hide when HUD is off');

  // Close map and verify plain P still opens Photo Mode
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#photo').isVisible(),true,'Plain P should still open Photo Mode');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 4. Headless agent capture API works even when HUD is off
  await page.evaluate(()=>window.__madversePerf.startCapture('test-terrace'));
  await page.waitForTimeout(900);
  const cap=await page.evaluate(()=>window.__madversePerf.stopCapture({inspect:true}));
  assert.ok(cap&&cap.frameCount>5,'Capture should record frames');
  assert.ok(Number.isFinite(cap.fps)&&cap.fps>0,'Capture FPS should be positive');
  assert.ok(cap.inspectView&&cap.inspectView.top.length>0,'Capture should include inspectView chunks');
  assert.ok(Array.isArray(cap.findings)&&cap.findings.length>0,'Capture should include findings');

  // Verify PII-free session log payload
  const log=await page.evaluate(()=>window.__madversePerf.sessionLog());
  assert.equal(log.schemaVersion,1);
  assert.equal('branch' in log.game,false,'Session log must not include local branch names');
  assert.equal('nickname' in log.settings,false,'Session log must not include nicknames');

  assert.deepEqual(errors,[],'Expected zero console/page errors');
  console.log(`perf-hud test passed (${cap.frameCount} frames, ${cap.fps} FPS, ${cap.inspectView.top.length} chunks).`);
}finally{
  await browser.close();
}

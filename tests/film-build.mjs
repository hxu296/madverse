// Run after the standalone and Pages builds. The perf bundle is optional.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFileSync,globSync} from 'node:fs';
import {resolve} from 'node:path';

const browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'});
try{
  for(const dir of ['dist','dist-pages',process.env.PERF_BUILD].filter(Boolean)){
    const film=dir===process.env.PERF_BUILD;
    const files=globSync('**/*.js',{cwd:resolve(dir,'assets')});
    assert(files.length);
    assert.equal(files.some(f=>/filmHeight|Film · 30 FPS/.test(readFileSync(resolve(dir,'assets',f),'utf8'))),film);
    const server=await preview({configFile:false,build:{outDir:dir},preview:{host:'127.0.0.1',port:0},logLevel:'error'});
    const page=await browser.newPage();
    try{
      await page.addInitScript(()=>localStorage.setItem('mendota.v1',JSON.stringify({quality:'film',film:true,filmHeight:9000})));
      for(const args of ['','?quality=film&filmHeight=2160&perf=1']){
        await page.goto(server.resolvedUrls.local[0]+args,{waitUntil:'domcontentloaded'});
        await page.locator('#tools [data-do=options]').click();
        const quality=page.locator('#quality');
        assert.equal(await quality.locator('option[value=film]').count(),Number(film));
        assert.equal(await quality.inputValue(),film&&args?'film':'auto');
        if(film){
          await quality.selectOption('1');
          await quality.selectOption('film');
          const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mendota.v1')));
          assert.equal(saved.quality,'1');
          assert(!('film' in saved)&&!('filmHeight' in saved))
        }
      }
      console.log(dir,'Film graphics option, URL and saved preference checks passed')
    }finally{await page.close();await server.close()}
  }
}finally{await browser.close()}

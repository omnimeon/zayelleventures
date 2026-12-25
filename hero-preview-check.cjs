const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true});
 mkdirSync('hero-review',{recursive:true});
 const report=[];
 for(const [width,height] of [[1440,900],[1280,800],[390,844],[360,800],[320,640]]){
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
   await page.goto(pathToFileURL(path.resolve('index.html')).href);
   await page.locator('.hero-slide').first().evaluate(el=>el.decode());
   const rects=[];
   for(let i=0;i<3;i++){
     await page.locator('.hero-slide.is-active').evaluate(el=>el.decode());
     const result=await page.evaluate(()=>{
       const el=document.querySelector('.hero-slide.is-active'), box=document.querySelector('.hero-photos').getBoundingClientRect(), cs=getComputedStyle(el);
       return {src:el.getAttribute('src'),frame:[box.width,box.height],fit:cs.objectFit,position:cs.objectPosition,htmlWidth:document.documentElement.scrollWidth,viewport:innerWidth,visibleWidth:el.getBoundingClientRect().width,loaded:el.complete&&el.naturalWidth>0}; 
     });
     assert(result.loaded);
     assert.equal(result.fit,'cover');
     assert.equal(result.htmlWidth,result.viewport);
     rects.push(result.frame.join('x'));
     report.push({width,height,...result});
     if(width===1440||width===390||i===1) await page.screenshot({path:'hero-review/'+width+'-slide-'+(i+1)+'.png'});
     if(i<2) await page.locator('#nextSlide').click();
   }
   assert.equal(new Set(rects).size,1);
   await page.close();
 }
 await browser.close();
 writeFileSync('hero-review/metrics.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exit(1)});

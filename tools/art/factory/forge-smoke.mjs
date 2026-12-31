import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({channel:'chrome'});
try{
const p=await browser.newPage({viewport:{width:1360,height:800}});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const base=process.argv[2]||'http://127.0.0.1:5197/';
await p.goto(base+'tools/art/factory/index.html');
await p.click('a[href*="forge.html"]',{timeout:10000});
await p.waitForSelector('#download[href]');
await p.click('#hit');assert.equal(await p.inputValue('#time'),'6');
await p.screenshot({path:'.verify/forge.png'});
await p.click('#next');assert.equal(await p.inputValue('#time'),'7');
await p.click('#pins');await p.click('#bg');await p.selectOption('#library',{index:2});
await p.locator('#clips button').nth(2).click();
await p.waitForSelector('#download[href*="slash"]');
await p.locator('#dirs button').nth(3).click();
assert.match(await p.textContent('#label'),/横斩 · 西北/);
await p.setViewportSize({width:844,height:390});
await p.screenshot({path:'.verify/forge-mobile.png',fullPage:true});
await p.click('#producer button');await p.waitForSelector('dialog[open]');
await p.keyboard.press('Escape');
assert.deepEqual(errors,[]);console.log('forge smoke OK');
}finally{await browser.close()}

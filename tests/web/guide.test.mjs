import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { launch, origin, button, link } from "./browser.mjs";
import { accessible, layout, ready, screenshot } from "./checks.mjs";
import { examples, receipts } from "../../apps/web/src/lib/demo.ts";
import { explorer, short } from "../../apps/web/src/lib/program.ts";

let browser;
before(async()=>{ browser=await launch(); });
after(async()=>{ await browser?.close(); });
const endpoint = origin+"/api/demo/receipts";
const live = process.env.CB_VERIFY_LIVE === "1";

async function open(t, width=1280, mobile=false) {
  const ctx=await browser.newContext({viewport:{width,height:885},reducedMotion:"reduce",hasTouch:mobile,isMobile:mobile});
  const p=await ctx.newPage();
  const errors=[], calls=[];
  p.setDefaultTimeout(10000);
  p.on("pageerror",err=>errors.push(err.name));
  p.on("console",entry=>{ if(entry.type()==="error") errors.push(entry.text().slice(0,120)); });
  p.on("request",r=>{
    if(r.method()!=="GET" || r.url().startsWith(origin+"/api/")) calls.push([r.method(),r.url()]);
  });
  t.after(async()=>{
    await ctx.close();
    assert.deepEqual(errors,[]);
    assert.deepEqual(calls.filter(([verb,path])=>verb!=="GET" || path!==endpoint && path!==origin+"/api/programs"),[]);
  });
  return p;
}

async function follow(page,target,expected) {
  const popup = page.context().waitForEvent("page");
  await target.click();
  const tab=await popup;
  await tab.waitForURL(expected,{waitUntil:"commit"});
  assert.equal(tab.url(),expected);
  await tab.close();
}
const stages=["1 Funding","2 Review","3 Budget check","4 Revision","5 Payout"];
const checks=["60 cUSDCMock","Eligible","Needs revision","Reserved","Paid"];
const next=["Review the next report","Check 70 cUSDCMock","Reserve 1 cUSDCMock","Claim 1 cUSDCMock"];
const fields = {
  Public:["Paid","Private","Private","Private","Private","Private"],
  Sponsor:["Paid","Private","Readable","4 cUSDCMock","1 cUSDCMock","Private"],
  Triager:["Paid","Readable","Readable","Private","Private","Private"],
  Researcher:["Paid","Readable","Private","Private","1 cUSDCMock","1 cUSDCMock"],
};

test("home and demo fit both themes with no wallet or application data",async t=>{
  const page=await open(t);
  for (const [path,name] of [["/","overview"],["/demo","guide"]]) {
    await page.goto(origin+path);
    await ready(page);
    assert.equal(await page.locator("h1").count(),1);
    for (const theme of ["light","dark"]) {
      if(theme==="dark") await button(page,"Dark mode").click();
      for(const width of [1440,1280,1024,960,820,801,768,760,640,510,456,390,375,360,320]) {
        await page.setViewportSize({width,height:875});
        await layout(page);
        if([1280,390,320].includes(width)) {
          await accessible(page);
          await screenshot(page,name+"-"+theme+"-"+width);
        }
      }
    }
    await button(page,"Light mode").click();
  }
});

for (const mobile of [false,true]) test((mobile?"mobile dark":"desktop light")+" role views and five replay steps",async t=>{
  const page=await open(t,mobile?390:1280,mobile);
  await page.goto(origin);
  await ready(page);
  if(mobile) await button(page,"Dark mode").click();
  const act=async target=>mobile ? target.tap() : target.click();
  for(const role of ["Sponsor","Triager","Researcher","Public"]) {
    await act(button(page,role));
    assert.equal(await button(page,role).getAttribute("aria-pressed"),"true");
    assert.deepEqual(await page.locator("#privacy dd").allTextContents(),fields[role]);
    await layout(page);
    if(role==="Sponsor") await screenshot(page,"sponsor-"+(mobile?"mobile":"desktop"));
  }
  await act(link(page,"Start guided demo"));
  await page.waitForURL(origin+"/demo");
  await ready(page);
  for(let i=0;i<5;i++) {
    assert.equal(await button(page,stages[i]).getAttribute("aria-current"),"step");
    const values=await page.locator("main dd").allTextContents();
    assert.ok(values.includes(checks[i]));
    if(i===2) {
      assert.deepEqual(values,["70 cUSDCMock","60 cUSDCMock","Needs revision"]);
      await screenshot(page,"declined-"+(mobile?"mobile":"desktop"));
      await accessible(page);
    }
    if(i===4) assert.deepEqual(values,["1 cUSDCMock","59 cUSDCMock","Paid"]);
    await layout(page);
    if(i<4) await act(button(page,next[i]));
  }
  await act(button(page,"Back"));
  assert.equal(await button(page,stages[3]).getAttribute("aria-current"),"step");
  for (const stage of stages) {
    await act(button(page,stage));
    assert.equal(await button(page,stage).getAttribute("aria-current"),"step");
  }
  await act(button(page,"Restart"));
  assert.equal(await button(page,stages[0]).getAttribute("aria-current"),"step");
  await act(button(page,stages[4]));
  await act(link(page,"View testnet receipts"));
  await page.waitForURL(origin+"/demo#receipts");
  await act(link(page,"Compare role access"));
  await page.waitForURL(origin+"/#privacy");
  await button(page,"Sponsor").waitFor();
  await act(link(page,"Check testnet receipts"));
  await page.waitForURL(origin+"/demo#receipts");
  await link(page,"Overview").click();
  await page.waitForURL(origin+"/");
  await ready(page);
  if(mobile) {
    await button(page,"Open navigation").tap();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
  }
  await page.locator(".wallet-btn").click();
  await page.getByRole("dialog").getByText(/No browser wallet/).waitFor();
  await page.keyboard.press("Escape");
});

test("keyboard focus, anchor navigation, program catalog and BscScan destinations",async t=>{
  const page=await open(t);
  await page.context().route(explorer+"/**",route=>route.fulfill({contentType:"text/plain",body:"BscScan destination"}));
  await page.goto(origin);
  await ready(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.ok(await link(page,"Start guided demo").evaluate(el=>el.matches(":focus-visible")));
  const payout=examples[0].receipts[2].hash;
  await follow(page,link(page,short(payout)+" · Open Relay payout on BscScan"),explorer+"/tx/"+payout);
  await link(page,"Start guided demo").focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(origin+"/demo");
  await button(page,stages[0]).focus();
  await page.keyboard.press("Enter");
  await page.locator("main h2:focus").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.getByText("Eligible",{exact:true}).waitFor();
  await link(page,"Skip to receipts").click();
  await page.waitForURL(origin+"/demo#receipts");
  for(const group of examples) {
    await follow(page,link(page,short(group.address)+" · Open "+group.title+" escrow on BscScan"),explorer+"/address/"+group.address);
    for(const proof of group.receipts) {
      const list=page.getByRole("list",{name:group.title+" BscScan transactions"});
      await follow(page,list.getByRole("link",{name:new RegExp("^"+proof.label)}),explorer+"/tx/"+proof.hash);
    }
  }
  await page.route(origin+"/api/programs",r=>r.fulfill({json:[]}));
  for(const path of ["/demo","/"]) {
    await page.goto(origin+path);
    await ready(page);
    await link(page,"Browse programs").click();
    await page.waitForURL(origin+"/programs");
    await page.getByText("No matching programs",{exact:true}).waitFor();
  }
});

test("live check is optional and can recover from missing and conflicting receipts", async t=>{
  const page=await open(t,320,true);
  let replies=0;
  const values=receipts.map((r,i)=>({hash:r.hash,state:"verified",block:String(i+110)}));
  await page.route(endpoint,async route=>{
    replies++;
    const result=structuredClone(values);
    if(replies===1) result.pop();
    if(replies===2) {result[0].state="unavailable";result[3].state="mismatch";}
    if(replies===3) result[1].state="unavailable";
    return route.fulfill({json:result});
  });
  await page.goto(origin+"/demo#receipts");
  await ready(page);
  assert.equal(replies,0);
  await button(page,"Verify receipts").tap();
  await page.getByText(/Could not verify the receipts/).waitFor();
  for (const text of [/5 of 7 receipts verified/,/6 of 7 receipts verified/,/7 of 7 receipts verified/]) {
    await button(page,"Retry verification").tap();
    await page.getByText(text).waitFor();
    await layout(page);
  }
  await accessible(page);
  await button(page,"Verify again").tap();
  await page.getByText(/7 of 7 receipts verified/).waitFor();
  assert.equal(replies,5);
});

test("live public BSC receipt check from a fresh browser", {skip:!live}, async t=>{
  const page=await open(t);
  await page.goto(origin+"/demo");
  await ready(page);
  await button(page,"Verify receipts").click();
  await page.getByText("7 of 7 receipts verified.",{exact:true}).waitFor({timeout:70000});
  await accessible(page);
  await layout(page);
  await screenshot(page,"live-verified");
});

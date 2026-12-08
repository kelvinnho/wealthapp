const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

test('release uses local scripts and styles, and authorizes each inline script by its digest', () => {
  const html=fs.readFileSync('index.html','utf8').replace(/\r\n/g,'\n');
  const policy=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src=match[1].match(/\bsrc="([^"]+)"/);
    if(src) {assert.match(src[1],/^\.\/assets\//);assert.ok(fs.existsSync(src[1].split('?')[0]));}
    else assert.ok(policy.includes("'sha256-"+crypto.createHash('sha256').update(match[2]).digest('base64')+"'"));
  }
  const css=html.match(/rel="stylesheet" href="([^"]+)"/)[1];assert.ok(fs.existsSync(css.split('?')[0]));
  for(const file of ['js/mod4_wealth.js','js/store.js','assets/wealth.js']){
    const source=fs.readFileSync(file,'utf8');assert.equal(/["'][A-Z]{1,4}[- ]?\d{6,}["']/.test(source),false,file);
  }
});

test('failed offline install rejects; activation only removes caches owned by this app',async()=>{
  const handlers={},deleted=[];const root='https://fixture.example/wealth/';
  const current='wealth-pwa-%2Fwealth%2F:v2.2-stage6-r13';
  const previous='wealth-pwa-%2Fwealth%2F:v2.2-stage6-r12';
  const names=[current,previous,'other-app','wealth-pwa-%2Fother%2F:v2.2-stage6-r13','wealth-pwa-v2.2-stage6-r12'];
  const cache={
    async addAll(requests){
      assert.ok(requests.some(r=>r.url.includes('/assets/wealth.js')));
      for(const req of requests){const p=new URL(req.url).pathname.slice('/wealth/'.length);assert.ok(fs.existsSync(p||'index.html'))}
      throw new Error('simulated network outage');
    },
    async keys(){return [{url:root+'index.html'}]}
  };
  const scope={URL,Request,self:{registration:{scope:root},location:new URL(root),clients:{claim:async()=>{}},
    addEventListener:(name,fn)=>handlers[name]=fn},caches:{open:async()=>cache,keys:async()=>names,delete:async name=>deleted.push(name)}};
  vm.runInNewContext(fs.readFileSync('sw.js','utf8'),scope);
  let work;const event={waitUntil:fn=>work=fn};handlers.install(event);await assert.rejects(work,/outage/);
  assert.deepEqual(deleted,[]);handlers.activate(event);await work;
  assert.deepEqual(deleted,[previous,'wealth-pwa-v2.2-stage6-r12']);
});

// SPDX-License-Identifier: Apache-2.0
// Only the two proof-bearing inputs (image & bundle) are needed for replay.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync, cpSync, copyFileSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const root = mkdtempSync(join(tmpdir(), 'atlas-'));
const pub = join(root, 'source');
const receiver = join(root, 'reader');
for (const dir of [pub, receiver, join(receiver,'audit')]) mkdirSync(dir);
const env = home => ({ HOME:home, PATH:process.env.PATH, LC_ALL:'C.UTF-8', TZ:'UTC' });
const text = file => readFileSync(file,'utf8');
const json = file => JSON.parse(text(file));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const put = (f,s) => writeFileSync(f,s,{flag:'wx'});
const bin = name => resolve('node_modules','.bin',name);
function cli(name, args, home=receiver, negative=false) {
  const r = spawnSync(bin(name), args, {cwd:home,env:env(home),encoding:'utf8',timeout:20000});
  if (r.error) throw r.error;
  assert.equal(r.signal,null);
  if (negative) {
    assert(r.status > 0, 'A mismatched receipt should fail');
    assert.match(r.stderr+r.stdout, /sha256|pin|digest|mismatch/i);
    return;
  }
  if (r.status !== 0) throw Error(name+' '+args[0]+': '+r.stderr.slice(0,1200)+' '+r.stdout.slice(0,440));
  return r.stdout;
}
const knolo = (...args) => cli('knolo',args);
const box = (...args) => cli('knolo-box',args,pub);
const topics = {
  spacepin: 'padding', inverseedge: 'conflicts', virtualoffer: 'provides',
  versionrace: 'versionorder', branchchoice: 'alternatives'
};
const output = resolve(process.argv[3] || 'proof');
const image = join(output,'skills.v5');
const config = join(receiver,'knolo-mcp.json');
const pinFile = join(output,'pin.json');

async function queryAll(pin) {
  const server = spawn(bin('knolo-mcp'), ['--config', config], {
    env:env(receiver),cwd:receiver,stdio:['pipe','pipe','inherit']
  });
  const incoming = createInterface({input:server.stdout})[Symbol.asyncIterator]();
  let id=0;
  const send = m => server.stdin.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n');
  async function rpc(method,params) {
    send({id:++id,method,params});
    for (;;) {
      const line = await incoming.next();
      assert.equal(line.done,false,'Unexpected MCP EOF');
      const response = JSON.parse(line.value);
      if (response.id !== id) continue;
      assert(!response.error && !response.result.isError, line.value.slice(0,450));
      return response.result;
    }
  }
  const stop = setTimeout(()=>server.kill('SIGKILL'), 45000);
  const reports=[];
  try {
    const hello=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'debrel-atlas',version:'1.0.0'}});
    assert.equal(hello.serverInfo.name,'knolo');
    send({method:'notifications/initialized'});
    for (const [marker,topic] of Object.entries(topics)) {
      const reply=await rpc('tools/call',{name:'knolo_search',arguments:{query:marker,imageIds:['skills']}});
      const result=reply.structuredContent;
      const hit=result.hits[0];
      assert(hit && hit.excerpt.toLowerCase().includes(marker), 'Unexpected top hit for '+topic);
      assert.equal(hit.imageId,'skills');
      assert.equal(hit.stateRoot,pin.stateRoot);
      const id=result.receipts[0].receiptId;
      assert.match(id,/^qr_[a-z0-9]+$/i);
      const audit=json(join(receiver,'audit',id+'.json'));
      assert.equal(audit.version,'openclaw-knolo-query-v1');
      const file=join(output,topic+'.receipt.json');
      knolo('receipt','export',id,'--config',config,'--out',file);
      reports.push({topic,query:marker,topHit:hit.excerpt,receiptId:id});
      console.log('MCP hit',topic,id);
    }
    put(join(output,'search.json'),JSON.stringify(reports,null,2)+'\n');
  } finally {
    clearTimeout(stop);
    server.stdin.end();
    server.kill();
  }
}

async function build() {
  mkdirSync(output);
  mkdirSync(join(pub,'empty'));
  cpSync(resolve('skills'),join(pub,'skills'),{recursive:true});
  const src=join(pub,'box.config.json');
  box('init','--config',src,'--skills',join(pub,'skills'),'--managed-skills',join(pub,'empty'),'--agent','publisher');
  box('build','--config',src);
  const boxdir=join(pub,'.knolo','box');
  const built=json(join(boxdir,'pins.json')).scopes.skills;
  const pin={sha256:built.sha256,stateRoot:built.stateRoot};
  assert.match(pin.sha256,/^[0-9a-f]{64}$/);
  assert.match(pin.stateRoot,/^sha256-[0-9a-f]{64}$/);
  put(pinFile,JSON.stringify(pin,null,2)+'\n');
  const policy=join(output,'policy.json');
  copyFileSync(join(boxdir,'skills.v5'),image);
  copyFileSync(join(boxdir,'policy.json'),policy);
  assert.equal(digest(image),pin.sha256);
  knolo('verify',image);
  knolo('mount','add','sha256:'+pin.sha256,'--path',image,'--policy',policy,'--config',config,
    '--id','skills','--agent','receiver','--audit-dir',join(receiver,'audit'));
  await queryAll(pin);
}

function check(record) {
  const pin=json(pinFile);
  assert.equal(digest(image),pin.sha256);
  const results=json(join(output,'search.json'));
  const bytes=readFileSync(image);
  const ids=new Set(), hits=new Set();
  assert.equal(results.length,Object.keys(topics).length);
  for (const [marker,topic] of Object.entries(topics)) {
    const row=results.find(r=>r.topic===topic);
    assert(row && row.query===marker && row.topHit.toLowerCase().includes(marker));
    const file=join(output,topic+'.receipt.json');
    const bundle=json(file);
    const rec=bundle.receipt;
    assert.equal(rec.receiptId,row.receiptId);
    assert(!ids.has(rec.receiptId));
    ids.add(rec.receiptId);
    assert.equal(rec.query,marker);
    assert.deepEqual(rec.queryResult.plan.textQuery.terms.map(t=>t.text),[marker]);
    assert.equal(rec.hitCount,1);
    const object=rec.queryResult.hits[0].objectId;
    assert(!hits.has(object));
    hits.add(object);
    assert.equal(rec.returned[0].objectId,object);
    assert.equal(rec.authorization.allowedHits[0].objectId,object);
    const path='skills/'+topic+'/SKILL.md';
    assert.equal(row.topHit.split('\n')[0],'source: '+path);
    assert.equal(row.topHit.split('\n').slice(3).join('\n').trim(),text(path).trim());
    assert(bytes.includes(Buffer.from(row.topHit)));
    const outputText=knolo('receipt','verify',file,'--pack',image);
    const checked=JSON.parse(outputText);
    assert.equal(checked.receiptId,row.receiptId);
    assert.equal(checked.ok,true);
    assert.equal(checked.decision,'allow');
    const citeText=knolo('receipt','cite',file,'--pack',image);
    const citation=JSON.parse(citeText);
    assert.equal(citation.version,'knolo-verified-answer-v1');
    assert.equal(citation.pack.byteSha256,pin.sha256);
    assert.equal(citation.pack.stateRoot,pin.stateRoot);
    assert.equal(citation.bundleSha256,'sha256-'+digest(file));
    const cf=join(output,topic+'.cite.json');
    const vf=join(output,topic+'.verify.txt');
    if(record) {put(cf,citeText); put(vf,outputText);}
    else {assert.deepEqual(json(cf),citation); assert.equal(text(vf).trim(),outputText.trim());}
    console.log('Verified',topic,citation.bundleSha256);
  }
  const bad=json(join(output,'padding.receipt.json'));
  bad.pack.byteSha256='0'.repeat(64);
  const wrong=join(receiver,'wrong-pin.json');
  put(wrong,JSON.stringify(bad));
  cli('knolo',['receipt','verify',wrong,'--pack',image],receiver,true);
  console.log('Negative control: a mismatched pin was rejected');
}
const mode=process.argv[2];
assert(['build','verify'].includes(mode),'Usage: node replay.mjs build|verify [proof-directory]');
if(mode==='build') await build();
check(mode==='build');

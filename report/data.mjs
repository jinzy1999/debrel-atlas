// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readOracle } from './compare.mjs';

const file = name => readFileSync(new URL('../'+name, import.meta.url));
const json = name => JSON.parse(file(name));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function loadData() {
  const pack = file('proof/skills.v5');
  const pin = json('proof/pin.json');
  assert.equal(sha(pack),pin.sha256);
  const fixtures = json('test/cases.json');
  const oracle = file('proof/oracle.txt').toString();
  const {byId} = readOracle(fixtures,oracle);
  const topics = new Set([...byId.values()].map(r=>r.topic).filter(Boolean));
  assert.equal(topics.size,5);
  const hits = json('proof/search.json');
  assert.equal(hits.length,topics.size);
  const notes = {};
  for (const topic of topics) {
    const path = 'proof/'+topic+'.';
    const bytes = file(path+'receipt.json');
    const {receipt:r} = JSON.parse(bytes);
    const cite = json(path+'cite.json');
    const check = json(path+'verify.txt');
    const hit = hits.find(row => row.topic === topic);
    assert.equal(r.receiptId,hit.receiptId);
    assert.equal(r.query,hit.query);
    assert.equal(r.hitCount,1);
    assert.equal(r.returned.length,1);
    assert.equal(r.returned[0].objectId,r.queryResult.hits[0].objectId);
    assert.equal(r.returned[0].objectId,r.authorization.allowedHits[0].objectId);
    assert.equal(check.receiptId,r.receiptId);
    assert.equal(check.ok,true);
    assert.equal(check.decision,'allow');
    for (const header of [check,r,cite.pack]) {
      assert.equal(header.byteSha256,pin.sha256);
      assert.equal(header.stateRoot,pin.stateRoot);
    }
    assert.equal(cite.bundleSha256,'sha256-'+sha(bytes));
    assert.ok(pack.includes(Buffer.from(hit.topHit)));
    assert.equal(hit.topHit.split('\n').slice(3).join('\n').trim(),
      file('skills/'+topic+'/SKILL.md').toString().trim());
    notes[topic] = {marker:r.query,id:r.receiptId,excerpt:hit.topHit,
      digest:cite.bundleSha256,receipt:bytes.toString('base64')};
  }
  return {fixtures,oracle,notes,pin,image:pack.toString('base64'),sample:json('report/sample.json')};
}

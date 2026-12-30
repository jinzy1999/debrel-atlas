// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadData } from '../report/data.mjs';

const src = path => new URL('../'+path,import.meta.url);
const data = loadData();
const all = data.fixtures.cases.map(([id,,,,decision]) =>
  ({id,match:['met','triggered'].includes(decision)?'yes':'no',decision}));
const packet = results => JSON.stringify({format:'debrel-results-v1',results});

test('CLI separates disagreement, incomplete coverage and invalid input', () => {
  for (const [input,status] of [[packet(all),0],[JSON.stringify(data.sample),1],
    [packet(all.slice(0,-1)),2],['null',3],['not JSON',3]]) {
    const r = spawnSync(process.execPath,[fileURLToPath(src('report/cli.mjs')),'-'],
      {input,encoding:'utf8',timeout:10000});
    assert.equal(r.status,status,r.stderr);
    if (status===1) {
      const {failures} = JSON.parse(r.stdout);
      assert.deepEqual(failures.map(f=>f.id),['WS04','NEG02','VER02']);
      for (const f of failures) assert.equal(f.reading.id,data.notes[f.topic].id);
    }
  }
});

// Exercise the committed inline program using just the DOM operations it needs.
// The downloads below are read from intercepted Blobs. No browser or network.
function page() {
  const html = readFileSync(src('docs/index.html'),'utf8');
  const [script] = html.matchAll(/<script>([\s\S]*?)<\/script>/g);
  const hash = createHash('sha256').update(script[1]).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"));
  const files = new Map();
  function createElement(tag) {
    return {tag,children:[],append(...items){this.children.push(...items);},
      replaceChildren(){this.children=[];}, focus(){}, remove(){},
      click(){if (this.tag==='a') files.set(this.download,this.href); else this.onclick();}};
  }
  const ids = [...html.matchAll(/ id="([A-Za-z]+)"/g)].map(m=>m[1]);
  const nodes = Object.fromEntries(ids.map(id=>[id,createElement(id)]));
  const document = {createElement,getElementById:id=>nodes[id],body:createElement('body')};
  runInNewContext(script[1],{document,Blob,atob,URL:{createObjectURL:b=>b},setTimeout(){}},{timeout:4000});
  function enter(input) { nodes.entry.value=input; nodes.entry.oninput(); nodes.run.click(); }
  return {nodes,enter,files};
}

test('a correction retires stale failures and incomplete coverage stays visible', () => {
  const {nodes,enter} = page();
  const cards = () => nodes.rows.children.filter(x=>x.className==='failure');
  assert.deepEqual(cards().map(x=>x.children[0].children[0].textContent),['WS04','NEG02','VER02']);
  enter(packet(all));
  assert.equal(cards().length,0);
  assert.match(nodes.status.textContent,/32 checked.*0 unchecked/);
  enter(packet(all.slice(0,1)));
  assert.match(nodes.status.textContent,/31 unchecked/);
  enter('[]');
  assert.match(nodes.status.textContent,/debrel-results-v1/);
  assert.equal(nodes.rows.children.length,0);
  nodes.loadDemo.click();
  nodes.clear.click();
  assert.equal(nodes.entry.value,'');
  assert.equal(nodes.rows.children.length,0);
});

test('fixture export withholds answers, and every available download matches its named bytes', async () => {
  const {nodes,files,enter} = page();
  nodes.download.click();
  const inputs = JSON.parse(await files.get('debrel-inputs.json').text());
  assert.equal(inputs.cases.length,32);
  assert.ok(inputs.cases.every(r=>!('match' in r || 'decision' in r || 'expectedFieldDecision' in r)));
  assert.equal(inputs.cases.find(r=>r.id==='WS05').expression,'libdemo (\t=\t1.0\t)');
  const byPrefix = {WS:'padding',NEG:'conflicts',ALT:'alternatives',VER:'versionorder',VIR:'provides'};
  for (const row of all) {
    files.clear();
    enter(packet([{...row,match:'unknown'}]));
    const card = nodes.rows.children[0];
    assert.equal(card.className,'failure');
    for (const item of card.children.flatMap(child=>child.children)) if (item.tag==='button') item.click();
    const topic = byPrefix[row.id.replace(/\d+$/,'')];
    if (!topic) { assert.equal(files.size,0); continue; }
    assert.equal(files.size,2);
    for (const name of ['skills.v5',topic+'.receipt.json']) {
      assert.deepEqual(Buffer.from(await files.get(name).arrayBuffer()),readFileSync(src('proof/'+name)));
    }
  }
});

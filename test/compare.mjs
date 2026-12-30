import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compare, readOracle } from '../report/compare.mjs';

const load = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const fixtures = JSON.parse(load('cases.json'));
const oracle = load('../proof/oracle.txt');
const reference = readOracle(fixtures, oracle);
const entry = (...results) => ({ format: 'debrel-results-v1', results });
const row = (id, match, decision) => ({ id, match, decision });

test('all 32 decisions match by ID in reverse order', () => {
  const results = fixtures.cases.map(([id, , , , decision]) =>
    row(id, ['met', 'triggered'].includes(decision) ? 'yes' : 'no', decision));
  assert.equal(results.length, 32);
  const report = compare(reference, entry(...results.reverse()));
  assert.equal(report.checked, 32);
  assert.equal(report.missing, 0);
  assert.deepEqual(report.failures, []);
});

test('tabs, alternative separators and architecture qualifiers survive the oracle', () => {
  const report = compare(reference, entry(
    row('MA02', 'no', 'unmet'), row('ALT02', 'no', 'unmet'),
    row('WS05', 'yes', 'met'), row('MA01', 'yes', 'met'), row('ALT01', 'yes', 'met')
  ));
  assert.equal(report.checked, 5);
  assert.equal(report.missing, 27);
  assert.deepEqual(report.failures, []);
});

test('omissions, match errors and inverted field decisions stay separate', () => {
  const report = compare(reference, entry(
    row('VIR06', 'no', 'clear'),
    row('NEG04', 'yes', 'met'),
    row('WS04', 'no', 'unmet'),
    row('NEG02', 'yes', 'clear'),
    row('VER02', 'unknown', 'unmet')
  ));
  assert.equal(report.checked, 5);
  assert.equal(report.missing, 27);
  const flags = report.failures.map(({ id, matchDiff, decisionDiff }) =>
    [id, matchDiff, decisionDiff]);
  assert.deepEqual(flags.sort(), [
    ['NEG02', false, true],
    ['NEG04', false, true],
    ['VER02', true, false],
    ['WS04', true, true]
  ]);
});

test('reject malformed submissions instead of scoring them as omissions', () => {
  const ok = row('WS04', 'yes', 'met');
  const valid = entry(ok);
  for (const invalid of [
    null, {}, entry(), entry(null), { results: [ok] }, { ...valid, results: ok },
    { ...valid, format: 'debrel-results-v2' }, { ...valid, note: '' },
    entry(ok, { ...ok, match: 'no' }), entry(ok, { ...ok, id: 'WSO4' }),
    entry({ ...ok, notes: '' }), entry({ id: ok.id, match: ok.match }),
    entry({ ...ok, match: true }), entry({ ...ok, match: 'YES' }),
    entry({ ...ok, decision: 'trigger' }), entry({ ...ok, decision: null })
  ]) {
    assert.throws(() => compare(reference, invalid), JSON.stringify(invalid));
  }
});

test('a downstream mismatch can follow a wrong match without a second bug', () => {
  const {failures} = compare(reference,entry(
    row('WS04','no','unmet'),row('NEG02','yes','clear'),row('VER02','yes','unmet'),
    row('MA02','yes','met'),row('VIR06','yes','triggered')));
  const byId = Object.fromEntries(failures.map(f => [f.id,f]));
  assert.equal(byId.WS04.decisionDiff,true);
  assert.equal(byId.WS04.policyDiff,false);
  assert.equal(byId.NEG02.policyDiff,true);
  assert.equal(byId.VER02.decisionDiff,false);
  assert.equal(byId.VER02.policyDiff,true);
  assert.equal(byId.MA02.topic,null);
  assert.equal(byId.VIR06.controls[0].input.packages[0].provides,'mail-transport-agent ( = 2 )');
  const flip = byId.WS04.controls.find(c => c.input.id === 'NEG02');
  assert.equal(flip.observed.decision,'clear');
  assert.equal(flip.input.expression,byId.WS04.input.expression);
});

test('the native log must describe the same fixture', () => {
  assert.throws(() => readOracle(fixtures,oracle.replace('libother','libunrelated')));
  assert.throws(() => readOracle(fixtures,oracle.replace('yes | met','no | met')));
  assert.throws(() => readOracle(fixtures,oracle.replace('PASS 32','PASS 31')));
});

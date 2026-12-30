// SPDX-License-Identifier: Apache-2.0
// Shared by the command line and the offline view. No filesystem or network access.
const note = {WS:'padding', NEG:'conflicts', ALT:'alternatives', VER:'versionorder', VIR:'provides'};
const pairs = [
  ['WS01','WS04','spacing'], ['WS02','WS03','padding placement'],
  ['WS04','WS05','spaces versus tabs'], ['WS04','WS06','required version'],
  ['WS04','WS07','dependency field'], ['WS07','WS08','version operator'],
  ['NEG01','NEG02','spacing'], ['NEG02','NEG03','excluded version'],
  ['WS04','NEG02','field direction'], ['WS06','NEG03','field direction'],
  ['NEG04','NEG05','strictness'], ['ALT01','ALT02','final group'],
  ['ALT03','ALT04','second alternative'], ['VER01','VER02','release boundary'],
  ['VER03','VER04','epoch comparison'], ['VER05','VER06','revision comparison'],
  ['VIR01','VIR02','minimum offered version'], ['VIR01','VIR04','provider declaration'],
  ['VIR03','VIR04','version requirement'], ['VIR05','VIR06','provider declaration'],
  ['MA01','MA02','Multi-Arch flag'], ['MA02','MA03','architecture qualifier']
];
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function fields(x, keys) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
    && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));
}
function decide(field, match) {
  const negative = field === 'Conflicts' || field === 'Breaks';
  if (negative) return match === 'yes' ? 'triggered' : 'clear';
  return match === 'yes' ? 'met' : 'unmet';
}

export function readOracle(fixtures, oracleText) {
  const lines = oracleText.trimEnd().split(/\r?\n/);
  const n = fixtures.cases.length;
  requireValue(lines.length === n+3 && lines[0].endsWith('host/build '+fixtures.architecture)
    && lines[1] === 'id | fixture | field | expression | match | field decision'
    && lines.at(-1) === 'PASS '+n+' field decisions', 'Incomplete reference table');
  const byId = new Map();
  for (const [i,[id,fixture,field,expr,decision]] of fixtures.cases.entries()) {
    // Match the JSON-encoded expression exactly. Its alternatives can contain " | ".
    const prefix = [id, fixture, field, JSON.stringify(expr), ''].join(' | ');
    const line = lines[i+2];
    requireValue(!byId.has(id) && line.startsWith(prefix) && Object.hasOwn(fixtures.fixtures,fixture),
      'Fixture and reference disagree at '+id);
    const [match,verdict,...extra] = line.slice(prefix.length).split(' | ');
    requireValue(!extra.length && ['yes','no','unknown'].includes(match)
      && verdict === decision && decision === decide(field,match), 'Invalid reference at '+id);
    const topic = note[id.replace(/[0-9]+$/, '')] ?? null;
    byId.set(id, {id,fixture,field,expr,match,decision,topic});
  }
  return {byId,fixtures};
}

export function compare(reference, entry) {
  const {byId,fixtures} = reference;
  requireValue(fields(entry,['format','results']) && entry.format === 'debrel-results-v1'
    && Array.isArray(entry.results) && entry.results.length > 0,
    'Expected debrel-results-v1 with a nonempty results array.');
  const rows = new Map();
  for (const [i,row] of entry.results.entries()) {
    const label = 'Row '+(i+1);
    requireValue(fields(row,['id','match','decision']),label+' needs only id, match and decision.');
    requireValue(byId.has(row.id),label+' has an unknown case ID.');
    requireValue(!rows.has(row.id),label+' repeats a case ID.');
    requireValue(['yes','no','unknown'].includes(row.match),label+' has an invalid match.');
    requireValue(['met','unmet','triggered','clear'].includes(row.decision),label+' has an invalid decision.');
    rows.set(row.id,row);
  }
  const failures = [];
  const omitted = [];
  const input = r => ({id:r.id,field:r.field,expression:r.expr,packages:fixtures.fixtures[r.fixture]});
  for (const [id,expected] of byId) {
    if (!rows.has(id)) { omitted.push(id); continue; }
    const observed = rows.get(id);
    const matchDiff = observed.match !== expected.match;
    const decisionDiff = observed.decision !== expected.decision;
    if (!(matchDiff || decisionDiff)) continue;
    const givenMatch = decide(expected.field,observed.match);
    const policyDiff = givenMatch !== observed.decision;
    const controls = pairs.filter(([a,b]) => id === a || id === b).map(([a,b,change]) => {
      const other = byId.get(a === id ? b : a);
      return {change, input:input(other), expected:{match:other.match,decision:other.decision},
        observed:rows.get(other.id) ?? null};
    });
    failures.push({id,matchDiff,decisionDiff,policyDiff,givenMatch,topic:expected.topic,
      input:input(expected),expected:{match:expected.match,decision:expected.decision},observed,controls});
  }
  return {checked:rows.size,missing:omitted.length,omitted,failures};
}

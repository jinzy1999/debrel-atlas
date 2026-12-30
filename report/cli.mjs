// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { compare, readOracle } from './compare.mjs';
import { loadData } from './data.mjs';

try {
  const data = loadData();
  const input = process.argv[2];
  if (!input || process.argv.length !== 3) throw new Error('Usage: node report/cli.mjs FILE.json | -');
  const text = readFileSync(input === '-' ? 0 : input,'utf8');
  let submission;
  try { submission = JSON.parse(text); } catch { throw new Error('Expected JSON.'); }
  const result = compare(readOracle(data.fixtures,data.oracle),submission);
  for (const failure of result.failures) {
    const note = data.notes[failure.topic];
    failure.reading = note ? {path:'skills/'+failure.topic+'/SKILL.md',
      receipt:'proof/'+failure.topic+'.receipt.json',id:note.id,bundleSha256:note.digest} : null;
  }
  console.log(JSON.stringify(result,null,2));
  process.exitCode = result.failures.length ? 1 : result.missing ? 2 : 0;
} catch (e) {
  console.error(e.message);
  process.exitCode = 3;
}

// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadData } from './data.mjs';
import assert from 'node:assert/strict';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const parts = read('template.html').split('<!--APP-->');
assert.equal(parts.length,2);
const data = JSON.stringify(loadData()).replaceAll('<','\\u003c');
const module = read('compare.mjs').replace(/^export function /gm,'function ');
const code = '"use strict";\nconst data = '+data+';\n'+module+'\n'+read('browser.js');
assert.doesNotMatch(code,/<\/script/i);
const integrity = createHash('sha256').update('\n'+code+'\n').digest('base64');
const html = parts[0].replace('APP_HASH',integrity)+'<script>\n'+code+'\n</script>'+parts[1];
if (process.argv.includes('--check')) {
  assert.equal(read('../docs/index.html'),html,'Regenerate docs/index.html with node report/build.mjs');
} else process.stdout.write(html);

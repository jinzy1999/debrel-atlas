// SPDX-License-Identifier: Apache-2.0
const ref = readOracle(data.fixtures,data.oracle);
const el = id => document.getElementById(id);
function node(tag, text) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
}
function save(filename, bytes, type) {
  const a = node('a');
  a.download = filename;
  a.href = URL.createObjectURL(new Blob([bytes],{type}));
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
function download(label,filename,encoded) {
  const button = node('button',label);
  button.onclick = () => save(filename,Uint8Array.from(atob(encoded), c => c.charCodeAt(0)),
    filename.endsWith('.json') ? 'application/json' : 'application/octet-stream');
  return button;
}
const pretty = x => JSON.stringify(x,null,2);
const pair = value => value.match+' / '+value.decision;
function caseCard(f) {
  const item = node('article');
  item.className = 'failure';
  const header = node('header');
  const reason = f.matchDiff ? (f.policyDiff ? 'Match and field rule' : 'Match') : 'Field rule';
  header.append(node('code',f.id),node('strong',reason));
  item.append(header,node('pre',f.input.field+': '+f.input.expression+
    '\nReference   '+pair(f.expected)+'\nSubmitted   '+pair(f.observed)));
  if (f.matchDiff) item.append(node('p','The raw match differs. Check the relation and available packages.'));
  item.append(node('p',f.policyDiff
    ? 'For your match of “'+f.observed.match+'”, the field rule would give “'+f.givenMatch+'”.'
    : 'Your field decision follows from your match. Check matching first.'));
  const how = node('details');
  how.append(node('summary','Reproduce and compare nearby cases'),node('pre',pretty(f.input)));
  for (const c of f.controls) {
    how.append(node('p',c.input.id+' · Compare '+c.change+'.'),
      node('pre',c.input.field+': '+c.input.expression+'\nReference   '+pair(c.expected)+
      '\nSubmitted   '+(c.observed ? pair(c.observed) : 'unchecked')+
      (JSON.stringify(c.input.packages) === JSON.stringify(f.input.packages)
        ? '\nSame package records' : '\n'+pretty(c.input.packages))));
  }
  item.append(how);
  const note = data.notes[f.topic];
  if (!note) {
    item.append(node('p','Supplemental architecture case. No Knolo receipt is attached.'));
    return item;
  }
  const trace = node('details');
  trace.append(node('summary','Inspect the related Knolo note and receipt'),
    node('p','The receipt records retrieval of the note. The field verdict comes from the separate Debian reference.'),
    node('pre',note.excerpt),
    node('pre','Receipt  '+note.id+'\nBundle   '+note.digest+'\nImage    '+data.pin.sha256+
      '\nState    '+data.pin.stateRoot),
    download('Receipt JSON',f.topic+'.receipt.json',note.receipt),
    download('Knowledge image','skills.v5',data.image),
    node('pre','knolo receipt verify '+f.topic+'.receipt.json --pack skills.v5\n'+
      'knolo receipt cite '+f.topic+'.receipt.json --pack skills.v5'));
  item.append(trace);
  return item;
}
function resetView(message) {
  el('status').textContent = message;
  el('summary').textContent = '';
  el('rows').replaceChildren();
}
function run(example) {
  resetView('');
  const input = el('entry').value;
  if (input.length > 65536) return resetView('Keep the input below 65,536 characters.');
  let entry;
  try { entry = JSON.parse(input); } catch { return resetView('Paste valid JSON, or load the example.'); }
  try {
    const {checked,missing,failures,omitted} = compare(ref,entry);
    const lead = example ? 'Example · ' : '';
    el('status').textContent = lead + checked+' checked · '+failures.length+' different · '+missing+' unchecked';
    el('summary').textContent = 'The match is the raw answer. The field rule translates that answer into a decision. Only “yes” counts as a match in these cases.';
    for (const f of failures) el('rows').append(caseCard(f));
    if (!failures.length) {
      const msg = node('p',missing ? 'All submitted rows agree. Coverage is partial.' : 'All 32 cases agree.');
      msg.className = 'pass';
      el('rows').append(msg);
    }
    if (missing) {
      const other = node('details');
      other.append(node('summary','Unchecked cases ('+missing+')'),node('p',omitted.join(', ')));
      el('rows').append(other);
    }
  } catch (error) { resetView(error.message); }
}
el('entry').oninput = () => resetView('Input changed. Compare again to refresh the results.');
el('clear').onclick = () => {el('entry').value = ''; resetView(''); el('entry').focus();};
el('run').onclick = () => run(false);
el('loadDemo').onclick = () => {
  const rows = data.sample.results.map(row => '    '+JSON.stringify(row)).join(',\n');
  el('entry').value = '{\n  "format": "debrel-results-v1",\n  "results": [\n'+rows+'\n  ]\n}';
  run(true);
};
el('download').onclick = () => {
  const cases = [...ref.byId.values()].map(({id,fixture,field,expr}) => ({id,fixture,field,expression:expr}));
  save('debrel-inputs.json',pretty({architecture:data.fixtures.architecture,fixtures:data.fixtures.fixtures,cases})+'\n','application/json');
};
el('loadDemo').onclick();

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Todos los IDs referenciados en js/app.js existen en index.html', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');

  const ids = [...js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  const uniqueIds = [...new Set(ids)];
  assert.ok(uniqueIds.length > 20, 'Se esperaban al menos 20 enlaces DOM');

  const missing = uniqueIds.filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, [], `Faltan IDs en index.html: ${missing.join(', ')}`);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../js/store.js');
const pdf = require('../js/pdf.js');

test('generateLuggagePdfBytes genera un archivo PDF 1.4 válido con los datos de la maleta', () => {
  const st = store.createDefaultState();
  const ticket = store.findTicketByCode(st, 'AP-7730'); // Ya trae equipaje calculado
  const ac = store.getAircraftForTicket(st, ticket);

  const bytes = pdf.generateLuggagePdfBytes({ ticket, aircraft: ac });
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.length > 1000);

  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'), 'Debe comenzar con cabecera %PDF-1.4');
  assert.ok(text.endsWith('%%EOF'), 'Debe terminar con marcador %%EOF');
  assert.ok(text.includes('AP-7730'), 'Debe incluir el código del ticket');
  assert.ok(text.includes('ATR 72-600'), 'Debe incluir el modelo del avión');
  assert.ok(text.includes('14:30'), 'Debe incluir la hora del vuelo');
});

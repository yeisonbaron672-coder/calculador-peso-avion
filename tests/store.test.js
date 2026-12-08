const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../js/store.js');

test('createDefaultState inicializa vuelos y tickets coherentes', () => {
  const st = store.createDefaultState();
  assert.ok(st.flights.length >= 3);
  assert.ok(st.tickets.length >= 2);
  assert.ok(st.selectedFlightId);
});

test('getFlightStats calcula asientos y carga comprometida correctamente', () => {
  const st = store.createDefaultState();
  const flt = st.flights[1]; // LA-412: 18,000 kg / 180 pax = 100 kg/pax
  const stats = store.getFlightStats(flt, st.tickets);

  assert.equal(stats.quota.perPassengerQuotaKg, 100);
  assert.equal(stats.bookedSeats, 2);
  assert.equal(stats.remainingSeats, 178);
  assert.equal(stats.totalCommittedKg, 200); // 2 pasajeros * 100 kg (cuerpo + maleta)
  assert.equal(stats.remainingPayloadKg, 17800);
});

test('buildTicketRecord genera ticket con cálculo de maleta completo', () => {
  const st = store.createDefaultState();
  const flt = st.flights[0]; // AV-204: 32,480 / 290 = 112 kg/pax
  const ticket = store.buildTicketRecord(flt, {
    passengerName: 'Laura Gómez',
    documentId: 'PA 998877',
    passengerWeightKg: 70,
    passengerHeightCm: 168,
    seat: '1A',
  });

  assert.equal(ticket.flightCode, 'AV-204');
  assert.equal(ticket.calculation.luggage.allowedTotalKg, 42);
  assert.equal(ticket.calculation.luggage.splitIntoTwoPieces, true);
  assert.equal(ticket.calculation.luggage.mainBagMaxKg, 32);
  assert.equal(ticket.calculation.luggage.secondaryBagMaxKg, 10);
});

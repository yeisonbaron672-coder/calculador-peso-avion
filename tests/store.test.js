const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../js/store.js');

test('createDefaultState inicializa flota de aviones y tickets coherentes', () => {
  const st = store.createDefaultState();
  assert.ok(st.aircrafts.length >= 3);
  assert.ok(st.tickets.length >= 2);
  assert.ok(st.selectedAircraftId);
});

test('getAircraftStats calcula cupo por pasajero, asientos y carga comprometida', () => {
  const st = store.createDefaultState();
  const ac = st.aircrafts[0]; // Airbus A320neo: 18,000 kg / 180 pax = 100 kg/pax
  const stats = store.getAircraftStats(ac, st.tickets);

  assert.equal(stats.quota.perPassengerQuotaKg, 100);
  assert.equal(stats.bookedSeats, 1);
  assert.equal(stats.remainingSeats, 179);
  assert.equal(stats.totalCommittedKg, 100);
});

test('Flujo post-compra: createPendingTicket seguido de attachLuggageCalculation', () => {
  const st = store.createDefaultState();
  const ac = st.aircrafts[1]; // Boeing 787-9: 32,480 / 290 = 112 kg/pax

  const pending = store.createPendingTicket(ac, {
    passengerName: 'Laura Gómez',
    route: 'Bogotá → Madrid',
    seat: '05B',
  });
  assert.equal(pending.calculation, null);
  assert.equal(pending.quota.perPassengerQuotaKg, 112);

  const completed = store.attachLuggageCalculation(pending, ac, {
    passengerWeightKg: 70,
    passengerHeightCm: 168,
  });

  assert.equal(completed.calculation.luggage.allowedTotalKg, 42);
  assert.equal(completed.calculation.luggage.splitIntoTwoPieces, true);
  assert.equal(completed.calculation.luggage.mainBagMaxKg, 32);
  assert.equal(completed.calculation.luggage.secondaryBagMaxKg, 10);
});

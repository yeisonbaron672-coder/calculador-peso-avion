const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../js/store.js');

test('createDefaultState inicializa aviones y códigos de ticket', () => {
  const st = store.createDefaultState();
  assert.ok(st.aircrafts.length >= 3);
  assert.ok(st.tickets.length >= 3);
});

test('findTicketByCode encuentra tickets sin importar mayúsculas o espacios', () => {
  const st = store.createDefaultState();
  const ticket = store.findTicketByCode(st, ' ap-2041 ');
  assert.ok(ticket);
  assert.equal(ticket.ticketCode, 'AP-2041');
  assert.equal(ticket.flightTime, '08:15');
  assert.ok(ticket.route.includes('Miami'));

  const ac = store.getAircraftForTicket(st, ticket);
  assert.ok(ac);
  assert.equal(ac.model, 'Airbus A320neo');
});

test('saveTicketLuggage calcula y guarda el equipaje del pasajero en el ticket', () => {
  const st = store.createDefaultState();
  const ticket = store.findTicketByCode(st, 'AP-5189');
  const ac = store.getAircraftForTicket(st, ticket);

  const saved = store.saveTicketLuggage(ticket, ac, {
    passengerWeightKg: 70,
    passengerHeightCm: 175,
  });

  assert.ok(saved.savedAt);
  assert.equal(saved.calculation.quota.perPassengerQuotaKg, 112);
  assert.equal(saved.calculation.luggage.allowedTotalKg, 42);
  assert.equal(saved.calculation.luggage.mainBagMaxKg, 32);
  assert.equal(saved.calculation.luggage.secondaryBagMaxKg, 10);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../js/calculator.js');

test('calculateFlightQuota divide correctamente peso máximo entre pasajeros', () => {
  const q = calc.calculateFlightQuota({
    maxPayloadKg: 18000,
    passengerCapacity: 180,
    safetyReservePercent: 0,
  });
  assert.equal(q.perPassengerQuotaKg, 100);
  assert.equal(q.effectivePayloadKg, 18000);
  assert.equal(q.reservedKg, 0);
});

test('calculateFlightQuota aplica reserva de seguridad correctamente', () => {
  const q = calc.calculateFlightQuota({
    maxPayloadKg: 20000,
    passengerCapacity: 180,
    safetyReservePercent: 10,
  });
  assert.equal(q.reservedKg, 2000);
  assert.equal(q.effectivePayloadKg, 18000);
  assert.equal(q.perPassengerQuotaKg, 100);
});

test('calculatePassengerLuggage calcula maleta mediana estándar para pasajero promedio', () => {
  const res = calc.calculatePassengerLuggage({
    maxPayloadKg: 18000,
    passengerCapacity: 180,
    passengerWeightKg: 78,
    passengerHeightCm: 175,
  });
  assert.equal(res.quota.perPassengerQuotaKg, 100);
  assert.equal(res.luggage.allowedTotalKg, 22);
  assert.equal(res.luggage.mainBagMaxKg, 22);
  assert.equal(res.luggage.tier.id, 'medium');
  assert.equal(res.status, 'ok');
  assert.ok(res.luggage.dimensions.linearCm <= 142);
  assert.ok(res.luggage.dimensions.volumeLiters > 40);
});

test('La estatura ajusta la geometría de la maleta respetando límites IATA', () => {
  const shortPax = calc.calculatePassengerLuggage({
    maxPayloadKg: 18000,
    passengerCapacity: 180,
    passengerWeightKg: 80,
    passengerHeightCm: 148,
  });
  const tallPax = calc.calculatePassengerLuggage({
    maxPayloadKg: 18000,
    passengerCapacity: 180,
    passengerWeightKg: 80,
    passengerHeightCm: 196,
  });

  // Mismo peso disponible (20 kg) -> misma categoría, pero distinta altura ergonómica
  assert.equal(shortPax.luggage.allowedTotalKg, 20);
  assert.equal(tallPax.luggage.allowedTotalKg, 20);
  assert.ok(
    tallPax.luggage.dimensions.heightCm > shortPax.luggage.dimensions.heightCm,
    'Un pasajero más alto debe recibir una maleta más alta que un pasajero de menor estatura'
  );
  assert.ok(
    tallPax.luggage.dimensions.handleHeightCm > shortPax.luggage.dimensions.handleHeightCm
  );
  assert.ok(shortPax.luggage.dimensions.linearCm <= 142);
  assert.ok(tallPax.luggage.dimensions.linearCm <= 142);
});

test('Divide automáticamente en dos piezas si el cupo supera 32 kg (límite IATA)', () => {
  const res = calc.calculatePassengerLuggage({
    maxPayloadKg: 19800,
    passengerCapacity: 180, // 110 kg por pasajero
    passengerWeightKg: 65,  // 45 kg disponibles
    passengerHeightCm: 170,
  });

  assert.equal(res.luggage.allowedTotalKg, 45);
  assert.equal(res.luggage.splitIntoTwoPieces, true);
  assert.equal(res.luggage.mainBagMaxKg, 32);
  assert.equal(res.luggage.secondaryBagMaxKg, 13);
  assert.equal(res.luggage.tier.id, 'large');
  assert.ok(res.luggage.secondaryBag);
  assert.equal(res.luggage.secondaryBag.tier.id, 'cabin');
  assert.ok(res.luggage.dimensions.linearCm <= 158);
});

test('Maneja correctamente excedente cuando el peso corporal supera el cupo por pasajero', () => {
  const res = calc.calculatePassengerLuggage({
    maxPayloadKg: 15000,
    passengerCapacity: 180, // 83.3 kg por pasajero
    passengerWeightKg: 95,
    passengerHeightCm: 182,
  });

  assert.equal(res.status, 'exceeded');
  assert.equal(res.luggage.allowedTotalKg, 0);
  assert.ok(res.luggage.excessWeightKg > 11);
  assert.equal(res.luggage.tier.id, 'none');
  assert.equal(res.luggage.dimensions.linearCm, 0);
});

test('Asigna Artículo Personal cuando el peso disponible es reducido (< 7 kg)', () => {
  const res = calc.calculatePassengerLuggage({
    maxPayloadKg: 18000,
    passengerCapacity: 180, // 100 kg
    passengerWeightKg: 95.5, // 4.5 kg disponibles
    passengerHeightCm: 176,
  });

  assert.equal(res.status, 'warning');
  assert.equal(res.luggage.tier.id, 'personal');
  assert.equal(res.luggage.allowedTotalKg, 4.5);
  assert.ok(res.luggage.dimensions.linearCm <= 92);
});

test('Valida entradas inválidas lanzando errores claros', () => {
  assert.throws(() =>
    calc.calculateFlightQuota({ maxPayloadKg: 0, passengerCapacity: 100 })
  );
  assert.throws(() =>
    calc.calculateFlightQuota({ maxPayloadKg: 10000, passengerCapacity: 12.5 })
  );
  assert.throws(() =>
    calc.calculatePassengerLuggage({
      maxPayloadKg: 18000,
      passengerCapacity: 180,
      passengerWeightKg: 5,
      passengerHeightCm: 170,
    })
  );
});

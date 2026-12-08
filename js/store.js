/**
 * AeroPeso — Almacén de estado para vuelos (Aerolínea) y tickets emitidos (Pasajeros).
 * Persistencia local mediante localStorage con datos iniciales realistas.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calculator.js'));
  } else {
    root.AeroStore = factory(root.AeroCalculator);
  }
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';

  const STORAGE_KEY = 'aeropeso_state_v1';

  const AIRCRAFT_PRESETS = [
    {
      id: 'a320',
      model: 'Airbus A320neo',
      defaultCapacity: 180,
      defaultMaxPayloadKg: 18900, // 105 kg / pasajero
      description: 'Corto y medio alcance · 180 asientos',
    },
    {
      id: 'b737',
      model: 'Boeing 737-800',
      defaultCapacity: 162,
      defaultMaxPayloadKg: 16200, // 100 kg / pasajero
      description: 'Medio alcance · 162 asientos',
    },
    {
      id: 'atr72',
      model: 'ATR 72-600',
      defaultCapacity: 70,
      defaultMaxPayloadKg: 6650, // 95 kg / pasajero
      description: 'Regional turbohélice · 70 asientos',
    },
    {
      id: 'b787',
      model: 'Boeing 787-9 Dreamliner',
      defaultCapacity: 290,
      defaultMaxPayloadKg: 33350, // 115 kg / pasajero
      description: 'Largo alcance · 290 asientos',
    },
    {
      id: 'e190',
      model: 'Embraer E190',
      defaultCapacity: 100,
      defaultMaxPayloadKg: 9800, // 98 kg / pasajero
      description: 'Regional jet · 100 asientos',
    },
  ];

  function createDefaultState() {
    const sampleFlights = [
      {
        id: 'flt-av204',
        code: 'AV-204',
        airline: 'AeroAndes',
        origin: 'BOG',
        originCity: 'Bogotá',
        destination: 'MAD',
        destinationCity: 'Madrid',
        departureTime: '21:40',
        aircraftModel: 'Boeing 787-9 Dreamliner',
        maxPayloadKg: 32480, // 112 kg / pasajero
        passengerCapacity: 290,
        safetyReservePercent: 0,
      },
      {
        id: 'flt-la412',
        code: 'LA-412',
        airline: 'AeroAndes',
        origin: 'MDE',
        originCity: 'Medellín',
        destination: 'MIA',
        destinationCity: 'Miami',
        departureTime: '08:15',
        aircraftModel: 'Airbus A320neo',
        maxPayloadKg: 18000, // 100 kg / pasajero
        passengerCapacity: 180,
        safetyReservePercent: 0,
      },
      {
        id: 'flt-rg108',
        code: 'RG-108',
        airline: 'AeroAndes Regional',
        origin: 'BOG',
        originCity: 'Bogotá',
        destination: 'CTG',
        destinationCity: 'Cartagena',
        departureTime: '14:30',
        aircraftModel: 'ATR 72-600',
        maxPayloadKg: 6510, // 93 kg / pasajero
        passengerCapacity: 70,
        safetyReservePercent: 0,
      },
    ];

    const sampleTickets = [
      buildTicketRecord(sampleFlights[1], {
        passengerName: 'Camila Rodríguez',
        documentId: 'CC 1020458912',
        passengerWeightKg: 64,
        passengerHeightCm: 165,
        seat: '12A',
      }),
      buildTicketRecord(sampleFlights[1], {
        passengerName: 'Mateo Vargas',
        documentId: 'CC 80194211',
        passengerWeightKg: 84,
        passengerHeightCm: 183,
        seat: '14C',
      }),
    ];

    return {
      flights: sampleFlights,
      tickets: sampleTickets,
      selectedFlightId: sampleFlights[1].id,
    };
  }

  function generateSeat(existingCount) {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const row = Math.floor(existingCount / 6) + 1;
    const col = letters[existingCount % 6];
    return `${row}${col}`;
  }

  function generateTicketCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'TK-';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function buildTicketRecord(flight, { passengerName, documentId, passengerWeightKg, passengerHeightCm, seat }) {
    const calculation = Calc.calculatePassengerLuggage({
      maxPayloadKg: flight.maxPayloadKg,
      passengerCapacity: flight.passengerCapacity,
      safetyReservePercent: flight.safetyReservePercent || 0,
      passengerWeightKg,
      passengerHeightCm,
    });

    return {
      id: 'tkt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      ticketCode: generateTicketCode(),
      flightId: flight.id,
      flightCode: flight.code,
      route: `${flight.origin} → ${flight.destination}`,
      passengerName: String(passengerName || 'Pasajero').trim(),
      documentId: String(documentId || '').trim(),
      seat: seat || '01A',
      createdAt: new Date().toISOString(),
      calculation,
    };
  }

  function loadState() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.flights) && parsed.flights.length > 0) {
            return parsed;
          }
        }
      }
    } catch (_e) {
      // Ignorar si localStorage no está disponible o corrupto
    }
    return createDefaultState();
  }

  function saveState(state) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_e) {
      // Ignorar errores de cuota
    }
  }

  function getFlightStats(flight, tickets) {
    const quota = Calc.calculateFlightQuota({
      maxPayloadKg: flight.maxPayloadKg,
      passengerCapacity: flight.passengerCapacity,
      safetyReservePercent: flight.safetyReservePercent || 0,
    });

    const flightTickets = tickets.filter((t) => t.flightId === flight.id);
    const bookedSeats = flightTickets.length;
    const remainingSeats = Math.max(0, flight.passengerCapacity - bookedSeats);

    const committedPassengerKg = flightTickets.reduce(
      (sum, t) => sum + t.calculation.passenger.weightKg,
      0
    );
    const committedLuggageKg = flightTickets.reduce(
      (sum, t) => sum + t.calculation.luggage.allowedTotalKg,
      0
    );
    const totalCommittedKg = Math.round((committedPassengerKg + committedLuggageKg) * 10) / 10;
    const remainingPayloadKg = Math.max(
      0,
      Math.round((quota.effectivePayloadKg - totalCommittedKg) * 10) / 10
    );
    const loadPercent = Math.min(
      100,
      Math.round((totalCommittedKg / Math.max(1, quota.effectivePayloadKg)) * 1000) / 10
    );

    return {
      quota,
      flightTickets,
      bookedSeats,
      remainingSeats,
      committedPassengerKg: Math.round(committedPassengerKg * 10) / 10,
      committedLuggageKg: Math.round(committedLuggageKg * 10) / 10,
      totalCommittedKg,
      remainingPayloadKg,
      loadPercent,
    };
  }

  return {
    AIRCRAFT_PRESETS,
    createDefaultState,
    loadState,
    saveState,
    buildTicketRecord,
    generateSeat,
    getFlightStats,
  };
});

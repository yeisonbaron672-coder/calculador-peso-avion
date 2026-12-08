/**
 * AeroPeso — Gestión de flota de aviones (Aerolínea) y tickets emitidos (Pasajeros).
 * Cada avión define su peso máximo permitido y su cantidad de pasajeros.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calculator.js'));
  } else {
    root.AeroStore = factory(root.AeroCalculator);
  }
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';

  const STORAGE_KEY = 'aeropeso_fleet_v2';

  const AIRCRAFT_PRESETS = [
    {
      id: 'a320',
      model: 'Airbus A320neo',
      category: 'Medio alcance',
      defaultCapacity: 180,
      defaultMaxPayloadKg: 18000, // 100 kg / pasajero
    },
    {
      id: 'b737',
      model: 'Boeing 737-800',
      category: 'Medio alcance',
      defaultCapacity: 162,
      defaultMaxPayloadKg: 16848, // 104 kg / pasajero
    },
    {
      id: 'b787',
      model: 'Boeing 787-9 Dreamliner',
      category: 'Largo alcance',
      defaultCapacity: 290,
      defaultMaxPayloadKg: 32480, // 112 kg / pasajero
    },
    {
      id: 'atr72',
      model: 'ATR 72-600',
      category: 'Regional',
      defaultCapacity: 70,
      defaultMaxPayloadKg: 6510, // 93 kg / pasajero
    },
    {
      id: 'e190',
      model: 'Embraer E190',
      category: 'Regional Jet',
      defaultCapacity: 100,
      defaultMaxPayloadKg: 9800, // 98 kg / pasajero
    },
  ];

  const DESTINATIONS = [
    'Bogotá → Madrid',
    'Medellín → Miami',
    'Bogotá → Ciudad de México',
    'Bogotá → Cartagena',
    'Lima → Santiago',
    'Cali → Panamá',
  ];

  function createDefaultState() {
    const aircrafts = [
      {
        id: 'ac-a320-1',
        registration: 'HK-5312',
        model: 'Airbus A320neo',
        category: 'Medio alcance',
        maxPayloadKg: 18000, // 100 kg por pasajero
        passengerCapacity: 180,
      },
      {
        id: 'ac-b787-1',
        registration: 'HK-5408',
        model: 'Boeing 787-9 Dreamliner',
        category: 'Largo alcance',
        maxPayloadKg: 32480, // 112 kg por pasajero
        passengerCapacity: 290,
      },
      {
        id: 'ac-atr72-1',
        registration: 'HK-4981',
        model: 'ATR 72-600',
        category: 'Regional',
        maxPayloadKg: 6510, // 93 kg por pasajero
        passengerCapacity: 70,
      },
    ];

    const sampleTickets = [
      buildTicketRecord(aircrafts[0], {
        passengerName: 'Camila Rodríguez',
        route: 'Medellín → Miami',
        passengerWeightKg: 64,
        passengerHeightCm: 165,
        seat: '12A',
      }),
      buildTicketRecord(aircrafts[1], {
        passengerName: 'Mateo Vargas',
        route: 'Bogotá → Madrid',
        passengerWeightKg: 82,
        passengerHeightCm: 184,
        seat: '18C',
      }),
    ];

    return {
      aircrafts,
      tickets: sampleTickets,
      selectedAircraftId: aircrafts[0].id,
    };
  }

  function generateSeat(existingCount) {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const row = Math.floor(existingCount / 6) + 1;
    const col = letters[existingCount % 6];
    return `${String(row).padStart(2, '0')}${col}`;
  }

  function generateTicketCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'AP-';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  /**
   * Crea un ticket inicial (antes de calcular la maleta) o completo (con cálculo).
   */
  function createPendingTicket(aircraft, { passengerName, route, seat }) {
    const quota = Calc.calculateFlightQuota({
      maxPayloadKg: aircraft.maxPayloadKg,
      passengerCapacity: aircraft.passengerCapacity,
      safetyReservePercent: 0,
    });

    return {
      id: 'tkt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      ticketCode: generateTicketCode(),
      aircraftId: aircraft.id,
      aircraftModel: aircraft.model,
      aircraftRegistration: aircraft.registration,
      route: String(route || 'Ruta estándar').trim(),
      passengerName: String(passengerName || 'Pasajero').trim(),
      seat: seat || '01A',
      purchasedAt: new Date().toISOString(),
      quota,
      calculation: null,
    };
  }

  function attachLuggageCalculation(ticket, aircraft, { passengerWeightKg, passengerHeightCm }) {
    const calculation = Calc.calculatePassengerLuggage({
      maxPayloadKg: aircraft.maxPayloadKg,
      passengerCapacity: aircraft.passengerCapacity,
      safetyReservePercent: 0,
      passengerWeightKg,
      passengerHeightCm,
    });

    return {
      ...ticket,
      quota: calculation.quota,
      calculation,
      calculatedAt: new Date().toISOString(),
    };
  }

  function buildTicketRecord(aircraft, { passengerName, route, passengerWeightKg, passengerHeightCm, seat }) {
    const pending = createPendingTicket(aircraft, { passengerName, route, seat });
    return attachLuggageCalculation(pending, aircraft, { passengerWeightKg, passengerHeightCm });
  }

  function loadState() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.aircrafts) && parsed.aircrafts.length > 0) {
            return parsed;
          }
        }
      }
    } catch (_e) {
      // Ignorar si localStorage no está disponible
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

  function getAircraftStats(aircraft, tickets) {
    const quota = Calc.calculateFlightQuota({
      maxPayloadKg: aircraft.maxPayloadKg,
      passengerCapacity: aircraft.passengerCapacity,
      safetyReservePercent: 0,
    });

    const aircraftTickets = tickets.filter((t) => t.aircraftId === aircraft.id);
    const bookedSeats = aircraftTickets.length;
    const remainingSeats = Math.max(0, aircraft.passengerCapacity - bookedSeats);

    const totalCommittedKg = Math.round(
      aircraftTickets.reduce((sum, t) => {
        if (!t.calculation) return sum;
        return sum + t.calculation.passenger.weightKg + t.calculation.luggage.allowedTotalKg;
      }, 0) * 10
    ) / 10;

    const loadPercent = Math.min(
      100,
      Math.round((totalCommittedKg / Math.max(1, quota.effectivePayloadKg)) * 1000) / 10
    );

    return {
      quota,
      aircraftTickets,
      bookedSeats,
      remainingSeats,
      totalCommittedKg,
      loadPercent,
    };
  }

  return {
    AIRCRAFT_PRESETS,
    DESTINATIONS,
    createDefaultState,
    loadState,
    saveState,
    createPendingTicket,
    attachLuggageCalculation,
    buildTicketRecord,
    generateSeat,
    getAircraftStats,
  };
});

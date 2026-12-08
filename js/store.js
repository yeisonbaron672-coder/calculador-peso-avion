/**
 * AeroPeso — Almacén de flota de aviones (Aerolínea) y códigos de ticket.
 * La aerolínea configura el peso máximo y capacidad por avión, y registra/consulta
 * los datos de equipaje guardados por cada pasajero mediante su código de ticket.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calculator.js'));
  } else {
    root.AeroStore = factory(root.AeroCalculator);
  }
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';

  const STORAGE_KEY = 'aeropeso_tickets_v3';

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

  function normalizeCode(code) {
    return String(code || '').trim().toUpperCase();
  }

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

    const tickets = [
      {
        id: 'tkt-ap2041',
        ticketCode: 'AP-2041',
        passengerName: 'Sofía Martínez',
        aircraftId: 'ac-a320-1',
        route: 'Medellín (MDE) → Miami (MIA)',
        flightTime: '08:15',
        flightDate: '15 Dic 2026',
        seat: '12A',
        calculation: null,
        savedAt: null,
      },
      {
        id: 'tkt-ap5189',
        ticketCode: 'AP-5189',
        passengerName: 'Mateo Vargas',
        aircraftId: 'ac-b787-1',
        route: 'Bogotá (BOG) → Madrid (MAD)',
        flightTime: '21:40',
        flightDate: '16 Dic 2026',
        seat: '18C',
        calculation: null,
        savedAt: null,
      },
      {
        id: 'tkt-ap7730',
        ticketCode: 'AP-7730',
        passengerName: 'Camila Rodríguez',
        aircraftId: 'ac-atr72-1',
        route: 'Bogotá (BOG) → Cartagena (CTG)',
        flightTime: '14:30',
        flightDate: '15 Dic 2026',
        seat: '06B',
        calculation: null,
        savedAt: null,
      },
    ];

    // Pre-registrar uno como ejemplo para la aerolínea
    tickets[2] = saveTicketLuggage(tickets[2], aircrafts[2], {
      passengerWeightKg: 64,
      passengerHeightCm: 165,
    });

    return {
      aircrafts,
      tickets,
    };
  }

  function findTicketByCode(state, code) {
    const clean = normalizeCode(code);
    if (!clean) return null;
    return state.tickets.find((t) => normalizeCode(t.ticketCode) === clean) || null;
  }

  function getAircraftForTicket(state, ticket) {
    if (!ticket) return null;
    return state.aircrafts.find((a) => a.id === ticket.aircraftId) || null;
  }

  /**
   * Calcula y guarda los datos de equipaje del pasajero en su ticket (visible para la aerolínea).
   */
  function saveTicketLuggage(ticket, aircraft, { passengerWeightKg, passengerHeightCm }) {
    if (!aircraft) {
      throw new Error('El avión asignado a este ticket no se encuentra disponible.');
    }

    const calculation = Calc.calculatePassengerLuggage({
      maxPayloadKg: aircraft.maxPayloadKg,
      passengerCapacity: aircraft.passengerCapacity,
      safetyReservePercent: 0,
      passengerWeightKg,
      passengerHeightCm,
    });

    return {
      ...ticket,
      calculation,
      savedAt: new Date().toISOString(),
    };
  }

  function createTicketCodeRecord({
    ticketCode,
    passengerName,
    aircraftId,
    route,
    flightTime,
    flightDate,
    seat,
  }) {
    const cleanCode = normalizeCode(ticketCode);
    if (!cleanCode) {
      throw new Error('Debes indicar un código de ticket válido.');
    }
    return {
      id: 'tkt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      ticketCode: cleanCode,
      passengerName: String(passengerName || 'Pasajero').trim(),
      aircraftId,
      route: String(route || 'Ruta por definir').trim(),
      flightTime: String(flightTime || '08:00').trim(),
      flightDate: String(flightDate || 'Próximo vuelo').trim(),
      seat: String(seat || '01A').trim().toUpperCase(),
      calculation: null,
      savedAt: null,
    };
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
      // Ignorar errores de almacenamiento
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
    const calculatedTickets = aircraftTickets.filter((t) => Boolean(t.calculation));

    const totalCommittedKg = Math.round(
      calculatedTickets.reduce(
        (sum, t) => sum + t.calculation.passenger.weightKg + t.calculation.luggage.allowedTotalKg,
        0
      ) * 10
    ) / 10;

    return {
      quota,
      totalTickets: aircraftTickets.length,
      calculatedCount: calculatedTickets.length,
      totalCommittedKg,
    };
  }

  return {
    AIRCRAFT_PRESETS,
    normalizeCode,
    createDefaultState,
    findTicketByCode,
    getAircraftForTicket,
    saveTicketLuggage,
    createTicketCodeRecord,
    loadState,
    saveState,
    getAircraftStats,
  };
});

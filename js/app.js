/**
 * AeroPeso — Interfaz simplificada orientada a la claridad del pasajero y la aerolínea.
 */
(function () {
  'use strict';

  const Calc = window.AeroCalculator;
  const Store = window.AeroStore;

  let state = Store.loadState();
  let toastTimer = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
  }

  function formatWeight(kg) {
    const rounded = Math.round(kg * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded} kg` : `${rounded.toFixed(1)} kg`;
  }

  function cityToCode(city) {
    const clean = String(city || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z]/g, '')
      .toUpperCase();
    return (clean.slice(0, 3) || 'VUE').padEnd(3, 'X');
  }

  function getSelectedFlight() {
    let flt = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!flt && state.flights.length > 0) {
      flt = state.flights[0];
      state.selectedFlightId = flt.id;
    }
    return flt || null;
  }

  // ===== Cambiar entre Pasajero y Aerolínea =====
  function switchView(viewName) {
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.getElementById('view-passenger').classList.toggle('active', viewName === 'passenger');
    document.getElementById('view-airline').classList.toggle('active', viewName === 'airline');

    if (viewName === 'airline') {
      renderAirlineView();
    } else {
      renderFlightDropdown();
      updateLiveCalculation();
    }
  }

  // ===== Ilustración limpia de la maleta con sus 3 medidas =====
  function renderSimpleBagSvg(result) {
    const container = document.getElementById('suitcase-svg-container');
    const { luggage } = result;
    const dims = luggage.dimensions;

    if (luggage.allowedTotalKg <= 0 || dims.heightCm <= 0) {
      container.innerHTML = `
        <svg viewBox="0 0 340 160" role="img" aria-label="Sin cupo de maleta incluida">
          <rect x="40" y="30" width="260" height="100" rx="14" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="6,4"/>
          <text x="170" y="75" text-anchor="middle" fill="#991b1b" font-size="14" font-weight="700" font-family="Segoe UI, sans-serif">Sin espacio libre para maleta</text>
          <text x="170" y="98" text-anchor="middle" fill="#b91c1c" font-size="12" font-family="Segoe UI, sans-serif">Superas el límite en ${formatWeight(luggage.excessWeightKg)}</text>
        </svg>
      `;
      return;
    }

    // Escala visual amigable basada en el tamaño real
    const scale = 1.45;
    const bagH = Math.round(Math.min(118, Math.max(54, dims.heightCm * scale)));
    const bagW = Math.round(Math.min(86, Math.max(46, dims.widthCm * scale)));
    const depthPx = Math.round(Math.min(28, Math.max(14, dims.depthCm * 0.72)));

    const baseY = 152;
    const bagX = Math.round(160 - (bagW + depthPx) / 2);
    const bagY = baseY - bagH;
    const color = luggage.tier.color || '#0284c7';

    container.innerHTML = `
      <svg viewBox="0 0 340 192" role="img" aria-label="Maleta de ${dims.heightCm} cm de alto, ${dims.widthCm} cm de ancho y ${dims.depthCm} cm de fondo">
        <!-- Sombra suave -->
        <ellipse cx="${bagX + (bagW + depthPx) / 2}" cy="${baseY + 5}" rx="${bagW * 0.65}" ry="6" fill="#cbd5e1" opacity="0.65"/>

        <!-- Manija -->
        <path d="M ${bagX + bagW * 0.34} ${bagY} L ${bagX + bagW * 0.34} ${bagY - 18} L ${bagX + bagW * 0.66} ${bagY - 18} L ${bagX + bagW * 0.66} ${bagY}"
              fill="none" stroke="#334155" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="${bagX + bagW * 0.30}" y1="${bagY - 18}" x2="${bagX + bagW * 0.70}" y2="${bagY - 18}" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>

        <!-- Lado 3D (Fondo) -->
        <polygon points="${bagX + bagW},${bagY} ${bagX + bagW + depthPx},${bagY - 9} ${bagX + bagW + depthPx},${baseY - 11} ${bagX + bagW},${baseY - 2}"
                 fill="${color}" fill-opacity="0.72" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
        <!-- Tapa 3D -->
        <polygon points="${bagX},${bagY} ${bagX + depthPx},${bagY - 9} ${bagX + bagW + depthPx},${bagY - 9} ${bagX + bagW},${bagY}"
                 fill="${color}" fill-opacity="0.48" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
        <!-- Frente de la maleta -->
        <rect x="${bagX}" y="${bagY}" width="${bagW}" height="${bagH - 2}" rx="8" fill="${color}" stroke="#0f172a" stroke-width="1.5"/>

        <!-- Detalle frontal limpio -->
        <line x1="${bagX + 10}" y1="${bagY + 14}" x2="${bagX + 10}" y2="${baseY - 14}" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="${bagX + bagW - 10}" y1="${bagY + 14}" x2="${bagX + bagW - 10}" y2="${baseY - 14}" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2.5" stroke-linecap="round"/>

        <!-- Etiqueta de peso en el centro -->
        <rect x="${bagX + bagW / 2 - 26}" y="${bagY + bagH / 2 - 12}" width="52" height="24" rx="6" fill="#0f172a" fill-opacity="0.85"/>
        <text x="${bagX + bagW / 2}" y="${bagY + bagH / 2 + 4}" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="700" font-family="Segoe UI, sans-serif">${formatWeight(luggage.mainBagMaxKg)}</text>

        <!-- Rueditas -->
        <circle cx="${bagX + 10}" cy="${baseY}" r="4" fill="#0f172a"/>
        <circle cx="${bagX + bagW - 10}" cy="${baseY}" r="4" fill="#0f172a"/>

        <!-- Medida: ALTO (derecha) -->
        <g stroke="#475569" stroke-width="1.2">
          <line x1="${bagX + bagW + depthPx + 14}" y1="${bagY}" x2="${bagX + bagW + depthPx + 14}" y2="${baseY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${bagY}" x2="${bagX + bagW + depthPx + 18}" y2="${bagY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${baseY}" x2="${bagX + bagW + depthPx + 18}" y2="${baseY}"/>
        </g>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 - 2}" fill="#0f172a" font-size="12" font-weight="700" font-family="Segoe UI, sans-serif">${dims.heightCm} cm</text>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 + 13}" fill="#64748b" font-size="10.5" font-family="Segoe UI, sans-serif">Alto</text>

        <!-- Medida: ANCHO (abajo) -->
        <g stroke="#475569" stroke-width="1.2">
          <line x1="${bagX}" y1="${baseY + 16}" x2="${bagX + bagW}" y2="${baseY + 16}"/>
          <line x1="${bagX}" y1="${baseY + 12}" x2="${bagX}" y2="${baseY + 20}"/>
          <line x1="${bagX + bagW}" y1="${baseY + 12}" x2="${bagX + bagW}" y2="${baseY + 20}"/>
        </g>
        <text x="${bagX + bagW / 2}" y="${baseY + 32}" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="700" font-family="Segoe UI, sans-serif">Ancho: ${dims.widthCm} cm</text>

        <!-- Medida: FONDO (arriba derecha) -->
        <text x="${bagX + bagW + depthPx + 8}" y="${bagY - 12}" fill="#0f172a" font-size="11.5" font-weight="700" font-family="Segoe UI, sans-serif">Fondo: ${dims.depthCm} cm</text>
      </svg>
    `;
  }

  // ===== Vista Pasajero =====
  function renderFlightDropdown() {
    const select = document.getElementById('pax-flight-select');
    const summaryEl = document.getElementById('selected-flight-summary');
    const active = getSelectedFlight();

    if (state.flights.length === 0) {
      select.innerHTML = '<option value="">No hay vuelos configurados</option>';
      summaryEl.textContent = 'Pide a la aerolínea que registre un vuelo en "Soy Aerolínea".';
      return;
    }

    select.innerHTML = state.flights
      .map((f) => {
        const stats = Store.getFlightStats(f, state.tickets);
        return `<option value="${escapeHtml(f.id)}" ${active && active.id === f.id ? 'selected' : ''}>
          ${escapeHtml(f.originCity)} → ${escapeHtml(f.destinationCity)} · ${escapeHtml(f.code)} (${escapeHtml(f.departureTime)}) — Cupo: ${formatWeight(stats.quota.perPassengerQuotaKg)}
        </option>`;
      })
      .join('');

    if (active) {
      const stats = Store.getFlightStats(active, state.tickets);
      summaryEl.textContent = `Este vuelo asigna ${formatWeight(stats.quota.perPassengerQuotaKg)} en total para ti y tu maleta (${stats.remainingSeats} asientos disponibles).`;
    }
  }

  function updateHeightMetersLabel() {
    const cm = Number(document.getElementById('pax-height').value);
    const label = document.getElementById('pax-height-meters');
    if (Number.isFinite(cm) && cm > 0) {
      label.textContent = `(${(cm / 100).toFixed(2)} m)`;
    } else {
      label.textContent = '';
    }
  }

  function updateLiveCalculation() {
    const flight = getSelectedFlight();
    const errorEl = document.getElementById('pax-error');
    updateHeightMetersLabel();

    if (!flight) return;

    const weight = Number(document.getElementById('pax-weight').value);
    const height = Number(document.getElementById('pax-height').value);

    try {
      const result = Calc.calculatePassengerLuggage({
        maxPayloadKg: flight.maxPayloadKg,
        passengerCapacity: flight.passengerCapacity,
        safetyReservePercent: flight.safetyReservePercent || 0,
        passengerWeightKg: weight,
        passengerHeightCm: height,
      });

      errorEl.classList.add('hidden');
      renderSimpleResult(result);
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  }

  function renderSimpleResult(res) {
    const { quota, passenger, luggage, status } = res;
    const dims = luggage.dimensions;

    const badge = document.getElementById('res-status-badge');
    const placement = document.getElementById('res-placement');
    const headline = document.getElementById('res-headline');
    const subline = document.getElementById('res-subline');
    const weightMain = document.getElementById('res-weight-main');
    const weightTip = document.getElementById('res-weight-tip');
    const dimsMain = document.getElementById('res-dims');
    const dimsTip = document.getElementById('res-dims-tip');
    const secondEl = document.getElementById('res-second-piece');

    if (status === 'exceeded') {
      badge.textContent = 'Peso excedido';
      badge.className = 'pill-badge exceeded';
      placement.textContent = 'Consultar en mostrador';
      headline.textContent = `Tu peso supera el límite de este vuelo por ${formatWeight(luggage.excessWeightKg)}`;
      subline.textContent = `Este vuelo asigna ${formatWeight(quota.perPassengerQuotaKg)} por pasajero. Puedes elegir otro vuelo con mayor cupo o consultar por equipaje adicional.`;
      weightMain.textContent = '0 kg';
      weightTip.textContent = 'Sin equipaje incluido';
      dimsMain.textContent = 'No aplica';
      dimsTip.textContent = 'Solo artículos de bolsillo';
      secondEl.classList.add('hidden');
    } else if (status === 'warning') {
      badge.textContent = 'Equipaje pequeño';
      badge.className = 'pill-badge warning';
      placement.textContent = 'Va contigo en cabina';
      headline.textContent = `Puedes llevar un bolso o mochila de hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      subline.textContent = 'Te recomendamos usar una mochila ligera que quepa debajo del asiento.';
      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightTip.textContent = `Aprox. ${formatWeight(luggage.netContentsKg)} libres para tus cosas`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsTip.textContent = `Alto × Ancho × Fondo · ${dims.volumeLiters} litros`;
      secondEl.classList.add('hidden');
    } else {
      badge.textContent = 'Equipaje incluido';
      badge.className = 'pill-badge ok';
      placement.textContent = luggage.tier.id === 'cabin' ? 'Va contigo en cabina' : 'Va en bodega';

      const friendlySize =
        luggage.tier.id === 'cabin'
          ? 'maleta de cabina'
          : luggage.tier.id === 'medium'
          ? 'maleta mediana'
          : 'maleta grande';

      headline.textContent = `Puedes llevar una ${friendlySize} de hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      subline.textContent = `Calculada según el cupo del vuelo y tu estatura de ${(passenger.heightCm / 100).toFixed(2)} m.`;

      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightTip.textContent = `Aprox. ${formatWeight(luggage.netContentsKg)} libres para tu ropa`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsTip.textContent = `Alto × Ancho × Fondo · ${dims.volumeLiters} litros`;

      if (luggage.splitIntoTwoPieces && luggage.secondaryBag) {
        const s = luggage.secondaryBag;
        secondEl.innerHTML = `
          <strong>¡Tienes peso extra disponible!</strong> Como tu cupo total es de <strong>${formatWeight(luggage.allowedTotalKg)}</strong> y una sola maleta no puede pasar de 32 kg por seguridad, también puedes llevar una <strong>segunda pieza de hasta ${formatWeight(s.maxWeightKg)}</strong> (${s.dimensions.heightCm} × ${s.dimensions.widthCm} × ${s.dimensions.depthCm} cm).
        `;
        secondEl.classList.remove('hidden');
      } else {
        secondEl.classList.add('hidden');
      }
    }

    // Explicación sencilla (plegada por defecto)
    document.getElementById('formula-step-1').textContent =
      `1. Peso del avión dividido entre pasajeros: ${quota.effectivePayloadKg.toLocaleString('es-ES')} kg ÷ ${quota.passengerCapacity} pasajeros = ${formatWeight(quota.perPassengerQuotaKg)} por persona.`;
    document.getElementById('formula-step-2').textContent =
      `2. Restamos tu peso corporal: ${formatWeight(quota.perPassengerQuotaKg)} − ${formatWeight(passenger.weightKg)} = ${luggage.allowedTotalKg > 0 ? formatWeight(luggage.allowedTotalKg) + ' libres para tu maleta.' : '0 kg disponibles.'}`;
    document.getElementById('formula-step-3').textContent =
      luggage.allowedTotalKg > 0
        ? `3. Ajustamos las medidas a ese peso y a tu estatura (${(passenger.heightCm / 100).toFixed(2)} m): ${dims.heightCm} cm alto × ${dims.widthCm} cm ancho × ${dims.depthCm} cm fondo.`
        : '3. Al superar el cupo por persona, no queda espacio libre para maleta incluida.';

    renderSimpleBagSvg(res);
  }

  function handleTicketPurchase(e) {
    e.preventDefault();
    const flight = getSelectedFlight();
    if (!flight) {
      showToast('Primero elige un vuelo.');
      return;
    }

    const stats = Store.getFlightStats(flight, state.tickets);
    if (stats.remainingSeats <= 0) {
      showToast('Este vuelo ya no tiene asientos disponibles.');
      return;
    }

    const passengerName = document.getElementById('pax-name').value.trim();
    const passengerWeightKg = Number(document.getElementById('pax-weight').value);
    const passengerHeightCm = Number(document.getElementById('pax-height').value);
    const errEl = document.getElementById('pax-error');

    if (!passengerName) {
      errEl.textContent = 'Escribe tu nombre para generar el ticket.';
      errEl.classList.remove('hidden');
      document.getElementById('pax-name').focus();
      return;
    }

    try {
      const seat = Store.generateSeat(stats.bookedSeats);
      const ticket = Store.buildTicketRecord(flight, {
        passengerName,
        documentId: '',
        passengerWeightKg,
        passengerHeightCm,
        seat,
      });

      state.tickets.unshift(ticket);
      Store.saveState(state);

      renderFlightDropdown();
      openTicketModal(ticket, flight);
      showToast(`Ticket ${ticket.ticketCode} generado.`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  }

  // ===== Modal de Ticket =====
  function openTicketModal(ticket, flightObj) {
    const flight = flightObj || state.flights.find((f) => f.id === ticket.flightId);
    const { passenger, luggage } = ticket.calculation;
    const dims = luggage.dimensions;

    const routeLabel = flight
      ? `${flight.originCity} → ${flight.destinationCity}`
      : ticket.route;

    const bagWeightText =
      luggage.splitIntoTwoPieces && luggage.secondaryBag
        ? `${formatWeight(luggage.allowedTotalKg)} (32 kg + ${formatWeight(luggage.secondaryBagMaxKg)})`
        : formatWeight(luggage.allowedTotalKg);

    const bagDimsText =
      luggage.allowedTotalKg > 0
        ? `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`
        : 'Sin maleta incluida';

    document.getElementById('boarding-pass-content').innerHTML = `
      <div class="pass-box">
        <div class="pass-top">
          <div>
            <div style="font-size:0.78rem; opacity:0.85;">Vuelo ${escapeHtml(ticket.flightCode)} · Asiento ${escapeHtml(ticket.seat)}</div>
            <div class="pass-route">${escapeHtml(routeLabel)}</div>
          </div>
          <div style="font-weight:800; font-size:0.95rem;">${escapeHtml(ticket.ticketCode)}</div>
        </div>

        <div class="pass-grid">
          <div class="pass-cell">
            <span>Pasajero</span>
            <strong>${escapeHtml(ticket.passengerName)}</strong>
          </div>
          <div class="pass-cell">
            <span>Tus datos</span>
            <strong>${formatWeight(passenger.weightKg)} · ${(passenger.heightCm / 100).toFixed(2)} m</strong>
          </div>
        </div>

        <div class="pass-bag">
          <div class="pass-bag-title">Tu maleta autorizada</div>
          <div class="pass-grid" style="padding:0;">
            <div class="pass-cell">
              <span>Peso máximo</span>
              <strong>${escapeHtml(bagWeightText)}</strong>
            </div>
            <div class="pass-cell">
              <span>Medidas máximas (Al × An × Fo)</span>
              <strong>${escapeHtml(bagDimsText)}</strong>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('ticket-modal').classList.remove('hidden');
  }

  function closeTicketModal() {
    document.getElementById('ticket-modal').classList.add('hidden');
  }

  // ===== Vista Aerolínea =====
  function populateAircraftPresets() {
    const select = document.getElementById('flt-preset');
    Store.AIRCRAFT_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.model} (${p.defaultCapacity} pasajeros · ${p.defaultMaxPayloadKg.toLocaleString('es-ES')} kg)`;
      select.appendChild(opt);
    });
  }

  function updateFlightQuotaPreview() {
    const maxWeight = Number(document.getElementById('flt-max-weight').value);
    const capacity = Number(document.getElementById('flt-capacity').value);
    const out = document.getElementById('flt-quota-preview');

    try {
      const q = Calc.calculateFlightQuota({ maxPayloadKg: maxWeight, passengerCapacity: capacity });
      out.textContent = formatWeight(q.perPassengerQuotaKg);
    } catch (_e) {
      out.textContent = 'Revisar datos';
    }
  }

  function resetFlightForm() {
    document.getElementById('flight-form').reset();
    document.getElementById('flt-edit-id').value = '';
    document.getElementById('flt-max-weight').value = '18000';
    document.getElementById('flt-capacity').value = '180';
    document.getElementById('flt-time').value = '10:30';
    document.getElementById('flight-form-title').textContent = 'Agregar un vuelo';
    document.getElementById('btn-save-flight').textContent = 'Guardar vuelo';
    document.getElementById('btn-cancel-edit').classList.add('hidden');
    document.getElementById('flt-error').classList.add('hidden');
    updateFlightQuotaPreview();
  }

  function handleSaveFlight(e) {
    e.preventDefault();
    const errEl = document.getElementById('flt-error');
    const editId = document.getElementById('flt-edit-id').value;

    const code = document.getElementById('flt-code').value.trim().toUpperCase();
    const departureTime = document.getElementById('flt-time').value || '10:00';
    const originCity = document.getElementById('flt-origin-city').value.trim();
    const destinationCity = document.getElementById('flt-dest-city').value.trim();
    const aircraftModel = document.getElementById('flt-model').value.trim();
    const maxPayloadKg = Number(document.getElementById('flt-max-weight').value);
    const passengerCapacity = Number(document.getElementById('flt-capacity').value);

    if (!code || !originCity || !destinationCity || !aircraftModel) {
      errEl.textContent = 'Completa el código, origen, destino y modelo del avión.';
      errEl.classList.remove('hidden');
      return;
    }

    try {
      Calc.calculateFlightQuota({ maxPayloadKg, passengerCapacity });
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    const origin = cityToCode(originCity);
    const destination = cityToCode(destinationCity);

    if (editId) {
      const idx = state.flights.findIndex((f) => f.id === editId);
      if (idx !== -1) {
        state.flights[idx] = {
          ...state.flights[idx],
          code,
          departureTime,
          origin,
          originCity,
          destination,
          destinationCity,
          aircraftModel,
          maxPayloadKg,
          passengerCapacity,
          safetyReservePercent: 0,
        };
        showToast(`Vuelo ${code} actualizado.`);
      }
    } else {
      const newFlight = {
        id: 'flt-' + Date.now().toString(36),
        code,
        airline: 'AeroPeso',
        origin,
        originCity,
        destination,
        destinationCity,
        departureTime,
        aircraftModel,
        maxPayloadKg,
        passengerCapacity,
        safetyReservePercent: 0,
      };
      state.flights.unshift(newFlight);
      state.selectedFlightId = newFlight.id;
      showToast(`Vuelo ${code} agregado.`);
    }

    Store.saveState(state);
    resetFlightForm();
    renderAirlineView();
  }

  function startEditFlight(flightId) {
    const f = state.flights.find((item) => item.id === flightId);
    if (!f) return;

    document.getElementById('flt-edit-id').value = f.id;
    document.getElementById('flt-preset').value = '';
    document.getElementById('flt-code').value = f.code;
    document.getElementById('flt-time').value = f.departureTime;
    document.getElementById('flt-origin-city').value = f.originCity;
    document.getElementById('flt-dest-city').value = f.destinationCity;
    document.getElementById('flt-model').value = f.aircraftModel;
    document.getElementById('flt-max-weight').value = f.maxPayloadKg;
    document.getElementById('flt-capacity').value = f.passengerCapacity;

    document.getElementById('flight-form-title').textContent = `Editando vuelo ${f.code}`;
    document.getElementById('btn-save-flight').textContent = 'Actualizar vuelo';
    document.getElementById('btn-cancel-edit').classList.remove('hidden');
    updateFlightQuotaPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function deleteFlight(flightId) {
    if (state.flights.length <= 1) {
      showToast('Debe quedar al menos un vuelo activo.');
      return;
    }
    const target = state.flights.find((f) => f.id === flightId);
    state.flights = state.flights.filter((f) => f.id !== flightId);
    state.tickets = state.tickets.filter((t) => t.flightId !== flightId);
    if (state.selectedFlightId === flightId) {
      state.selectedFlightId = state.flights[0].id;
    }
    Store.saveState(state);
    renderAirlineView();
    if (target) showToast(`Vuelo ${target.code} eliminado.`);
  }

  function renderAirlineView() {
    const listEl = document.getElementById('airline-flights-list');
    document.getElementById('flights-count-badge').textContent =
      `${state.flights.length} ${state.flights.length === 1 ? 'vuelo' : 'vuelos'}`;

    listEl.innerHTML = state.flights
      .map((f) => {
        const stats = Store.getFlightStats(f, state.tickets);
        return `
          <div class="flight-row-card">
            <div class="flight-row-head">
              <div class="flight-row-route">
                <span class="code-chip">${escapeHtml(f.code)}</span>
                ${escapeHtml(f.originCity)} → ${escapeHtml(f.destinationCity)}
              </div>
              <span class="quota-tag">${formatWeight(stats.quota.perPassengerQuotaKg)} / pasajero</span>
            </div>
            <div class="flight-row-meta">
              ${escapeHtml(f.aircraftModel)} · Salida ${escapeHtml(f.departureTime)} ·
              Peso máx: <strong>${f.maxPayloadKg.toLocaleString('es-ES')} kg</strong> ·
              ${stats.bookedSeats} de ${f.passengerCapacity} pasajeros
            </div>
            <div class="flight-row-actions">
              <button class="btn btn-ghost btn-sm" data-action="use-flight" data-id="${escapeHtml(f.id)}">Probar como pasajero</button>
              <button class="btn btn-ghost btn-sm" data-action="edit-flight" data-id="${escapeHtml(f.id)}">Editar</button>
              <button class="btn btn-danger-link" data-action="delete-flight" data-id="${escapeHtml(f.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.action === 'use-flight') {
          state.selectedFlightId = id;
          Store.saveState(state);
          switchView('passenger');
        } else if (btn.dataset.action === 'edit-flight') {
          startEditFlight(id);
        } else if (btn.dataset.action === 'delete-flight') {
          deleteFlight(id);
        }
      });
    });

    const filterEl = document.getElementById('manifest-filter');
    const prevVal = filterEl.value;
    filterEl.innerHTML =
      '<option value="all">Todos los vuelos</option>' +
      state.flights
        .map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.code)} · ${escapeHtml(f.originCity)} → ${escapeHtml(f.destinationCity)}</option>`)
        .join('');
    if ([...filterEl.options].some((o) => o.value === prevVal)) {
      filterEl.value = prevVal;
    }

    renderManifestList();
  }

  function renderManifestList() {
    const listEl = document.getElementById('manifest-list');
    const filterId = document.getElementById('manifest-filter').value;
    const rows =
      filterId === 'all'
        ? state.tickets
        : state.tickets.filter((t) => t.flightId === filterId);

    if (rows.length === 0) {
      listEl.innerHTML = '<div class="empty-msg">Aún no hay tickets comprados en este vuelo.</div>';
      return;
    }

    listEl.innerHTML = rows
      .map((t) => {
        const { passenger, luggage } = t.calculation;
        const dims = luggage.dimensions;
        const bagText =
          luggage.allowedTotalKg > 0
            ? `Maleta: ${formatWeight(luggage.allowedTotalKg)} (${dims.heightCm}×${dims.widthCm}×${dims.depthCm} cm)`
            : 'Sin maleta incluida';

        return `
          <div class="ticket-item">
            <div class="ticket-item-info">
              <strong>${escapeHtml(t.passengerName)} · ${escapeHtml(t.flightCode)} (Asiento ${escapeHtml(t.seat)})</strong>
              <span>Pasajero: ${formatWeight(passenger.weightKg)}, ${(passenger.heightCm / 100).toFixed(2)} m · ${escapeHtml(bagText)}</span>
            </div>
            <div class="flight-row-actions">
              <button class="btn btn-ghost btn-sm" data-ticket-view="${escapeHtml(t.id)}">Ver ticket</button>
              <button class="btn btn-danger-link" data-ticket-del="${escapeHtml(t.id)}">Anular</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-ticket-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tickets.find((x) => x.id === btn.dataset.ticketView);
        if (t) openTicketModal(t);
      });
    });

    listEl.querySelectorAll('[data-ticket-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ticketDel;
        state.tickets = state.tickets.filter((x) => x.id !== id);
        Store.saveState(state);
        renderAirlineView();
        showToast('Ticket anulado.');
      });
    });
  }

  // ===== Eventos =====
  function bindEvents() {
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('pax-flight-select').addEventListener('change', (e) => {
      state.selectedFlightId = e.target.value;
      Store.saveState(state);
      renderFlightDropdown();
      updateLiveCalculation();
    });

    const weightInput = document.getElementById('pax-weight');
    const weightRange = document.getElementById('pax-weight-range');
    const heightInput = document.getElementById('pax-height');
    const heightRange = document.getElementById('pax-height-range');

    weightRange.addEventListener('input', () => {
      weightInput.value = weightRange.value;
      updateLiveCalculation();
    });
    weightInput.addEventListener('input', () => {
      const val = Number(weightInput.value);
      if (Number.isFinite(val)) weightRange.value = Math.min(150, Math.max(25, val));
      updateLiveCalculation();
    });

    heightRange.addEventListener('input', () => {
      heightInput.value = heightRange.value;
      updateLiveCalculation();
    });
    heightInput.addEventListener('input', () => {
      const val = Number(heightInput.value);
      if (Number.isFinite(val)) heightRange.value = Math.min(210, Math.max(110, val));
      updateLiveCalculation();
    });

    document.getElementById('passenger-form').addEventListener('submit', handleTicketPurchase);

    document.getElementById('flt-preset').addEventListener('change', (e) => {
      const preset = Store.AIRCRAFT_PRESETS.find((p) => p.id === e.target.value);
      if (preset) {
        document.getElementById('flt-model').value = preset.model;
        document.getElementById('flt-max-weight').value = preset.defaultMaxPayloadKg;
        document.getElementById('flt-capacity').value = preset.defaultCapacity;
        updateFlightQuotaPreview();
      }
    });

    ['flt-max-weight', 'flt-capacity'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateFlightQuotaPreview);
    });

    document.getElementById('flight-form').addEventListener('submit', handleSaveFlight);
    document.getElementById('btn-cancel-edit').addEventListener('click', resetFlightForm);
    document.getElementById('manifest-filter').addEventListener('change', renderManifestList);

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state = Store.createDefaultState();
      Store.saveState(state);
      resetFlightForm();
      renderAirlineView();
      renderFlightDropdown();
      updateLiveCalculation();
      showToast('Ejemplos restaurados.');
    });

    document.getElementById('btn-close-modal').addEventListener('click', closeTicketModal);
    document.getElementById('btn-close-modal-2').addEventListener('click', closeTicketModal);
    document.getElementById('btn-print-ticket').addEventListener('click', () => window.print());
    document.getElementById('ticket-modal').addEventListener('click', (e) => {
      if (e.target.id === 'ticket-modal') closeTicketModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeTicketModal();
    });
  }

  function init() {
    populateAircraftPresets();
    bindEvents();
    updateFlightQuotaPreview();
    renderFlightDropdown();
    updateLiveCalculation();
  }

  document.addEventListener('DOMContentLoaded', init);
})();

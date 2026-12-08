/**
 * AeroPeso — Controlador principal de la interfaz web (Vista Pasajero y Panel Aerolínea).
 */
(function () {
  'use strict';

  const Calc = window.AeroCalculator;
  const Store = window.AeroStore;

  let state = Store.loadState();
  let toastTimer = null;

  // ===== Utilidades =====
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
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function getSelectedFlight() {
    let flt = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!flt && state.flights.length > 0) {
      flt = state.flights[0];
      state.selectedFlightId = flt.id;
    }
    return flt || null;
  }

  // ===== Navegación entre vistas =====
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
      renderPassengerFlightList();
      updateLiveCalculation();
    }
  }

  // ===== Visualización SVG a escala (Estatura del pasajero vs Maleta) =====
  function renderSuitcaseSvg(result) {
    const container = document.getElementById('suitcase-svg-container');
    const paxHeightCm = result.passenger.heightCm;
    const dims = result.luggage.dimensions;
    const tier = result.luggage.tier;

    // Escala: 1 cm = 0.85 px (base en y=195)
    const floorY = 195;
    const pxPerCm = 0.78;
    const paxH = Math.round(paxHeightCm * pxPerCm);
    const paxTopY = floorY - paxH;

    // Silueta simplificada proporcional del pasajero
    const headR = Math.max(7, Math.round(paxH * 0.068));
    const headCy = paxTopY + headR;
    const shoulderY = headCy + headR + 4;
    const hipY = floorY - Math.round(paxH * 0.48);

    // Maleta (si tiene cupo)
    let bagMarkup = '';
    if (result.luggage.allowedTotalKg > 0 && dims.heightCm > 0) {
      const bagH = Math.max(24, Math.round(dims.heightCm * pxPerCm));
      const bagW = Math.max(22, Math.round(dims.widthCm * pxPerCm));
      const bagDepthPx = Math.max(10, Math.round(dims.depthCm * pxPerCm * 0.55));
      const bagX = 225;
      const bagTopY = floorY - bagH;
      const handleTopY = Math.min(bagTopY - 10, floorY - Math.round(dims.handleHeightCm * pxPerCm));
      const accent = tier.color || '#0284c7';

      bagMarkup = `
        <!-- Asa telescópica ergonómica -->
        <g stroke="#475569" stroke-width="2.2" fill="none">
          <line x1="${bagX + bagW * 0.34}" y1="${bagTopY}" x2="${bagX + bagW * 0.34}" y2="${handleTopY}" />
          <line x1="${bagX + bagW * 0.66}" y1="${bagTopY}" x2="${bagX + bagW * 0.66}" y2="${handleTopY}" />
          <path d="M ${bagX + bagW * 0.30} ${handleTopY} L ${bagX + bagW * 0.70} ${handleTopY}" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
        </g>

        <!-- Cara lateral (fondo/profundidad 3D) -->
        <polygon
          points="${bagX + bagW},${bagTopY} ${bagX + bagW + bagDepthPx},${bagTopY - 7} ${bagX + bagW + bagDepthPx},${floorY - 9} ${bagX + bagW},${floorY - 2}"
          fill="${accent}" fill-opacity="0.72" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round"
        />
        <!-- Cara superior 3D -->
        <polygon
          points="${bagX},${bagTopY} ${bagX + bagDepthPx},${bagTopY - 7} ${bagX + bagW + bagDepthPx},${bagTopY - 7} ${bagX + bagW},${bagTopY}"
          fill="${accent}" fill-opacity="0.52" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round"
        />
        <!-- Cara frontal de la maleta -->
        <rect x="${bagX}" y="${bagTopY}" width="${bagW}" height="${bagH - 3}" rx="5" fill="${accent}" stroke="#0f172a" stroke-width="1.4" />
        <!-- Costillas estéticas de la maleta -->
        <line x1="${bagX + 6}" y1="${bagTopY + 10}" x2="${bagX + 6}" y2="${floorY - 12}" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2" stroke-linecap="round"/>
        <line x1="${bagX + bagW - 6}" y1="${bagTopY + 10}" x2="${bagX + bagW - 6}" y2="${floorY - 12}" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2" stroke-linecap="round"/>
        <!-- Etiqueta central peso -->
        <rect x="${bagX + bagW / 2 - 22}" y="${bagTopY + bagH / 2 - 11}" width="44" height="20" rx="4" fill="#0b162a" fill-opacity="0.86"/>
        <text x="${bagX + bagW / 2}" y="${bagTopY + bagH / 2 + 3}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="Segoe UI, sans-serif">${result.luggage.mainBagMaxKg} kg</text>

        <!-- Ruedas -->
        <circle cx="${bagX + 7}" cy="${floorY - 2}" r="3.2" fill="#0f172a"/>
        <circle cx="${bagX + bagW - 7}" cy="${floorY - 2}" r="3.2" fill="#0f172a"/>

        <!-- Cota de ALTO -->
        <g stroke="#0f172a" stroke-width="1" fill="#0f172a" font-size="10.5" font-family="Cascadia Code, Consolas, monospace">
          <line x1="${bagX + bagW + bagDepthPx + 14}" y1="${bagTopY}" x2="${bagX + bagW + bagDepthPx + 14}" y2="${floorY}" stroke-dasharray="3,2"/>
          <line x1="${bagX + bagW + bagDepthPx + 10}" y1="${bagTopY}" x2="${bagX + bagW + bagDepthPx + 18}" y2="${bagTopY}"/>
          <line x1="${bagX + bagW + bagDepthPx + 10}" y1="${floorY}" x2="${bagX + bagW + bagDepthPx + 18}" y2="${floorY}"/>
          <text x="${bagX + bagW + bagDepthPx + 22}" y="${(bagTopY + floorY) / 2 + 4}" font-weight="700">${dims.heightCm} cm</text>
          <text x="${bagX + bagW + bagDepthPx + 22}" y="${(bagTopY + floorY) / 2 + 16}" fill="#64748b" font-size="9">Alto</text>
        </g>

        <!-- Cota de ANCHO -->
        <g stroke="#0f172a" stroke-width="1" fill="#0f172a" font-size="10" font-family="Cascadia Code, Consolas, monospace">
          <line x1="${bagX}" y1="${floorY + 12}" x2="${bagX + bagW}" y2="${floorY + 12}"/>
          <line x1="${bagX}" y1="${floorY + 8}" x2="${bagX}" y2="${floorY + 16}"/>
          <line x1="${bagX + bagW}" y1="${floorY + 8}" x2="${bagX + bagW}" y2="${floorY + 16}"/>
          <text x="${bagX + bagW / 2}" y="${floorY + 25}" text-anchor="middle" font-weight="700">Ancho: ${dims.widthCm} cm</text>
        </g>

        <!-- Etiqueta de FONDO -->
        <text x="${bagX + bagW + bagDepthPx / 2 + 12}" y="${bagTopY - 13}" text-anchor="middle" fill="#475569" font-size="9.5" font-weight="600" font-family="Cascadia Code, Consolas, monospace">Fondo: ${dims.depthCm} cm</text>
      `;
    } else {
      bagMarkup = `
        <g transform="translate(215, 92)">
          <rect x="0" y="0" width="190" height="78" rx="10" fill="#fee2e2" stroke="#dc2626" stroke-dasharray="5,4" stroke-width="1.5"/>
          <text x="95" y="34" text-anchor="middle" fill="#991b1b" font-size="12" font-weight="700" font-family="Segoe UI, sans-serif">Sin cupo libre de maleta</text>
          <text x="95" y="54" text-anchor="middle" fill="#b91c1c" font-size="10.5" font-family="Segoe UI, sans-serif">Excedente: +${result.luggage.excessWeightKg} kg</text>
        </g>
      `;
    }

    container.innerHTML = `
      <svg viewBox="0 0 460 228" role="img" aria-label="Comparativa visual a escala entre pasajero de ${paxHeightCm} cm y su maleta">
        <!-- Líneas guía horizontales de referencia (50, 100, 150, 200 cm) -->
        ${[50, 100, 150, 200]
          .map((cm) => {
            const y = Math.round(floorY - cm * pxPerCm);
            return `
              <line x1="36" y1="${y}" x2="442" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="3,4"/>
              <text x="30" y="${y + 3}" text-anchor="end" fill="#94a3b8" font-size="9" font-family="Cascadia Code, Consolas, monospace">${cm}</text>
            `;
          })
          .join('')}

        <!-- Suelo -->
        <line x1="36" y1="${floorY}" x2="442" y2="${floorY}" stroke="#94a3b8" stroke-width="1.5"/>

        <!-- Cota de estatura del pasajero -->
        <g stroke="#64748b" stroke-width="1" fill="#334155" font-size="10" font-family="Cascadia Code, Consolas, monospace">
          <line x1="68" y1="${paxTopY}" x2="68" y2="${floorY}" stroke-dasharray="2,2"/>
          <line x1="64" y1="${paxTopY}" x2="72" y2="${paxTopY}"/>
          <line x1="64" y1="${floorY}" x2="72" y2="${floorY}"/>
          <text x="68" y="${Math.max(14, paxTopY - 6)}" text-anchor="middle" font-weight="700">${paxHeightCm} cm</text>
        </g>

        <!-- Silueta del pasajero -->
        <g fill="#334155">
          <circle cx="118" cy="${headCy}" r="${headR}"/>
          <rect x="106" y="${shoulderY}" width="24" height="${Math.max(18, hipY - shoulderY)}" rx="8"/>
          <rect x="108" y="${hipY - 3}" width="8" height="${Math.max(16, floorY - hipY + 3)}" rx="4"/>
          <rect x="120" y="${hipY - 3}" width="8" height="${Math.max(16, floorY - hipY + 3)}" rx="4"/>
        </g>
        <text x="118" y="${floorY + 18}" text-anchor="middle" fill="#475569" font-size="10" font-weight="600" font-family="Segoe UI, sans-serif">Pasajero (${result.passenger.weightKg} kg)</text>

        <!-- Maleta calculada -->
        ${bagMarkup}
      </svg>
    `;
  }

  // ===== Vista Pasajero =====
  function renderPassengerFlightList() {
    const listEl = document.getElementById('passenger-flight-list');
    const activeFlight = getSelectedFlight();

    if (state.flights.length === 0) {
      listEl.innerHTML =
        '<p class="card-desc">No hay vuelos disponibles. Ve al <strong>Panel de Aerolínea</strong> para crear uno.</p>';
      return;
    }

    listEl.innerHTML = state.flights
      .map((f) => {
        const stats = Store.getFlightStats(f, state.tickets);
        const isSelected = activeFlight && activeFlight.id === f.id;
        return `
          <div class="flight-option ${isSelected ? 'selected' : ''}" data-flight-id="${escapeHtml(f.id)}" tabindex="0" role="button" aria-pressed="${isSelected}">
            <div class="flight-opt-top">
              <div class="flight-route">
                <span class="flight-code-tag">${escapeHtml(f.code)}</span>
                <span>${escapeHtml(f.origin)} → ${escapeHtml(f.destination)}</span>
              </div>
              <span class="quota-chip">${stats.quota.perPassengerQuotaKg} kg / pasajero</span>
            </div>
            <div class="flight-opt-meta">
              <span>${escapeHtml(f.originCity)} – ${escapeHtml(f.destinationCity)} · ${escapeHtml(f.departureTime)}</span>
              <span>${escapeHtml(f.aircraftModel)}</span>
              <span>Peso máx: <strong>${f.maxPayloadKg.toLocaleString('es-ES')} kg</strong> · ${f.passengerCapacity} pax (${stats.remainingSeats} libres)</span>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.flight-option').forEach((card) => {
      const selectHandler = () => {
        state.selectedFlightId = card.dataset.flightId;
        Store.saveState(state);
        renderPassengerFlightList();
        updateLiveCalculation();
      };
      card.addEventListener('click', selectHandler);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectHandler();
        }
      });
    });
  }

  function updateLiveCalculation() {
    const flight = getSelectedFlight();
    const errorEl = document.getElementById('pax-error');
    const pillEl = document.getElementById('active-flight-pill');

    if (!flight) {
      pillEl.textContent = 'Sin vuelo seleccionado';
      return;
    }

    const stats = Store.getFlightStats(flight, state.tickets);
    pillEl.textContent = `Vuelo ${flight.code} (${flight.origin}→${flight.destination}) · Cupo base: ${stats.quota.perPassengerQuotaKg} kg/pax`;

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
      renderCalculationResult(result);
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  }

  function renderCalculationResult(res) {
    const { quota, passenger, luggage, status, statusLabel, formulaBreakdown, recommendations } = res;

    document.getElementById('res-tier-name').textContent = luggage.tier.name;
    const badge = document.getElementById('res-status-badge');
    badge.textContent = statusLabel;
    badge.className = `status-badge ${status}`;

    // KPI Peso
    const weightEl = document.getElementById('res-weight-main');
    const netEl = document.getElementById('res-weight-net');
    if (luggage.allowedTotalKg > 0) {
      weightEl.innerHTML = `${luggage.mainBagMaxKg.toFixed(1)} <small>kg</small>`;
      netEl.textContent = `~${luggage.netContentsKg} kg netos (tara ~${luggage.estimatedTareKg} kg)`;
    } else {
      weightEl.innerHTML = `0.0 <small>kg</small>`;
      netEl.textContent = `Excede cupo en +${luggage.excessWeightKg} kg`;
    }

    // KPI Medidas
    const dims = luggage.dimensions;
    const dimsEl = document.getElementById('res-dims');
    const linearEl = document.getElementById('res-linear');
    if (luggage.allowedTotalKg > 0) {
      dimsEl.innerHTML = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} <small>cm</small>`;
      linearEl.textContent = `${dims.linearCm} / ${dims.maxLinearCm} cm lineales IATA`;
    } else {
      dimsEl.innerHTML = `— <small>cm</small>`;
      linearEl.textContent = `Requiere ajuste de cupo`;
    }

    // KPI Volumen
    document.getElementById('res-volume').innerHTML = `${dims.volumeLiters} <small>L</small>`;
    document.getElementById('res-placement').textContent = luggage.tier.placement;

    // Asa ergonómica
    document.getElementById('res-handle-info').textContent =
      dims.handleHeightCm > 0
        ? `Asa recomendada: ${dims.handleHeightCm} cm`
        : 'Sin pieza principal';

    // Segunda pieza (> 32 kg)
    const secondEl = document.getElementById('res-second-piece');
    if (luggage.splitIntoTwoPieces && luggage.secondaryBag) {
      const s = luggage.secondaryBag;
      secondEl.innerHTML = `
        <strong>Cupo total disponible: ${luggage.allowedTotalKg} kg</strong> (dividido por límite IATA de 32 kg/pieza):
        Maleta principal de <strong>32.0 kg</strong> + pieza adicional (${escapeHtml(s.tier.shortName)}) de
        <strong>${s.maxWeightKg} kg</strong> (${s.dimensions.heightCm} × ${s.dimensions.widthCm} × ${s.dimensions.depthCm} cm · ${s.dimensions.volumeLiters} L).
      `;
      secondEl.classList.remove('hidden');
    } else {
      secondEl.classList.add('hidden');
    }

    // Barra de distribución del cupo
    document.getElementById('res-quota-total').textContent = `${quota.perPassengerQuotaKg} kg`;
    const paxBar = document.getElementById('bar-passenger');
    const bagBar = document.getElementById('bar-luggage');

    if (luggage.allowedTotalKg > 0) {
      const paxPct = Math.min(100, Math.round((passenger.weightKg / quota.perPassengerQuotaExactKg) * 100));
      const bagPct = Math.max(0, 100 - paxPct);
      paxBar.style.width = `${paxPct}%`;
      paxBar.className = 'bar-seg seg-pax';
      bagBar.style.width = `${bagPct}%`;
      document.getElementById('res-quota-summary').textContent = `${paxPct}% pasajero / ${bagPct}% maleta`;
    } else {
      paxBar.style.width = '100%';
      paxBar.className = 'bar-seg seg-exceed';
      bagBar.style.width = '0%';
      document.getElementById('res-quota-summary').textContent = `100%+ (+${luggage.excessWeightKg} kg sobre cupo)`;
    }

    document.getElementById('legend-pax').textContent = `${passenger.weightKg} kg`;
    document.getElementById('legend-bag').textContent = `${luggage.allowedTotalKg} kg`;

    // Fórmula
    document.getElementById('formula-step-1').textContent = formulaBreakdown.step1;
    document.getElementById('formula-step-2').textContent = formulaBreakdown.step2;
    document.getElementById('formula-step-3').textContent = formulaBreakdown.step3;

    // Recomendaciones
    document.getElementById('res-recommendations').innerHTML = recommendations
      .map((rec) => `<li>${escapeHtml(rec)}</li>`)
      .join('');

    // SVG a escala
    renderSuitcaseSvg(res);
  }

  function handleTicketPurchase(e) {
    e.preventDefault();
    const flight = getSelectedFlight();
    if (!flight) {
      showToast('Primero selecciona un vuelo disponible.');
      return;
    }

    const stats = Store.getFlightStats(flight, state.tickets);
    if (stats.remainingSeats <= 0) {
      showToast(`El vuelo ${flight.code} ya alcanzó su capacidad máxima de ${flight.passengerCapacity} pasajeros.`);
      return;
    }

    const passengerName = document.getElementById('pax-name').value.trim();
    const documentId = document.getElementById('pax-doc').value.trim();
    const passengerWeightKg = Number(document.getElementById('pax-weight').value);
    const passengerHeightCm = Number(document.getElementById('pax-height').value);

    if (!passengerName) {
      const errEl = document.getElementById('pax-error');
      errEl.textContent = 'Por favor ingresa el nombre completo del pasajero.';
      errEl.classList.remove('hidden');
      return;
    }

    try {
      const seat = Store.generateSeat(stats.bookedSeats);
      const ticket = Store.buildTicketRecord(flight, {
        passengerName,
        documentId,
        passengerWeightKg,
        passengerHeightCm,
        seat,
      });

      state.tickets.unshift(ticket);
      Store.saveState(state);

      renderPassengerFlightList();
      openTicketModal(ticket, flight);
      showToast(`Ticket ${ticket.ticketCode} emitido para ${ticket.passengerName}.`);
    } catch (err) {
      const errEl = document.getElementById('pax-error');
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  }

  // ===== Modal de Boarding Pass / Etiqueta de Equipaje =====
  function openTicketModal(ticket, flightObj) {
    const flight = flightObj || state.flights.find((f) => f.id === ticket.flightId);
    const { passenger, luggage, quota } = ticket.calculation;
    const dims = luggage.dimensions;

    const dimsText =
      luggage.allowedTotalKg > 0
        ? `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm (${dims.linearCm} cm lineales)`
        : 'Sin cupo de maleta incluida';

    const weightText =
      luggage.splitIntoTwoPieces && luggage.secondaryBag
        ? `${luggage.allowedTotalKg} kg total (32 kg + ${luggage.secondaryBagMaxKg} kg)`
        : `${luggage.allowedTotalKg} kg máx.`;

    document.getElementById('boarding-pass-content').innerHTML = `
      <div class="bp-card">
        <div class="bp-header">
          <div>
            <div style="font-size:0.75rem; opacity:0.8;">AEROPESO · PASE DE ABORDAJE & EQUIPAJE</div>
            <div class="bp-route">${escapeHtml(ticket.route)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-family:var(--font-mono); font-size:1rem; font-weight:700;">${escapeHtml(ticket.ticketCode)}</div>
            <div style="font-size:0.78rem; opacity:0.85;">Vuelo ${escapeHtml(ticket.flightCode)} · Asiento ${escapeHtml(ticket.seat)}</div>
          </div>
        </div>

        <div class="bp-body">
          <div class="bp-field">
            <span>Pasajero</span>
            <strong>${escapeHtml(ticket.passengerName)}</strong>
          </div>
          <div class="bp-field">
            <span>Documento</span>
            <strong>${escapeHtml(ticket.documentId || 'N/A')}</strong>
          </div>
          <div class="bp-field">
            <span>Aeronave / Salida</span>
            <strong>${escapeHtml(flight ? `${flight.aircraftModel} · ${flight.departureTime}` : ticket.flightCode)}</strong>
          </div>
          <div class="bp-field">
            <span>Peso Corporal</span>
            <strong>${passenger.weightKg} kg</strong>
          </div>
          <div class="bp-field">
            <span>Estatura</span>
            <strong>${passenger.heightCm} cm</strong>
          </div>
          <div class="bp-field">
            <span>Cupo Base del Vuelo</span>
            <strong>${quota.perPassengerQuotaKg} kg / pasajero</strong>
          </div>
        </div>

        <div class="bp-luggage-tag">
          <h4>Especificación Autorizada de Maleta — ${escapeHtml(luggage.tier.name)}</h4>
          <div class="bp-luggage-grid">
            <div class="bp-field">
              <span>Peso Permitido</span>
              <strong>${escapeHtml(weightText)}</strong>
            </div>
            <div class="bp-field">
              <span>Medidas Máximas (Al×An×Fo)</span>
              <strong>${escapeHtml(dimsText)}</strong>
            </div>
            <div class="bp-field">
              <span>Volumen / Ubicación</span>
              <strong>${dims.volumeLiters} L · ${escapeHtml(luggage.tier.placement)}</strong>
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
      opt.textContent = `${p.model} (${p.description})`;
      select.appendChild(opt);
    });
  }

  function updateFlightQuotaPreview() {
    const maxWeight = Number(document.getElementById('flt-max-weight').value);
    const capacity = Number(document.getElementById('flt-capacity').value);
    const reserve = Number(document.getElementById('flt-reserve').value) || 0;
    document.getElementById('flt-reserve-val').textContent = `${reserve}%`;

    const out = document.getElementById('flt-quota-preview');
    try {
      const q = Calc.calculateFlightQuota({
        maxPayloadKg: maxWeight,
        passengerCapacity: capacity,
        safetyReservePercent: reserve,
      });
      out.textContent = `${q.perPassengerQuotaKg.toFixed(1)} kg / pasajero`;
    } catch (_e) {
      out.textContent = 'Valores inválidos';
    }
  }

  function resetFlightForm() {
    document.getElementById('flight-form').reset();
    document.getElementById('flt-edit-id').value = '';
    document.getElementById('flt-max-weight').value = '18000';
    document.getElementById('flt-capacity').value = '180';
    document.getElementById('flt-reserve').value = '0';
    document.getElementById('flt-time').value = '10:30';
    document.getElementById('flight-form-title').textContent = 'Registrar Nuevo Vuelo';
    document.getElementById('btn-save-flight').textContent = 'Guardar Vuelo';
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
    const aircraftModel = document.getElementById('flt-model').value.trim();
    const origin = document.getElementById('flt-origin').value.trim().toUpperCase();
    const originCity = document.getElementById('flt-origin-city').value.trim();
    const destination = document.getElementById('flt-dest').value.trim().toUpperCase();
    const destinationCity = document.getElementById('flt-dest-city').value.trim();
    const maxPayloadKg = Number(document.getElementById('flt-max-weight').value);
    const passengerCapacity = Number(document.getElementById('flt-capacity').value);
    const safetyReservePercent = Number(document.getElementById('flt-reserve').value) || 0;

    if (!code || !aircraftModel || !origin || !destination) {
      errEl.textContent = 'Completa el código de vuelo, modelo de avión, origen y destino.';
      errEl.classList.remove('hidden');
      return;
    }

    try {
      Calc.calculateFlightQuota({ maxPayloadKg, passengerCapacity, safetyReservePercent });
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');

    if (editId) {
      const idx = state.flights.findIndex((f) => f.id === editId);
      if (idx !== -1) {
        state.flights[idx] = {
          ...state.flights[idx],
          code,
          departureTime,
          aircraftModel,
          origin,
          originCity: originCity || origin,
          destination,
          destinationCity: destinationCity || destination,
          maxPayloadKg,
          passengerCapacity,
          safetyReservePercent,
        };
        showToast(`Vuelo ${code} actualizado.`);
      }
    } else {
      const newFlight = {
        id: 'flt-' + Date.now().toString(36),
        code,
        airline: 'AeroAndes',
        origin,
        originCity: originCity || origin,
        destination,
        destinationCity: destinationCity || destination,
        departureTime,
        aircraftModel,
        maxPayloadKg,
        passengerCapacity,
        safetyReservePercent,
      };
      state.flights.unshift(newFlight);
      state.selectedFlightId = newFlight.id;
      showToast(`Vuelo ${code} creado y disponible para compra de tickets.`);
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
    document.getElementById('flt-model').value = f.aircraftModel;
    document.getElementById('flt-origin').value = f.origin;
    document.getElementById('flt-origin-city').value = f.originCity;
    document.getElementById('flt-dest').value = f.destination;
    document.getElementById('flt-dest-city').value = f.destinationCity;
    document.getElementById('flt-max-weight').value = f.maxPayloadKg;
    document.getElementById('flt-capacity').value = f.passengerCapacity;
    document.getElementById('flt-reserve').value = f.safetyReservePercent || 0;

    document.getElementById('flight-form-title').textContent = `Editando Vuelo ${f.code}`;
    document.getElementById('btn-save-flight').textContent = 'Actualizar Vuelo';
    document.getElementById('btn-cancel-edit').classList.remove('hidden');
    updateFlightQuotaPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function deleteFlight(flightId) {
    if (state.flights.length <= 1) {
      showToast('Debe permanecer al menos un vuelo activo en el sistema.');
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
          <div class="airline-flight-card">
            <div class="af-top">
              <div class="flight-route">
                <span class="flight-code-tag">${escapeHtml(f.code)}</span>
                <span>${escapeHtml(f.origin)} (${escapeHtml(f.originCity)}) → ${escapeHtml(f.destination)} (${escapeHtml(f.destinationCity)})</span>
              </div>
              <span class="mono-tag">${escapeHtml(f.aircraftModel)} · ${escapeHtml(f.departureTime)}</span>
            </div>

            <div class="af-metrics">
              <div class="af-stat">
                <span>Peso Máx. Avión</span>
                <strong>${f.maxPayloadKg.toLocaleString('es-ES')} kg</strong>
              </div>
              <div class="af-stat">
                <span>Capacidad</span>
                <strong>${stats.bookedSeats} / ${f.passengerCapacity} pax</strong>
              </div>
              <div class="af-stat">
                <span>Cupo por Pasajero</span>
                <strong>${stats.quota.perPassengerQuotaKg} kg</strong>
              </div>
              <div class="af-stat">
                <span>Reserva Seguridad</span>
                <strong>${f.safetyReservePercent || 0}%</strong>
              </div>
            </div>

            <div class="load-meter">
              <div class="load-meter-label">
                <span>Peso comprometido (pasajeros + equipaje): <strong>${stats.totalCommittedKg.toLocaleString('es-ES')} kg</strong></span>
                <span>${stats.loadPercent}% de ${stats.quota.effectivePayloadKg.toLocaleString('es-ES')} kg</span>
              </div>
              <div class="load-track">
                <div class="load-fill" style="width:${stats.loadPercent}%"></div>
              </div>
            </div>

            <div class="af-actions">
              <button class="btn btn-outline btn-sm" data-action="use-flight" data-id="${escapeHtml(f.id)}">Simular compra</button>
              <button class="btn btn-outline btn-sm" data-action="edit-flight" data-id="${escapeHtml(f.id)}">Editar</button>
              <button class="btn btn-danger-ghost" data-action="delete-flight" data-id="${escapeHtml(f.id)}">Eliminar</button>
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

    // Actualizar filtro del manifiesto
    const filterEl = document.getElementById('manifest-filter');
    const prevVal = filterEl.value;
    filterEl.innerHTML =
      '<option value="all">Todos los vuelos</option>' +
      state.flights
        .map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.code)} (${escapeHtml(f.origin)}→${escapeHtml(f.destination)})</option>`)
        .join('');
    if ([...filterEl.options].some((o) => o.value === prevVal)) {
      filterEl.value = prevVal;
    }

    renderManifestTable();
  }

  function renderManifestTable() {
    const tbody = document.getElementById('manifest-tbody');
    const filterId = document.getElementById('manifest-filter').value;
    const rows =
      filterId === 'all'
        ? state.tickets
        : state.tickets.filter((t) => t.flightId === filterId);

    if (rows.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="empty-row">No hay tickets emitidos para este filtro todavía.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((t) => {
        const { passenger, luggage } = t.calculation;
        const dims = luggage.dimensions;
        const dimsCell =
          luggage.allowedTotalKg > 0
            ? `${dims.heightCm}×${dims.widthCm}×${dims.depthCm} cm (${dims.volumeLiters} L)`
            : 'Sin cupo';
        return `
          <tr>
            <td><strong>${escapeHtml(t.ticketCode)}</strong><br><small style="color:var(--text-light)">Asiento ${escapeHtml(t.seat)}</small></td>
            <td>${escapeHtml(t.flightCode)}<br><small style="color:var(--text-light)">${escapeHtml(t.route)}</small></td>
            <td><strong>${escapeHtml(t.passengerName)}</strong><br><small style="color:var(--text-light)">${escapeHtml(t.documentId || '—')}</small></td>
            <td>${passenger.weightKg} kg · ${passenger.heightCm} cm</td>
            <td><strong>${luggage.allowedTotalKg} kg</strong><br><small style="color:var(--text-light)">${escapeHtml(luggage.tier.shortName)}</small></td>
            <td>${escapeHtml(dimsCell)}</td>
            <td>
              <button class="btn btn-outline btn-sm" data-ticket-view="${escapeHtml(t.id)}">Ver</button>
              <button class="btn btn-danger-ghost" data-ticket-del="${escapeHtml(t.id)}">Anular</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-ticket-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tickets.find((x) => x.id === btn.dataset.ticketView);
        if (t) openTicketModal(t);
      });
    });

    tbody.querySelectorAll('[data-ticket-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ticketDel;
        state.tickets = state.tickets.filter((x) => x.id !== id);
        Store.saveState(state);
        renderAirlineView();
        showToast('Ticket anulado del manifiesto.');
      });
    });
  }

  // ===== Inicialización y Listeners =====
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Sincronización sliders <-> inputs numéricos del pasajero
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
      if (Number.isFinite(val)) {
        weightRange.value = Math.min(160, Math.max(20, val));
      }
      updateLiveCalculation();
    });

    heightRange.addEventListener('input', () => {
      heightInput.value = heightRange.value;
      updateLiveCalculation();
    });
    heightInput.addEventListener('input', () => {
      const val = Number(heightInput.value);
      if (Number.isFinite(val)) {
        heightRange.value = Math.min(215, Math.max(100, val));
      }
      updateLiveCalculation();
    });

    // Compra de ticket
    document.getElementById('passenger-form').addEventListener('submit', handleTicketPurchase);

    // Plantilla de aeronave en panel aerolínea
    document.getElementById('flt-preset').addEventListener('change', (e) => {
      const preset = Store.AIRCRAFT_PRESETS.find((p) => p.id === e.target.value);
      if (preset) {
        document.getElementById('flt-model').value = preset.model;
        document.getElementById('flt-max-weight').value = preset.defaultMaxPayloadKg;
        document.getElementById('flt-capacity').value = preset.defaultCapacity;
        updateFlightQuotaPreview();
      }
    });

    ['flt-max-weight', 'flt-capacity', 'flt-reserve'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateFlightQuotaPreview);
    });

    document.getElementById('flight-form').addEventListener('submit', handleSaveFlight);
    document.getElementById('btn-cancel-edit').addEventListener('click', resetFlightForm);
    document.getElementById('manifest-filter').addEventListener('change', renderManifestTable);

    // Restaurar demo
    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state = Store.createDefaultState();
      Store.saveState(state);
      resetFlightForm();
      renderAirlineView();
      renderPassengerFlightList();
      updateLiveCalculation();
      showToast('Datos de demostración restaurados.');
    });

    // Modal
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
    renderPassengerFlightList();
    updateLiveCalculation();
  }

  document.addEventListener('DOMContentLoaded', init);
})();

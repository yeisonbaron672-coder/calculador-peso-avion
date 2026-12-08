/**
 * AeroPeso — Controlador principal: consulta por código de ticket, cálculo directo,
 * guardado automático en la aerolínea y descarga de comprobante PDF.
 */
(function () {
  'use strict';

  const Calc = window.AeroCalculator;
  const Store = window.AeroStore;
  const Pdf = window.AeroPdf;

  let state = Store.loadState();
  let activeTicketId = null;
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

  function formatWeight(kg) {
    const r = Math.round(kg * 10) / 10;
    return Number.isInteger(r) ? `${r} kg` : `${r.toFixed(1)} kg`;
  }

  function getActiveTicket() {
    if (!activeTicketId) return null;
    return state.tickets.find((t) => t.id === activeTicketId) || null;
  }

  // ===== Navegación principal =====
  function switchView(viewName) {
    document.querySelectorAll('.nav-pill').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.getElementById('view-passenger').classList.toggle('active', viewName === 'passenger');
    document.getElementById('view-airline').classList.toggle('active', viewName === 'airline');

    if (viewName === 'airline') {
      renderAirlineDashboard();
    } else {
      renderSampleCodeChips();
      if (activeTicketId) {
        const t = getActiveTicket();
        if (t) openTicketWorkspace(t);
      }
    }
  }

  function switchAirlineSubtab(tabName) {
    document.querySelectorAll('.sub-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.subtab === tabName);
    });
    document.getElementById('airline-panel-fleet').classList.toggle('active', tabName === 'fleet');
    document.getElementById('airline-panel-records').classList.toggle('active', tabName === 'records');
  }

  // ===== PORTAL PASAJERO: Búsqueda por código de ticket =====
  function renderSampleCodeChips() {
    const container = document.getElementById('sample-code-chips');
    const codes = state.tickets.slice(0, 5);
    container.innerHTML = codes
      .map(
        (t) =>
          `<button type="button" class="code-chip-btn" data-sample-code="${escapeHtml(t.ticketCode)}">${escapeHtml(t.ticketCode)}</button>`
      )
      .join('');

    container.querySelectorAll('[data-sample-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('ticket-code-input').value = btn.dataset.sampleCode;
        lookupTicketByCode(btn.dataset.sampleCode);
      });
    });
  }

  function lookupTicketByCode(rawCode) {
    const errEl = document.getElementById('lookup-error');
    const workspace = document.getElementById('ticket-workspace');
    const ticket = Store.findTicketByCode(state, rawCode);

    if (!ticket) {
      errEl.textContent = `No encontramos ningún ticket con el código "${String(rawCode || '').trim().toUpperCase()}". Verifica el código o prueba con uno de los ejemplos.`;
      errEl.classList.remove('hidden');
      workspace.classList.add('hidden');
      activeTicketId = null;
      return;
    }

    const aircraft = Store.getAircraftForTicket(state, ticket);
    if (!aircraft) {
      errEl.textContent = 'El avión asignado a este ticket ya no está disponible en la flota.';
      errEl.classList.remove('hidden');
      workspace.classList.add('hidden');
      activeTicketId = null;
      return;
    }

    errEl.classList.add('hidden');
    activeTicketId = ticket.id;
    openTicketWorkspace(ticket);
  }

  function openTicketWorkspace(ticket) {
    const aircraft = Store.getAircraftForTicket(state, ticket);
    if (!aircraft) return;

    const quota = Calc.calculateFlightQuota({
      maxPayloadKg: aircraft.maxPayloadKg,
      passengerCapacity: aircraft.passengerCapacity,
      safetyReservePercent: 0,
    });

    // Rellenar tarjeta superior de información del ticket (Avión, Hora, Ruta)
    document.getElementById('info-route').textContent = ticket.route;
    document.getElementById('info-code').textContent = ticket.ticketCode;
    document.getElementById('info-aircraft').textContent = `${aircraft.model} (${aircraft.registration})`;
    document.getElementById('info-time').textContent = `${ticket.flightTime} · ${ticket.flightDate}`;
    document.getElementById('info-passenger').textContent = `${ticket.passengerName} · Asiento ${ticket.seat}`;
    document.getElementById('info-quota').textContent = `${formatWeight(quota.perPassengerQuotaKg)} / pasajero`;

    const savedBadge = document.getElementById('info-saved-badge');
    savedBadge.classList.toggle('hidden', !ticket.calculation);

    // Si el ticket ya tenía datos guardados, precargar peso, estatura y resultado
    if (ticket.calculation) {
      const p = ticket.calculation.passenger;
      document.getElementById('calc-weight').value = p.weightKg;
      document.getElementById('calc-weight-range').value = Math.min(150, Math.max(25, p.weightKg));
      document.getElementById('calc-height').value = p.heightCm;
      document.getElementById('calc-height-range').value = Math.min(210, Math.max(110, p.heightCm));
      updateHeightMetersBadge();
      renderLuggageResult(ticket, aircraft);
    } else {
      document.getElementById('result-placeholder').classList.remove('hidden');
      document.getElementById('result-content').classList.add('hidden');
    }

    document.getElementById('calc-error').classList.add('hidden');
    document.getElementById('ticket-workspace').classList.remove('hidden');
  }

  function updateHeightMetersBadge() {
    const cm = Number(document.getElementById('calc-height').value);
    const badge = document.getElementById('calc-height-meters');
    badge.textContent = Number.isFinite(cm) && cm > 0 ? `${(cm / 100).toFixed(2)} m` : '—';
  }

  function handleSaveLuggage(e) {
    e.preventDefault();
    const errEl = document.getElementById('calc-error');
    const ticket = getActiveTicket();
    if (!ticket) return;

    const aircraft = Store.getAircraftForTicket(state, ticket);
    const weight = Number(document.getElementById('calc-weight').value);
    const height = Number(document.getElementById('calc-height').value);

    try {
      const updated = Store.saveTicketLuggage(ticket, aircraft, {
        passengerWeightKg: weight,
        passengerHeightCm: height,
      });

      const idx = state.tickets.findIndex((t) => t.id === ticket.id);
      if (idx !== -1) state.tickets[idx] = updated;
      Store.saveState(state);

      errEl.classList.add('hidden');
      document.getElementById('info-saved-badge').classList.remove('hidden');
      renderLuggageResult(updated, aircraft);
      showToast(`Equipaje de ${updated.ticketCode} calculado y guardado en la aerolínea.`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  }

  function renderSuitcaseSvg(result) {
    const container = document.getElementById('suitcase-svg-container');
    const { luggage } = result;
    const dims = luggage.dimensions;

    if (luggage.allowedTotalKg <= 0 || dims.heightCm <= 0) {
      container.innerHTML = `
        <svg viewBox="0 0 320 165" role="img" aria-label="Sin cupo de maleta incluida">
          <rect x="24" y="34" width="272" height="96" rx="14" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="6,4"/>
          <text x="160" y="76" text-anchor="middle" fill="#991b1b" font-size="13.5" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Sin cupo libre para maleta</text>
          <text x="160" y="99" text-anchor="middle" fill="#b91c1c" font-size="11.5" font-family="Inter, Segoe UI, sans-serif">Excedente de ${formatWeight(luggage.excessWeightKg)} sobre el cupo</text>
        </svg>
      `;
      return;
    }

    const scale = 1.38;
    const bagH = Math.round(Math.min(116, Math.max(54, dims.heightCm * scale)));
    const bagW = Math.round(Math.min(86, Math.max(46, dims.widthCm * scale)));
    const depthPx = Math.round(Math.min(28, Math.max(14, dims.depthCm * 0.72)));

    const baseY = 152;
    const bagX = Math.round(145 - (bagW + depthPx) / 2);
    const bagY = baseY - bagH;
    const accent = luggage.tier.color || '#1d4ed8';

    container.innerHTML = `
      <svg viewBox="0 0 340 194" role="img" aria-label="Maleta de ${dims.heightCm} por ${dims.widthCm} por ${dims.depthCm} cm">
        <defs>
          <linearGradient id="bagGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#0f172a" stop-opacity="0.88"/>
          </linearGradient>
        </defs>

        <ellipse cx="${bagX + (bagW + depthPx) / 2}" cy="${baseY + 6}" rx="${bagW * 0.65}" ry="6" fill="#94a3b8" opacity="0.32"/>

        <path d="M ${bagX + bagW * 0.34} ${bagY} L ${bagX + bagW * 0.34} ${bagY - 20} L ${bagX + bagW * 0.66} ${bagY - 20} L ${bagX + bagW * 0.66} ${bagY}"
              fill="none" stroke="#475569" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="${bagX + bagW * 0.28}" y1="${bagY - 20}" x2="${bagX + bagW * 0.72}" y2="${bagY - 20}"
              stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>

        <polygon points="${bagX + bagW},${bagY} ${bagX + bagW + depthPx},${bagY - 9} ${bagX + bagW + depthPx},${baseY - 11} ${bagX + bagW},${baseY - 2}"
                 fill="${accent}" fill-opacity="0.72" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>
        <polygon points="${bagX},${bagY} ${bagX + depthPx},${bagY - 9} ${bagX + bagW + depthPx},${bagY - 9} ${bagX + bagW},${bagY}"
                 fill="${accent}" fill-opacity="0.45" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>

        <rect x="${bagX}" y="${bagY}" width="${bagW}" height="${bagH - 2}" rx="8" fill="url(#bagGrad)" stroke="#0f172a" stroke-width="1.4"/>
        <line x1="${bagX + 10}" y1="${bagY + 12}" x2="${bagX + 10}" y2="${baseY - 12}" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="${bagX + bagW - 10}" y1="${bagY + 12}" x2="${bagX + bagW - 10}" y2="${baseY - 12}" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.2" stroke-linecap="round"/>

        <rect x="${bagX + bagW / 2 - 26}" y="${bagY + bagH / 2 - 12}" width="52" height="24" rx="6" fill="#ffffff" fill-opacity="0.96"/>
        <text x="${bagX + bagW / 2}" y="${bagY + bagH / 2 + 4}" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${formatWeight(luggage.mainBagMaxKg)}</text>

        <circle cx="${bagX + 10}" cy="${baseY + 1}" r="3.8" fill="#0f172a"/>
        <circle cx="${bagX + bagW - 10}" cy="${baseY + 1}" r="3.8" fill="#0f172a"/>

        <!-- Cota ALTO -->
        <g stroke="#334155" stroke-width="1.1">
          <line x1="${bagX + bagW + depthPx + 14}" y1="${bagY}" x2="${bagX + bagW + depthPx + 14}" y2="${baseY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${bagY}" x2="${bagX + bagW + depthPx + 18}" y2="${bagY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${baseY}" x2="${bagX + bagW + depthPx + 18}" y2="${baseY}"/>
        </g>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 - 1}" fill="#0f172a" font-size="12" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${dims.heightCm} cm</text>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 + 13}" fill="#64748b" font-size="10" font-weight="600" font-family="Inter, Segoe UI, sans-serif">Alto</text>

        <!-- Cota ANCHO -->
        <g stroke="#334155" stroke-width="1.1">
          <line x1="${bagX}" y1="${baseY + 16}" x2="${bagX + bagW}" y2="${baseY + 16}"/>
          <line x1="${bagX}" y1="${baseY + 12}" x2="${bagX}" y2="${baseY + 20}"/>
          <line x1="${bagX + bagW}" y1="${baseY + 12}" x2="${bagX + bagW}" y2="${baseY + 20}"/>
        </g>
        <text x="${bagX + bagW / 2}" y="${baseY + 32}" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Ancho: ${dims.widthCm} cm</text>

        <!-- Cota FONDO -->
        <text x="${bagX + bagW + depthPx + 6}" y="${bagY - 12}" fill="#0f172a" font-size="11" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Fondo: ${dims.depthCm} cm</text>
      </svg>
    `;
  }

  function renderLuggageResult(ticket, aircraft) {
    const res = ticket.calculation;
    const { quota, passenger, luggage, status } = res;
    const dims = luggage.dimensions;

    document.getElementById('result-placeholder').classList.add('hidden');
    document.getElementById('result-content').classList.remove('hidden');

    const badge = document.getElementById('res-status-badge');
    const headline = document.getElementById('res-headline');
    const weightMain = document.getElementById('res-weight-main');
    const weightNote = document.getElementById('res-weight-note');
    const dimsMain = document.getElementById('res-dims');
    const dimsNote = document.getElementById('res-dims-note');
    const secondEl = document.getElementById('res-second-piece');

    if (status === 'exceeded') {
      badge.textContent = 'Cupo excedido';
      badge.className = 'status-pill exceeded';
      headline.textContent = `Sin cupo libre de maleta (+${formatWeight(luggage.excessWeightKg)})`;
      weightMain.textContent = '0 kg';
      weightNote.textContent = 'Consultar en mostrador';
      dimsMain.textContent = 'No aplica';
      dimsNote.textContent = 'Solo artículos de bolsillo';
      secondEl.classList.add('hidden');
    } else if (status === 'warning') {
      badge.textContent = 'Cupo reducido';
      badge.className = 'status-pill warning';
      headline.textContent = `Artículo Personal — Hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightNote.textContent = `~${formatWeight(luggage.netContentsKg)} útiles para pertenencias`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsNote.textContent = `${dims.volumeLiters} L · Cabina (bajo el asiento)`;
      secondEl.classList.add('hidden');
    } else {
      badge.textContent = 'Autorizado';
      badge.className = 'status-pill ok';
      headline.textContent = `${luggage.tier.shortName} — Hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightNote.textContent = `~${formatWeight(luggage.netContentsKg)} útiles de contenido`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsNote.textContent = `${dims.volumeLiters} litros · ${luggage.tier.placement}`;

      if (luggage.splitIntoTwoPieces && luggage.secondaryBag) {
        const s = luggage.secondaryBag;
        secondEl.innerHTML = `
          <strong>Cupo total: ${formatWeight(luggage.allowedTotalKg)}</strong> (límite IATA de 32 kg por pieza):
          Maleta principal de <strong>32 kg</strong> + segunda pieza de hasta <strong>${formatWeight(s.maxWeightKg)}</strong> (${s.dimensions.heightCm} × ${s.dimensions.widthCm} × ${s.dimensions.depthCm} cm).
        `;
        secondEl.classList.remove('hidden');
      } else {
        secondEl.classList.add('hidden');
      }
    }

    const savedDate = ticket.savedAt ? new Date(ticket.savedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
    document.getElementById('res-saved-text').textContent =
      `Guardado en la aerolínea para el ticket ${ticket.ticketCode}${savedDate ? ` (${savedDate})` : ''}.`;

    document.getElementById('formula-step-1').textContent =
      `1. Cupo del ${aircraft.model}: ${quota.effectivePayloadKg.toLocaleString('es-ES')} kg ÷ ${quota.passengerCapacity} pasajeros = ${formatWeight(quota.perPassengerQuotaKg)} por persona.`;
    document.getElementById('formula-step-2').textContent =
      `2. Peso libre para maleta: ${formatWeight(quota.perPassengerQuotaKg)} − ${formatWeight(passenger.weightKg)} (pasajero) = ${formatWeight(luggage.allowedTotalKg)}.`;
    document.getElementById('formula-step-3').textContent =
      luggage.allowedTotalKg > 0
        ? `3. Medidas ajustadas a estatura (${(passenger.heightCm / 100).toFixed(2)} m): ${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm (${dims.volumeLiters} L).`
        : '3. Sin margen disponible dentro del cupo base del avión.';

    renderSuitcaseSvg(res);
  }

  function handleDownloadCurrentPdf() {
    const ticket = getActiveTicket();
    if (!ticket || !ticket.calculation) {
      showToast('Primero calcula y guarda los datos de tu maleta.');
      return;
    }
    const aircraft = Store.getAircraftForTicket(state, ticket);
    Pdf.downloadLuggagePdf({ ticket, aircraft });
    showToast(`Descargando Maleta_${ticket.ticketCode}.pdf...`);
  }

  // ===== PANEL AEROLÍNEA: FLOTA DE AVIONES Y REGISTRO DE TICKETS =====
  function populateAircraftPresets() {
    const select = document.getElementById('ac-preset');
    Store.AIRCRAFT_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.model} (${p.defaultCapacity} pax · ${p.defaultMaxPayloadKg.toLocaleString('es-ES')} kg)`;
      select.appendChild(opt);
    });
  }

  function updateAircraftQuotaPreview() {
    const maxWeight = Number(document.getElementById('ac-max-weight').value);
    const capacity = Number(document.getElementById('ac-capacity').value);
    const out = document.getElementById('ac-quota-preview');
    try {
      const q = Calc.calculateFlightQuota({ maxPayloadKg: maxWeight, passengerCapacity: capacity });
      out.textContent = `${formatWeight(q.perPassengerQuotaKg)} / persona`;
    } catch (_e) {
      out.textContent = 'Valores inválidos';
    }
  }

  function resetAircraftForm() {
    document.getElementById('aircraft-form').reset();
    document.getElementById('ac-edit-id').value = '';
    document.getElementById('ac-category').value = 'Medio alcance';
    document.getElementById('ac-max-weight').value = '18000';
    document.getElementById('ac-capacity').value = '180';
    document.getElementById('aircraft-form-title').textContent = 'Registrar nuevo avión';
    document.getElementById('btn-save-aircraft').textContent = 'Guardar avión';
    document.getElementById('btn-cancel-edit').classList.add('hidden');
    document.getElementById('ac-error').classList.add('hidden');
    updateAircraftQuotaPreview();
  }

  function handleSaveAircraft(e) {
    e.preventDefault();
    const errEl = document.getElementById('ac-error');
    const editId = document.getElementById('ac-edit-id').value;

    const model = document.getElementById('ac-model').value.trim();
    const registration = document.getElementById('ac-reg').value.trim().toUpperCase();
    const category = document.getElementById('ac-category').value.trim() || 'Comercial';
    const maxPayloadKg = Number(document.getElementById('ac-max-weight').value);
    const passengerCapacity = Number(document.getElementById('ac-capacity').value);

    if (!model || !registration) {
      errEl.textContent = 'Completa el modelo del avión y su matrícula.';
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

    if (editId) {
      const idx = state.aircrafts.findIndex((a) => a.id === editId);
      if (idx !== -1) {
        state.aircrafts[idx] = {
          ...state.aircrafts[idx],
          model,
          registration,
          category,
          maxPayloadKg,
          passengerCapacity,
        };
        showToast(`Avión ${model} (${registration}) actualizado.`);
      }
    } else {
      state.aircrafts.unshift({
        id: 'ac-' + Date.now().toString(36),
        model,
        registration,
        category,
        maxPayloadKg,
        passengerCapacity,
      });
      showToast(`Avión ${model} (${registration}) agregado.`);
    }

    Store.saveState(state);
    resetAircraftForm();
    renderAirlineDashboard();
  }

  function startEditAircraft(acId) {
    const ac = state.aircrafts.find((a) => a.id === acId);
    if (!ac) return;

    document.getElementById('ac-edit-id').value = ac.id;
    document.getElementById('ac-preset').value = '';
    document.getElementById('ac-model').value = ac.model;
    document.getElementById('ac-reg').value = ac.registration;
    document.getElementById('ac-category').value = ac.category || '';
    document.getElementById('ac-max-weight').value = ac.maxPayloadKg;
    document.getElementById('ac-capacity').value = ac.passengerCapacity;

    document.getElementById('aircraft-form-title').textContent = `Editando ${ac.model}`;
    document.getElementById('btn-save-aircraft').textContent = 'Actualizar avión';
    document.getElementById('btn-cancel-edit').classList.remove('hidden');
    updateAircraftQuotaPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function deleteAircraft(acId) {
    if (state.aircrafts.length <= 1) {
      showToast('Debe permanecer al menos un avión en la flota.');
      return;
    }
    const target = state.aircrafts.find((a) => a.id === acId);
    state.aircrafts = state.aircrafts.filter((a) => a.id !== acId);
    state.tickets = state.tickets.filter((t) => t.aircraftId !== acId);
    Store.saveState(state);
    renderAirlineDashboard();
    if (target) showToast(`Avión ${target.model} eliminado.`);
  }

  function handleCreateTicketCode(e) {
    e.preventDefault();
    const errEl = document.getElementById('new-tkt-error');

    const ticketCode = document.getElementById('new-tkt-code').value.trim().toUpperCase();
    const seat = document.getElementById('new-tkt-seat').value.trim().toUpperCase();
    const passengerName = document.getElementById('new-tkt-name').value.trim();
    const aircraftId = document.getElementById('new-tkt-aircraft').value;
    const route = document.getElementById('new-tkt-route').value.trim();
    const flightDate = document.getElementById('new-tkt-date').value.trim();
    const flightTime = document.getElementById('new-tkt-time').value;

    if (!ticketCode || !passengerName || !aircraftId || !route) {
      errEl.textContent = 'Completa el código, pasajero, avión y ruta.';
      errEl.classList.remove('hidden');
      return;
    }

    if (Store.findTicketByCode(state, ticketCode)) {
      errEl.textContent = `El código ${ticketCode} ya existe. Usa otro código.`;
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    const record = Store.createTicketCodeRecord({
      ticketCode,
      passengerName,
      aircraftId,
      route,
      flightTime,
      flightDate,
      seat,
    });

    state.tickets.unshift(record);
    Store.saveState(state);
    document.getElementById('create-ticket-form').reset();
    document.getElementById('new-tkt-seat').value = '09A';
    document.getElementById('new-tkt-date').value = '18 Dic 2026';
    document.getElementById('new-tkt-time').value = '11:20';

    renderAirlineDashboard();
    showToast(`Código ${record.ticketCode} registrado y listo para el pasajero.`);
  }

  function renderAirlineDashboard() {
    const savedCount = state.tickets.filter((t) => Boolean(t.calculation)).length;
    document.getElementById('kpi-aircraft-count').textContent = String(state.aircrafts.length);
    document.getElementById('kpi-tickets-total').textContent = String(state.tickets.length);
    document.getElementById('kpi-tickets-saved').textContent = String(savedCount);

    // Lista de aviones
    const fleetEl = document.getElementById('airline-aircraft-list');
    fleetEl.innerHTML = state.aircrafts
      .map((ac) => {
        const stats = Store.getAircraftStats(ac, state.tickets);
        return `
          <div class="fleet-card">
            <div class="fc-top">
              <div class="fc-name">
                <span class="reg-badge">${escapeHtml(ac.registration)}</span>
                <span>${escapeHtml(ac.model)}</span>
              </div>
              <span class="quota-pill">${formatWeight(stats.quota.perPassengerQuotaKg)} / pasajero</span>
            </div>

            <div class="fc-stats">
              <div class="fc-stat">
                <span>Peso máximo avión</span>
                <strong>${ac.maxPayloadKg.toLocaleString('es-ES')} kg</strong>
              </div>
              <div class="fc-stat">
                <span>Capacidad</span>
                <strong>${ac.passengerCapacity} pasajeros</strong>
              </div>
              <div class="fc-stat">
                <span>Equipajes guardados</span>
                <strong>${stats.calculatedCount} / ${stats.totalTickets} tickets</strong>
              </div>
            </div>

            <div class="fc-actions">
              <button class="btn btn-ghost btn-sm" data-ac-action="edit" data-id="${escapeHtml(ac.id)}">Editar</button>
              <button class="btn btn-danger-ghost" data-ac-action="delete" data-id="${escapeHtml(ac.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');

    fleetEl.querySelectorAll('[data-ac-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.acAction === 'edit') startEditAircraft(btn.dataset.id);
        if (btn.dataset.acAction === 'delete') deleteAircraft(btn.dataset.id);
      });
    });

    // Selectores de avión (para crear ticket y filtrar manifiesto)
    const acSelect = document.getElementById('new-tkt-aircraft');
    acSelect.innerHTML = state.aircrafts
      .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.model)} (${escapeHtml(a.registration)})</option>`)
      .join('');

    const filterEl = document.getElementById('manifest-filter');
    const prevVal = filterEl.value;
    filterEl.innerHTML =
      '<option value="all">Todos los aviones</option>' +
      state.aircrafts
        .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.model)} (${escapeHtml(a.registration)})</option>`)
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
        : state.tickets.filter((t) => t.aircraftId === filterId);

    if (rows.length === 0) {
      listEl.innerHTML = '<div class="empty-state">No hay tickets registrados para este filtro.</div>';
      return;
    }

    listEl.innerHTML = rows
      .map((t) => {
        const ac = Store.getAircraftForTicket(state, t);
        const calc = t.calculation;
        const statusHtml = calc
          ? '<span class="status-pill ok">Guardado</span>'
          : '<span class="status-pill warning">Pendiente de pasajero</span>';

        const luggageSummary = calc
          ? `<span>Pasajero: <strong>${formatWeight(calc.passenger.weightKg)} · ${(calc.passenger.heightCm / 100).toFixed(2)} m</strong></span>
             <span>Maleta: <strong>${formatWeight(calc.luggage.allowedTotalKg)}</strong> (${calc.luggage.dimensions.heightCm}×${calc.luggage.dimensions.widthCm}×${calc.luggage.dimensions.depthCm} cm)</span>`
          : '<span style="color:var(--ink-muted);">El pasajero aún no ha ingresado su peso y estatura.</span>';

        return `
          <div class="manifest-row">
            <div class="mr-top">
              <div>
                <div class="mr-title">${escapeHtml(t.ticketCode)} · ${escapeHtml(t.passengerName)} (Asiento ${escapeHtml(t.seat)})</div>
                <div class="mr-meta">${escapeHtml(t.route)} · ${escapeHtml(t.flightDate)} ${escapeHtml(t.flightTime)} · ${escapeHtml(ac ? `${ac.model} (${ac.registration})` : 'Avión no disponible')}</div>
              </div>
              ${statusHtml}
            </div>

            <div class="mr-luggage-bar">${luggageSummary}</div>

            <div class="fc-actions">
              <button class="btn btn-ghost btn-sm" data-tkt-open="${escapeHtml(t.ticketCode)}">Abrir en Portal Pasajero</button>
              ${calc ? `<button class="btn btn-primary btn-sm" data-tkt-pdf="${escapeHtml(t.id)}">Descargar PDF</button>` : ''}
              <button class="btn btn-danger-ghost" data-tkt-del="${escapeHtml(t.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-tkt-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.tktOpen;
        switchView('passenger');
        document.getElementById('ticket-code-input').value = code;
        lookupTicketByCode(code);
      });
    });

    listEl.querySelectorAll('[data-tkt-pdf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tickets.find((x) => x.id === btn.dataset.tktPdf);
        const ac = Store.getAircraftForTicket(state, t);
        if (t && t.calculation && ac) {
          Pdf.downloadLuggagePdf({ ticket: t, aircraft: ac });
          showToast(`Descargando Maleta_${t.ticketCode}.pdf...`);
        }
      });
    });

    listEl.querySelectorAll('[data-tkt-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tktDel;
        state.tickets = state.tickets.filter((x) => x.id !== id);
        if (activeTicketId === id) {
          activeTicketId = null;
          document.getElementById('ticket-workspace').classList.add('hidden');
        }
        Store.saveState(state);
        renderAirlineDashboard();
        showToast('Ticket eliminado.');
      });
    });
  }

  // ===== Listeners =====
  function bindEvents() {
    document.querySelectorAll('.nav-pill').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.querySelectorAll('.sub-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchAirlineSubtab(btn.dataset.subtab));
    });

    // Búsqueda por código de ticket
    document.getElementById('ticket-lookup-form').addEventListener('submit', (e) => {
      e.preventDefault();
      lookupTicketByCode(document.getElementById('ticket-code-input').value);
    });

    // Sliders peso y estatura
    const wInput = document.getElementById('calc-weight');
    const wRange = document.getElementById('calc-weight-range');
    const hInput = document.getElementById('calc-height');
    const hRange = document.getElementById('calc-height-range');

    wRange.addEventListener('input', () => { wInput.value = wRange.value; });
    wInput.addEventListener('input', () => {
      const v = Number(wInput.value);
      if (Number.isFinite(v)) wRange.value = Math.min(150, Math.max(25, v));
    });

    hRange.addEventListener('input', () => {
      hInput.value = hRange.value;
      updateHeightMetersBadge();
    });
    hInput.addEventListener('input', () => {
      const v = Number(hInput.value);
      if (Number.isFinite(v)) hRange.value = Math.min(210, Math.max(110, v));
      updateHeightMetersBadge();
    });

    document.getElementById('luggage-calc-form').addEventListener('submit', handleSaveLuggage);
    document.getElementById('btn-download-pdf').addEventListener('click', handleDownloadCurrentPdf);

    // Panel Aerolínea
    document.getElementById('ac-preset').addEventListener('change', (e) => {
      const p = Store.AIRCRAFT_PRESETS.find((x) => x.id === e.target.value);
      if (p) {
        document.getElementById('ac-model').value = p.model;
        document.getElementById('ac-category').value = p.category;
        document.getElementById('ac-max-weight').value = p.defaultMaxPayloadKg;
        document.getElementById('ac-capacity').value = p.defaultCapacity;
        if (!document.getElementById('ac-reg').value.trim()) {
          document.getElementById('ac-reg').value = 'HK-' + Math.floor(4000 + Math.random() * 5000);
        }
        updateAircraftQuotaPreview();
      }
    });

    ['ac-max-weight', 'ac-capacity'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateAircraftQuotaPreview);
    });

    document.getElementById('aircraft-form').addEventListener('submit', handleSaveAircraft);
    document.getElementById('btn-cancel-edit').addEventListener('click', resetAircraftForm);
    document.getElementById('create-ticket-form').addEventListener('submit', handleCreateTicketCode);
    document.getElementById('manifest-filter').addEventListener('change', renderManifestList);

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state = Store.createDefaultState();
      Store.saveState(state);
      activeTicketId = null;
      document.getElementById('ticket-workspace').classList.add('hidden');
      document.getElementById('ticket-code-input').value = '';
      resetAircraftForm();
      renderAirlineDashboard();
      renderSampleCodeChips();
      showToast('Datos de demostración restaurados.');
    });
  }

  function init() {
    populateAircraftPresets();
    bindEvents();
    updateAircraftQuotaPreview();
    updateHeightMetersBadge();
    renderSampleCodeChips();
  }

  document.addEventListener('DOMContentLoaded', init);
})();

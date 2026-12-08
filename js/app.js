/**
 * AeroPeso — Controlador del flujo post-compra (3 pasos) y gestión de flota de aviones.
 */
(function () {
  'use strict';

  const Calc = window.AeroCalculator;
  const Store = window.AeroStore;

  let state = Store.loadState();
  let currentStep = 1;
  let activeTicket = null;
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
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
  }

  function formatWeight(kg) {
    const r = Math.round(kg * 10) / 10;
    return Number.isInteger(r) ? `${r} kg` : `${r.toFixed(1)} kg`;
  }

  function getSelectedAircraft() {
    let ac = state.aircrafts.find((a) => a.id === state.selectedAircraftId);
    if (!ac && state.aircrafts.length > 0) {
      ac = state.aircrafts[0];
      state.selectedAircraftId = ac.id;
    }
    return ac || null;
  }

  // ===== Cambio de portal (Pasajero / Aerolínea) =====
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
      renderStep1AircraftPicker();
      updateTicketPreview();
    }
  }

  // ===== Control del Stepper de 3 pasos (Portal Pasajero) =====
  function goToStep(stepNumber) {
    currentStep = stepNumber;

    [1, 2, 3].forEach((n) => {
      const panel = document.getElementById(`pax-step-${n}`);
      const item = document.getElementById(`stepper-${n}`);
      panel.classList.toggle('active', n === stepNumber);

      item.classList.remove('active', 'completed');
      if (n < stepNumber) {
        item.classList.add('completed');
      } else if (n === stepNumber) {
        item.classList.add('active');
      }
    });

    document.getElementById('step-line-1').classList.toggle('done', stepNumber > 1);
    document.getElementById('step-line-2').classList.toggle('done', stepNumber > 2);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ===== PASO 1: Compra de Ticket =====
  function populateDestinations() {
    const select = document.getElementById('buy-route');
    select.innerHTML = Store.DESTINATIONS.map(
      (route) => `<option value="${escapeHtml(route)}">${escapeHtml(route)}</option>`
    ).join('');
  }

  function renderStep1AircraftPicker() {
    const listEl = document.getElementById('buy-aircraft-list');
    const selected = getSelectedAircraft();

    if (state.aircrafts.length === 0) {
      listEl.innerHTML =
        '<div class="empty-state">No hay aviones configurados. Agrega uno en el Panel Aerolínea.</div>';
      return;
    }

    listEl.innerHTML = state.aircrafts
      .map((ac) => {
        const stats = Store.getAircraftStats(ac, state.tickets);
        const isSel = selected && selected.id === ac.id;
        return `
          <div class="ac-option ${isSel ? 'selected' : ''}" data-ac-id="${escapeHtml(ac.id)}" role="button" tabindex="0" aria-pressed="${isSel}">
            <div>
              <div class="ac-opt-title">${escapeHtml(ac.model)} <span style="color:var(--ink-muted); font-weight:500;">· ${escapeHtml(ac.registration)}</span></div>
              <div class="ac-opt-sub">${escapeHtml(ac.category || 'Comercial')} · ${ac.passengerCapacity} pasajeros (${stats.remainingSeats} asientos libres)</div>
            </div>
            <div class="ac-opt-quota">
              <strong>${formatWeight(stats.quota.perPassengerQuotaKg)}</strong>
              <span>cupo / persona</span>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.ac-option').forEach((card) => {
      const choose = () => {
        state.selectedAircraftId = card.dataset.acId;
        Store.saveState(state);
        renderStep1AircraftPicker();
        updateTicketPreview();
      };
      card.addEventListener('click', choose);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose();
        }
      });
    });
  }

  function updateTicketPreview() {
    const ac = getSelectedAircraft();
    const name = document.getElementById('buy-name').value.trim();
    const route = document.getElementById('buy-route').value;

    document.getElementById('preview-name').textContent = name || 'Por definir';
    document.getElementById('preview-route').textContent = route || '—';

    if (ac) {
      const stats = Store.getAircraftStats(ac, state.tickets);
      document.getElementById('preview-aircraft').textContent = `${ac.model} (${ac.registration})`;
      document.getElementById('preview-capacity').textContent = `${ac.passengerCapacity} pasajeros`;
      document.getElementById('preview-quota').textContent = `${formatWeight(stats.quota.perPassengerQuotaKg)} / persona`;
    }
  }

  function handleConfirmPurchase(e) {
    e.preventDefault();
    const errEl = document.getElementById('buy-error');
    const name = document.getElementById('buy-name').value.trim();
    const route = document.getElementById('buy-route').value;
    const ac = getSelectedAircraft();

    if (!name) {
      errEl.textContent = 'Por favor ingresa el nombre del pasajero para emitir el ticket.';
      errEl.classList.remove('hidden');
      document.getElementById('buy-name').focus();
      return;
    }

    if (!ac) {
      errEl.textContent = 'No hay ningún avión disponible. Configura uno en el Panel Aerolínea.';
      errEl.classList.remove('hidden');
      return;
    }

    const stats = Store.getAircraftStats(ac, state.tickets);
    if (stats.remainingSeats <= 0) {
      errEl.textContent = `El avión ${ac.model} (${ac.registration}) ya alcanzó su capacidad de ${ac.passengerCapacity} pasajeros.`;
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    const seat = Store.generateSeat(stats.bookedSeats);
    activeTicket = Store.createPendingTicket(ac, { passengerName: name, route, seat });

    renderStep2Banner(activeTicket);
    goToStep(2);
    showToast(`Ticket ${activeTicket.ticketCode} confirmado. Ahora calcula tu maleta.`);
  }

  // ===== PASO 2: Ingreso de Estatura y Peso (Post-compra) =====
  function renderStep2Banner(ticket) {
    const banner = document.getElementById('step2-ticket-banner');
    banner.innerHTML = `
      <div class="cs-left">
        <div class="cs-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3">
            <path d="M20 6 9 17l-5-5"/>
          </svg>
        </div>
        <div>
          <div class="cs-title">Ticket confirmado · ${escapeHtml(ticket.ticketCode)} (Asiento ${escapeHtml(ticket.seat)})</div>
          <div class="cs-sub">${escapeHtml(ticket.passengerName)} · ${escapeHtml(ticket.route)} · ${escapeHtml(ticket.aircraftModel)} (${escapeHtml(ticket.aircraftRegistration)})</div>
        </div>
      </div>
      <div class="cs-quota">Cupo del avión: ${formatWeight(ticket.quota.perPassengerQuotaKg)} / persona</div>
    `;
  }

  function updateHeightMetersBadge() {
    const cm = Number(document.getElementById('calc-height').value);
    const badge = document.getElementById('calc-height-meters');
    if (Number.isFinite(cm) && cm > 0) {
      badge.textContent = `${(cm / 100).toFixed(2)} m`;
    } else {
      badge.textContent = '—';
    }
  }

  function handleCalculateLuggage(e) {
    e.preventDefault();
    const errEl = document.getElementById('calc-error');

    if (!activeTicket) {
      goToStep(1);
      return;
    }

    const ac = state.aircrafts.find((a) => a.id === activeTicket.aircraftId) || getSelectedAircraft();
    const weight = Number(document.getElementById('calc-weight').value);
    const height = Number(document.getElementById('calc-height').value);

    try {
      const completed = Store.attachLuggageCalculation(activeTicket, ac, {
        passengerWeightKg: weight,
        passengerHeightCm: height,
      });

      activeTicket = completed;

      // Guardar o actualizar el ticket en el manifiesto persistente
      const existingIdx = state.tickets.findIndex((t) => t.id === completed.id);
      if (existingIdx !== -1) {
        state.tickets[existingIdx] = completed;
      } else {
        state.tickets.unshift(completed);
      }
      Store.saveState(state);

      errEl.classList.add('hidden');
      renderStep3Result(completed);
      goToStep(3);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  }

  // ===== PASO 3: Certificado de Equipaje Autorizado =====
  function renderSuitcaseSvg(result) {
    const container = document.getElementById('suitcase-svg-container');
    const { luggage } = result;
    const dims = luggage.dimensions;

    if (luggage.allowedTotalKg <= 0 || dims.heightCm <= 0) {
      container.innerHTML = `
        <svg viewBox="0 0 320 190" role="img" aria-label="Sin cupo de maleta incluida">
          <rect x="26" y="42" width="268" height="104" rx="14" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="6,4"/>
          <text x="160" y="88" text-anchor="middle" fill="#991b1b" font-size="14" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Sin cupo libre para maleta</text>
          <text x="160" y="112" text-anchor="middle" fill="#b91c1c" font-size="12" font-family="Inter, Segoe UI, sans-serif">Excedente de ${formatWeight(luggage.excessWeightKg)} sobre el cupo</text>
        </svg>
      `;
      return;
    }

    const scale = 1.5;
    const bagH = Math.round(Math.min(126, Math.max(58, dims.heightCm * scale)));
    const bagW = Math.round(Math.min(92, Math.max(50, dims.widthCm * scale)));
    const depthPx = Math.round(Math.min(30, Math.max(15, dims.depthCm * 0.78)));

    const baseY = 170;
    const bagX = Math.round(145 - (bagW + depthPx) / 2);
    const bagY = baseY - bagH;
    const accent = luggage.tier.color || '#1d4ed8';

    container.innerHTML = `
      <svg viewBox="0 0 340 215" role="img" aria-label="Maleta de ${dims.heightCm} cm alto por ${dims.widthCm} cm ancho por ${dims.depthCm} cm fondo">
        <defs>
          <linearGradient id="bagFrontGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#0f172a" stop-opacity="0.88"/>
          </linearGradient>
        </defs>

        <!-- Sombra realista -->
        <ellipse cx="${bagX + (bagW + depthPx) / 2}" cy="${baseY + 7}" rx="${bagW * 0.68}" ry="7" fill="#94a3b8" opacity="0.32"/>

        <!-- Asa telescópica metálica -->
        <path d="M ${bagX + bagW * 0.34} ${bagY} L ${bagX + bagW * 0.34} ${bagY - 22} L ${bagX + bagW * 0.66} ${bagY - 22} L ${bagX + bagW * 0.66} ${bagY}"
              fill="none" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
        <line x1="${bagX + bagW * 0.28}" y1="${bagY - 22}" x2="${bagX + bagW * 0.72}" y2="${bagY - 22}"
              stroke="#0f172a" stroke-width="5.5" stroke-linecap="round"/>

        <!-- Lateral 3D (Fondo) -->
        <polygon points="${bagX + bagW},${bagY} ${bagX + bagW + depthPx},${bagY - 10} ${bagX + bagW + depthPx},${baseY - 12} ${bagX + bagW},${baseY - 2}"
                 fill="${accent}" fill-opacity="0.72" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Tapa superior 3D -->
        <polygon points="${bagX},${bagY} ${bagX + depthPx},${bagY - 10} ${bagX + bagW + depthPx},${bagY - 10} ${bagX + bagW},${bagY}"
                 fill="${accent}" fill-opacity="0.45" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>

        <!-- Cuerpo frontal -->
        <rect x="${bagX}" y="${bagY}" width="${bagW}" height="${bagH - 2}" rx="9" fill="url(#bagFrontGrad)" stroke="#0f172a" stroke-width="1.5"/>

        <!-- Líneas arquitectónicas de maleta rígida -->
        <line x1="${bagX + 11}" y1="${bagY + 14}" x2="${bagX + 11}" y2="${baseY - 14}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="${bagX + bagW - 11}" y1="${bagY + 14}" x2="${bagX + bagW - 11}" y2="${baseY - 14}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2.5" stroke-linecap="round"/>

        <!-- Etiqueta central de peso -->
        <rect x="${bagX + bagW / 2 - 28}" y="${bagY + bagH / 2 - 13}" width="56" height="26" rx="7" fill="#ffffff" fill-opacity="0.96"/>
        <text x="${bagX + bagW / 2}" y="${bagY + bagH / 2 + 4}" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${formatWeight(luggage.mainBagMaxKg)}</text>

        <!-- Ruedas 360 -->
        <circle cx="${bagX + 11}" cy="${baseY + 1}" r="4.2" fill="#0f172a"/>
        <circle cx="${bagX + bagW - 11}" cy="${baseY + 1}" r="4.2" fill="#0f172a"/>

        <!-- Cota: ALTO -->
        <g stroke="#334155" stroke-width="1.2">
          <line x1="${bagX + bagW + depthPx + 14}" y1="${bagY}" x2="${bagX + bagW + depthPx + 14}" y2="${baseY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${bagY}" x2="${bagX + bagW + depthPx + 18}" y2="${bagY}"/>
          <line x1="${bagX + bagW + depthPx + 10}" y1="${baseY}" x2="${bagX + bagW + depthPx + 18}" y2="${baseY}"/>
        </g>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 - 1}" fill="#0f172a" font-size="12.5" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${dims.heightCm} cm</text>
        <text x="${bagX + bagW + depthPx + 24}" y="${(bagY + baseY) / 2 + 14}" fill="#64748b" font-size="10.5" font-weight="600" font-family="Inter, Segoe UI, sans-serif">Alto</text>

        <!-- Cota: ANCHO -->
        <g stroke="#334155" stroke-width="1.2">
          <line x1="${bagX}" y1="${baseY + 18}" x2="${bagX + bagW}" y2="${baseY + 18}"/>
          <line x1="${bagX}" y1="${baseY + 14}" x2="${bagX}" y2="${baseY + 22}"/>
          <line x1="${bagX + bagW}" y1="${baseY + 14}" x2="${bagX + bagW}" y2="${baseY + 22}"/>
        </g>
        <text x="${bagX + bagW / 2}" y="${baseY + 35}" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Ancho: ${dims.widthCm} cm</text>

        <!-- Cota: FONDO -->
        <text x="${bagX + bagW + depthPx + 6}" y="${bagY - 14}" fill="#0f172a" font-size="11.5" font-weight="700" font-family="Inter, Segoe UI, sans-serif">Fondo: ${dims.depthCm} cm</text>
      </svg>
    `;
  }

  function renderStep3Result(ticket) {
    const res = ticket.calculation;
    const { quota, passenger, luggage, status } = res;
    const dims = luggage.dimensions;

    // Franja del ticket
    document.getElementById('step3-ticket-strip').innerHTML = `
      <div class="tss-item"><span>Ticket</span><strong>${escapeHtml(ticket.ticketCode)}</strong></div>
      <div class="tss-item"><span>Pasajero</span><strong>${escapeHtml(ticket.passengerName)}</strong></div>
      <div class="tss-item"><span>Trayecto</span><strong>${escapeHtml(ticket.route)}</strong></div>
      <div class="tss-item"><span>Avión asignado</span><strong>${escapeHtml(ticket.aircraftModel)} (${escapeHtml(ticket.aircraftRegistration)})</strong></div>
      <div class="tss-item"><span>Asiento</span><strong>${escapeHtml(ticket.seat)}</strong></div>
    `;

    const badge = document.getElementById('res-status-badge');
    const headline = document.getElementById('res-headline');
    const subline = document.getElementById('res-subline');
    const weightMain = document.getElementById('res-weight-main');
    const weightNote = document.getElementById('res-weight-note');
    const dimsMain = document.getElementById('res-dims');
    const dimsNote = document.getElementById('res-dims-note');
    const volMain = document.getElementById('res-volume');
    const placeEl = document.getElementById('res-placement');
    const secondEl = document.getElementById('res-second-piece');

    document.getElementById('res-pax-ref').textContent =
      `Pasajero: ${(passenger.heightCm / 100).toFixed(2)} m · ${formatWeight(passenger.weightKg)}`;

    if (status === 'exceeded') {
      badge.textContent = 'Cupo Excedido';
      badge.className = 'status-pill exceeded';
      headline.textContent = `Sin cupo libre de equipaje (+${formatWeight(luggage.excessWeightKg)})`;
      subline.textContent = `Tu peso corporal (${formatWeight(passenger.weightKg)}) supera el cupo por persona de este avión (${formatWeight(quota.perPassengerQuotaKg)}). Consulta en mostrador para gestionar equipaje adicional.`;
      weightMain.textContent = '0 kg';
      weightNote.textContent = 'Sin peso incluido en el cupo base';
      dimsMain.textContent = 'No aplica';
      dimsNote.textContent = 'Solo artículos personales pequeños';
      volMain.textContent = '0 litros';
      placeEl.textContent = 'Sujeto a validación en mostrador';
      secondEl.classList.add('hidden');
    } else if (status === 'warning') {
      badge.textContent = 'Cupo Reducido';
      badge.className = 'status-pill warning';
      headline.textContent = `Artículo Personal — Hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      subline.textContent = 'Tu peso disponible permite llevar una mochila o bolso compacto que se ubica debajo del asiento.';
      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightNote.textContent = `Aprox. ${formatWeight(luggage.netContentsKg)} útiles descontando el bolso vacío`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsNote.textContent = `${dims.linearCm} cm lineales (máx. ${dims.maxLinearCm} cm)`;
      volMain.textContent = `${dims.volumeLiters} litros`;
      placeEl.textContent = 'Cabina (bajo el asiento)';
      secondEl.classList.add('hidden');
    } else {
      badge.textContent = 'Equipaje Autorizado';
      badge.className = 'status-pill ok';
      headline.textContent = `${luggage.tier.name} — Hasta ${formatWeight(luggage.mainBagMaxKg)}`;
      subline.textContent = `Especificaciones calculadas según la capacidad del ${ticket.aircraftModel} y ajustadas ergonómicamente a tu estatura de ${(passenger.heightCm / 100).toFixed(2)} m.`;
      weightMain.textContent = formatWeight(luggage.mainBagMaxKg);
      weightNote.textContent = `Aprox. ${formatWeight(luggage.netContentsKg)} útiles de contenido`;
      dimsMain.textContent = `${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm`;
      dimsNote.textContent = `${dims.linearCm} / ${dims.maxLinearCm} cm lineales estándar IATA`;
      volMain.textContent = `${dims.volumeLiters} litros`;
      placeEl.textContent = luggage.tier.placement;

      if (luggage.splitIntoTwoPieces && luggage.secondaryBag) {
        const s = luggage.secondaryBag;
        secondEl.innerHTML = `
          <strong>Cupo total disponible: ${formatWeight(luggage.allowedTotalKg)}</strong> — Por normativa de seguridad aeroportuaria (máximo 32 kg por pieza), tu cupo se divide en una <strong>maleta principal de 32 kg</strong> más una <strong>segunda pieza de hasta ${formatWeight(s.maxWeightKg)}</strong> (${s.dimensions.heightCm} × ${s.dimensions.widthCm} × ${s.dimensions.depthCm} cm).
        `;
        secondEl.classList.remove('hidden');
      } else {
        secondEl.classList.add('hidden');
      }
    }

    document.getElementById('formula-step-1').textContent =
      `1. Cupo del avión por pasajero: ${quota.effectivePayloadKg.toLocaleString('es-ES')} kg ÷ ${quota.passengerCapacity} pasajeros = ${formatWeight(quota.perPassengerQuotaKg)} por persona.`;
    document.getElementById('formula-step-2').textContent =
      `2. Peso libre para maleta: ${formatWeight(quota.perPassengerQuotaKg)} − ${formatWeight(passenger.weightKg)} (peso pasajero) = ${luggage.allowedTotalKg > 0 ? formatWeight(luggage.allowedTotalKg) : '0 kg'}.`;
    document.getElementById('formula-step-3').textContent =
      luggage.allowedTotalKg > 0
        ? `3. Geometría ajustada a estatura (${(passenger.heightCm / 100).toFixed(2)} m): ${dims.heightCm} cm alto × ${dims.widthCm} cm ancho × ${dims.depthCm} cm fondo (${dims.volumeLiters} L).`
        : '3. Sin margen disponible dentro de la asignación equitativa del avión.';

    renderSuitcaseSvg(res);
  }

  // ===== PANEL AEROLÍNEA: GESTIÓN DE FLOTA (AVIONES) =====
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
      errEl.textContent = 'Completa el modelo del avión y su matrícula / identificador.';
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
      const newAc = {
        id: 'ac-' + Date.now().toString(36),
        model,
        registration,
        category,
        maxPayloadKg,
        passengerCapacity,
      };
      state.aircrafts.unshift(newAc);
      state.selectedAircraftId = newAc.id;
      showToast(`Avión ${model} (${registration}) agregado a la flota.`);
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
      showToast('Debe permanecer al menos un avión configurado en la flota.');
      return;
    }
    const target = state.aircrafts.find((a) => a.id === acId);
    state.aircrafts = state.aircrafts.filter((a) => a.id !== acId);
    state.tickets = state.tickets.filter((t) => t.aircraftId !== acId);
    if (state.selectedAircraftId === acId) {
      state.selectedAircraftId = state.aircrafts[0].id;
    }
    Store.saveState(state);
    renderAirlineDashboard();
    if (target) showToast(`Avión ${target.model} eliminado.`);
  }

  function renderAirlineDashboard() {
    // KPIs de flota
    const totalSeats = state.aircrafts.reduce((s, a) => s + a.passengerCapacity, 0);
    document.getElementById('kpi-aircraft-count').textContent = String(state.aircrafts.length);
    document.getElementById('kpi-total-seats').textContent = `${totalSeats.toLocaleString('es-ES')} pax`;
    document.getElementById('kpi-tickets-count').textContent = String(state.tickets.length);

    // Lista de aviones
    const listEl = document.getElementById('airline-aircraft-list');
    listEl.innerHTML = state.aircrafts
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
                <span>Ocupación registrada</span>
                <strong>${stats.bookedSeats} / ${ac.passengerCapacity} (${stats.loadPercent}%)</strong>
              </div>
            </div>

            <div class="fc-actions">
              <button class="btn btn-ghost btn-sm" data-ac-action="simulate" data-id="${escapeHtml(ac.id)}">Simular compra en este avión</button>
              <button class="btn btn-ghost btn-sm" data-ac-action="edit" data-id="${escapeHtml(ac.id)}">Editar</button>
              <button class="btn btn-danger-ghost" data-ac-action="delete" data-id="${escapeHtml(ac.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-ac-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.acAction === 'simulate') {
          state.selectedAircraftId = id;
          Store.saveState(state);
          activeTicket = null;
          switchView('passenger');
          goToStep(1);
        } else if (btn.dataset.acAction === 'edit') {
          startEditAircraft(id);
        } else if (btn.dataset.acAction === 'delete') {
          deleteAircraft(id);
        }
      });
    });

    // Filtro del manifiesto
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
      listEl.innerHTML = '<div class="empty-state">No hay tickets registrados para esta selección.</div>';
      return;
    }

    listEl.innerHTML = rows
      .map((t) => {
        const calc = t.calculation;
        const bagSummary = calc
          ? calc.luggage.allowedTotalKg > 0
            ? `Maleta: ${formatWeight(calc.luggage.allowedTotalKg)} · ${calc.luggage.dimensions.heightCm}×${calc.luggage.dimensions.widthCm}×${calc.luggage.dimensions.depthCm} cm`
            : 'Sin cupo de maleta incluida'
          : 'Pendiente de cálculo';

        return `
          <div class="manifest-row">
            <div class="mr-info">
              <strong>${escapeHtml(t.passengerName)} · ${escapeHtml(t.ticketCode)} (Asiento ${escapeHtml(t.seat)})</strong>
              <span>${escapeHtml(t.aircraftModel)} (${escapeHtml(t.aircraftRegistration)}) · ${escapeHtml(t.route)}</span>
              <span style="color:var(--primary); font-weight:600;">${escapeHtml(bagSummary)}</span>
            </div>
            <div class="fc-actions">
              <button class="btn btn-ghost btn-sm" data-tkt-view="${escapeHtml(t.id)}">Ver detalle</button>
              <button class="btn btn-danger-ghost" data-tkt-del="${escapeHtml(t.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-tkt-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tickets.find((x) => x.id === btn.dataset.tktView);
        if (t) openTicketDetailModal(t);
      });
    });

    listEl.querySelectorAll('[data-tkt-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tktDel;
        state.tickets = state.tickets.filter((x) => x.id !== id);
        Store.saveState(state);
        renderAirlineDashboard();
        showToast('Ticket eliminado del registro.');
      });
    });
  }

  function openTicketDetailModal(ticket) {
    const calc = ticket.calculation;
    const dims = calc ? calc.luggage.dimensions : null;
    const bagLine =
      calc && calc.luggage.allowedTotalKg > 0
        ? `${formatWeight(calc.luggage.allowedTotalKg)} — ${dims.heightCm} × ${dims.widthCm} × ${dims.depthCm} cm (${dims.volumeLiters} L)`
        : 'Sin maleta incluida';

    document.getElementById('modal-ticket-body').innerHTML = `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; font-size:0.9rem;">
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Código Ticket</span><strong>${escapeHtml(ticket.ticketCode)}</strong></div>
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Asiento</span><strong>${escapeHtml(ticket.seat)}</strong></div>
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Pasajero</span><strong>${escapeHtml(ticket.passengerName)}</strong></div>
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Trayecto</span><strong>${escapeHtml(ticket.route)}</strong></div>
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Avión</span><strong>${escapeHtml(ticket.aircraftModel)} (${escapeHtml(ticket.aircraftRegistration)})</strong></div>
        <div><span style="display:block;font-size:0.75rem;color:var(--ink-muted);">Peso / Estatura</span><strong>${calc ? `${formatWeight(calc.passenger.weightKg)} · ${(calc.passenger.heightCm / 100).toFixed(2)} m` : '—'}</strong></div>
      </div>
      <div style="margin-top:16px; padding:14px; background:var(--primary-soft); border:1px solid #bfdbfe; border-radius:10px;">
        <span style="display:block;font-size:0.75rem;font-weight:700;color:var(--primary);text-transform:uppercase;">Maleta autorizada</span>
        <strong style="font-size:1rem;color:var(--navy);">${escapeHtml(bagLine)}</strong>
      </div>
    `;
    document.getElementById('ticket-modal').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('ticket-modal').classList.add('hidden');
  }

  // ===== Listeners =====
  function bindEvents() {
    document.querySelectorAll('.nav-pill').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Step 1
    document.getElementById('buy-name').addEventListener('input', updateTicketPreview);
    document.getElementById('buy-route').addEventListener('change', updateTicketPreview);
    document.getElementById('ticket-purchase-form').addEventListener('submit', handleConfirmPurchase);

    // Step 2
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

    document.getElementById('luggage-calc-form').addEventListener('submit', handleCalculateLuggage);
    document.getElementById('btn-back-step1').addEventListener('click', () => goToStep(1));

    // Step 3
    document.getElementById('btn-edit-biometrics').addEventListener('click', () => goToStep(2));
    document.getElementById('btn-new-purchase').addEventListener('click', () => {
      activeTicket = null;
      document.getElementById('buy-name').value = '';
      renderStep1AircraftPicker();
      updateTicketPreview();
      goToStep(1);
    });
    document.getElementById('btn-print-pass').addEventListener('click', () => window.print());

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
    document.getElementById('manifest-filter').addEventListener('change', renderManifestList);

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state = Store.createDefaultState();
      Store.saveState(state);
      activeTicket = null;
      resetAircraftForm();
      renderAirlineDashboard();
      renderStep1AircraftPicker();
      updateTicketPreview();
      showToast('Flota de demostración restaurada.');
    });

    // Modal
    document.getElementById('btn-close-modal').addEventListener('click', closeModal);
    document.getElementById('btn-close-modal-2').addEventListener('click', closeModal);
    document.getElementById('ticket-modal').addEventListener('click', (e) => {
      if (e.target.id === 'ticket-modal') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });
  }

  function init() {
    populateDestinations();
    populateAircraftPresets();
    bindEvents();
    updateAircraftQuotaPreview();
    updateHeightMetersBadge();
    renderStep1AircraftPicker();
    updateTicketPreview();
    goToStep(1);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

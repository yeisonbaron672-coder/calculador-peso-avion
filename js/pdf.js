/**
 * AeroPeso — Generador nativo de PDF 1.4 sin dependencias externas.
 * Crea un archivo .pdf descargable con el certificado oficial del peso y medidas de la maleta.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AeroPdf = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Codifica texto a secuencias octales seguras para WinAnsiEncoding (PDF 1.4 Helvetica)
   * soportando correctamente tildes españolas (á, é, í, ó, ú, ñ, ü, ×, → -> ->).
   */
  function pdfEscape(input) {
    const normalized = String(input ?? '')
      .replace(/→/g, '->')
      .replace(/×/g, 'x')
      .replace(/−/g, '-')
      .replace(/÷/g, '/')
      .replace(/—/g, '-')
      .replace(/–/g, '-')
      .replace(/•/g, '-');

    let out = '';
    for (let i = 0; i < normalized.length; i++) {
      const code = normalized.charCodeAt(i);
      if (code === 0x5c) {
        out += '\\\\';
      } else if (code === 0x28) {
        out += '\\(';
      } else if (code === 0x29) {
        out += '\\)';
      } else if (code >= 32 && code <= 126) {
        out += normalized[i];
      } else if (code >= 160 && code <= 255) {
        out += '\\' + code.toString(8).padStart(3, '0');
      } else {
        out += ' ';
      }
    }
    return out;
  }

  function formatWeight(kg) {
    const r = Math.round(kg * 10) / 10;
    return Number.isInteger(r) ? `${r} kg` : `${r.toFixed(1)} kg`;
  }

  function wrapLines(text, maxChars) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ' ' + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * Genera el contenido binario (Uint8Array) de un PDF tamaño Carta (612 x 792 pt).
   */
  function generateLuggagePdfBytes({ ticket, aircraft }) {
    if (!ticket || !ticket.calculation || !aircraft) {
      throw new Error('Se requiere un ticket con equipaje calculado para generar el PDF.');
    }

    const res = ticket.calculation;
    const { quota, passenger, luggage } = res;
    const dims = luggage.dimensions;
    const cmds = [];

    const drawRect = (x, y, w, h, fillRgb, strokeRgb) => {
      cmds.push('q');
      if (fillRgb) cmds.push(`${fillRgb} rg`);
      if (strokeRgb) cmds.push(`${strokeRgb} RG 1 w`);
      cmds.push(`${x} ${y} ${w} ${h} re ${fillRgb && strokeRgb ? 'B' : fillRgb ? 'f' : 'S'}`);
      cmds.push('Q');
    };

    const drawText = (x, y, text, { font = 'F1', size = 11, color = '0.06 0.09 0.16' } = {}) => {
      cmds.push('BT');
      cmds.push(`/${font} ${size} Tf`);
      cmds.push(`${color} rg`);
      cmds.push(`1 0 0 1 ${x} ${y} Tm`);
      cmds.push(`(${pdfEscape(text)}) Tj`);
      cmds.push('ET');
    };

    const drawLine = (x1, y1, x2, y2, rgb = '0.88 0.91 0.94') => {
      cmds.push('q');
      cmds.push(`${rgb} RG 0.8 w`);
      cmds.push(`${x1} ${y1} m ${x2} ${y2} l S`);
      cmds.push('Q');
    };

    // Encabezado azul marino corporativo
    drawRect(0, 682, 612, 110, '0.04 0.09 0.16', null);
    drawText(46, 752, 'AEROPESO', { font: 'F2', size: 22, color: '1 1 1' });
    drawText(46, 732, 'CERTIFICADO OFICIAL DE PESO Y MEDIDAS DE EQUIPAJE', {
      font: 'F1',
      size: 10,
      color: '0.58 0.77 0.99',
    });
    drawText(46, 706, `Codigo de Ticket: ${ticket.ticketCode}   |   Asiento: ${ticket.seat}`, {
      font: 'F2',
      size: 11.5,
      color: '1 1 1',
    });

    // Tarjeta 1: Datos del vuelo y aeronave
    drawRect(46, 548, 520, 112, '0.97 0.98 0.99', '0.84 0.88 0.92');
    drawText(64, 636, 'INFORMACION DEL TICKET Y AERONAVE', {
      font: 'F2',
      size: 9.5,
      color: '0.11 0.31 0.85',
    });

    drawText(64, 612, 'Pasajero', { font: 'F1', size: 8.5, color: '0.4 0.45 0.52' });
    drawText(64, 597, ticket.passengerName, { font: 'F2', size: 12 });

    drawText(310, 612, 'Ruta del vuelo', { font: 'F1', size: 8.5, color: '0.4 0.45 0.52' });
    drawText(310, 597, ticket.route, { font: 'F2', size: 12 });

    drawText(64, 574, 'Avion asignado', { font: 'F1', size: 8.5, color: '0.4 0.45 0.52' });
    drawText(64, 559, `${aircraft.model} (${aircraft.registration})`, { font: 'F2', size: 11 });

    drawText(310, 574, 'Fecha y hora de salida', { font: 'F1', size: 8.5, color: '0.4 0.45 0.52' });
    drawText(310, 559, `${ticket.flightDate} - ${ticket.flightTime}`, { font: 'F2', size: 11 });

    // Tarjeta 2: Especificacion principal de la maleta
    drawRect(46, 368, 520, 160, '0.94 0.97 1', '0.58 0.77 0.99');
    drawText(64, 504, 'ESPECIFICACION AUTORIZADA DE TU MALETA', {
      font: 'F2',
      size: 10,
      color: '0.11 0.31 0.85',
    });

    const statusHeadline =
      luggage.allowedTotalKg > 0
        ? `${luggage.tier.name} (${luggage.tier.placement})`
        : 'Sin cupo libre de maleta incluida';
    drawText(64, 480, statusHeadline, { font: 'F2', size: 15, color: '0.04 0.09 0.16' });

    // 3 bloques internos de resultados
    drawRect(64, 392, 152, 74, '1 1 1', '0.75 0.86 0.99');
    drawText(76, 446, 'PESO MAXIMO MALETA', { font: 'F2', size: 8, color: '0.4 0.45 0.52' });
    drawText(76, 422, formatWeight(luggage.mainBagMaxKg), {
      font: 'F2',
      size: 18,
      color: '0.11 0.31 0.85',
    });
    drawText(
      76,
      404,
      luggage.allowedTotalKg > 0 ? `Neto util aprox: ${formatWeight(luggage.netContentsKg)}` : 'Cupo excedido',
      { font: 'F1', size: 8, color: '0.4 0.45 0.52' }
    );

    drawRect(230, 392, 166, 74, '1 1 1', '0.75 0.86 0.99');
    drawText(242, 446, 'MEDIDAS (ALTO x ANCHO x FONDO)', { font: 'F2', size: 7.5, color: '0.4 0.45 0.52' });
    drawText(
      242,
      422,
      luggage.allowedTotalKg > 0 ? `${dims.heightCm} x ${dims.widthCm} x ${dims.depthCm} cm` : 'No aplica',
      { font: 'F2', size: 14.5, color: '0.04 0.09 0.16' }
    );
    drawText(
      242,
      404,
      luggage.allowedTotalKg > 0 ? `Suma lineal: ${dims.linearCm} / ${dims.maxLinearCm} cm` : 'Consultar en mostrador',
      { font: 'F1', size: 8, color: '0.4 0.45 0.52' }
    );

    drawRect(410, 392, 138, 74, '1 1 1', '0.75 0.86 0.99');
    drawText(422, 446, 'VOLUMEN ESTIMADO', { font: 'F2', size: 8, color: '0.4 0.45 0.52' });
    drawText(422, 422, `${dims.volumeLiters} Litros`, {
      font: 'F2',
      size: 16,
      color: '0.04 0.09 0.16',
    });
    drawText(422, 404, luggage.tier.shortName, { font: 'F1', size: 8, color: '0.4 0.45 0.52' });

    // Nota de segunda pieza si aplica (> 32 kg)
    let cursorY = 342;
    if (luggage.splitIntoTwoPieces && luggage.secondaryBag) {
      const s = luggage.secondaryBag;
      drawRect(46, cursorY - 38, 520, 48, '0.94 0.98 0.96', '0.65 0.89 0.78');
      drawText(64, cursorY - 8, `Cupo total permitido: ${formatWeight(luggage.allowedTotalKg)} (dividido por limite IATA de 32 kg/pieza)`, {
        font: 'F2',
        size: 9.5,
        color: '0.02 0.47 0.34',
      });
      drawText(
        64,
        cursorY - 24,
        `Segunda pieza adicional autorizada: hasta ${formatWeight(s.maxWeightKg)} (${s.dimensions.heightCm} x ${s.dimensions.widthCm} x ${s.dimensions.depthCm} cm).`,
        { font: 'F1', size: 9, color: '0.06 0.35 0.25' }
      );
      cursorY -= 60;
    }

    // Seccion 3: Datos del pasajero y desglose del calculo
    drawText(46, cursorY, 'DETALLE DEL CALCULO REGISTRADO EN LA AEROLINEA', {
      font: 'F2',
      size: 10,
      color: '0.04 0.09 0.16',
    });
    drawLine(46, cursorY - 6, 566, cursorY - 6);

    const detailRows = [
      `Datos ingresados por el pasajero: Peso ${formatWeight(passenger.weightKg)} | Estatura ${passenger.heightCm} cm (${(passenger.heightCm / 100).toFixed(2)} m)`,
      `Capacidad del avion (${aircraft.model}): ${aircraft.maxPayloadKg.toLocaleString('es-ES')} kg maximos / ${aircraft.passengerCapacity} pasajeros = ${formatWeight(quota.perPassengerQuotaKg)} por pasajero`,
      `Calculo de equipaje: ${formatWeight(quota.perPassengerQuotaKg)} (cupo) - ${formatWeight(passenger.weightKg)} (pasajero) = ${formatWeight(luggage.allowedTotalKg)} disponibles`,
    ];

    let y = cursorY - 26;
    detailRows.forEach((row) => {
      const wrapped = wrapLines(row, 84);
      wrapped.forEach((line) => {
        drawText(52, y, line, { font: 'F1', size: 9.5, color: '0.28 0.33 0.41' });
        y -= 15;
      });
      y -= 4;
    });

    // Pie de documento
    drawLine(46, 84, 566, 84);
    const fechaEmision = new Date(ticket.savedAt || Date.now()).toLocaleString('es-ES');
    drawText(46, 66, `Documento generado automaticamente por AeroPeso el ${fechaEmision}`, {
      font: 'F1',
      size: 8.5,
      color: '0.45 0.5 0.58',
    });
    drawText(46, 52, 'Presenta este comprobante junto con tu maleta en el aeropuerto.', {
      font: 'F1',
      size: 8.5,
      color: '0.45 0.5 0.58',
    });

    const streamContent = cmds.join('\n');

    // Construir objetos PDF 1.4 válidos con offsets exactos
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
      `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += obj;
    }

    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i <= objects.length; i++) {
      pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }

    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) {
      bytes[i] = pdf.charCodeAt(i) & 0xff;
    }
    return bytes;
  }

  function downloadLuggagePdf({ ticket, aircraft }) {
    const bytes = generateLuggagePdfBytes({ ticket, aircraft });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Maleta_${ticket.ticketCode}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return {
    generateLuggagePdfBytes,
    downloadLuggagePdf,
  };
});

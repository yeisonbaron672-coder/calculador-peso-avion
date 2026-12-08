/**
 * AeroPeso — Motor de cálculo de peso y medidas de equipaje por pasajero.
 * Compatible con navegador (window.AeroCalculator) y Node.js (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AeroCalculator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IATA_MAX_SINGLE_BAG_KG = 32;
  const REFERENCE_HEIGHT_CM = 170;

  const BAG_TIERS = {
    NONE: {
      id: 'none',
      name: 'Sin cupo de maleta incluida',
      shortName: 'Sin cupo',
      placement: 'Restringido',
      maxLinearCm: 0,
      tareKg: 0,
      color: '#dc2626',
      minWeightKg: -Infinity,
      maxWeightKg: 0,
      dimsRange: null,
    },
    PERSONAL: {
      id: 'personal',
      name: 'Artículo Personal (Bajo asiento)',
      shortName: 'Artículo Personal',
      placement: 'Cabina (bajo el asiento)',
      maxLinearCm: 92,
      tareKg: 0.8,
      color: '#d97706',
      minWeightKg: 0.1,
      maxWeightKg: 6.99,
      dimsRange: {
        height: [34, 42],
        width: [24, 30],
        depth: [15, 20],
      },
    },
    CABIN: {
      id: 'cabin',
      name: 'Maleta de Cabina (Carry-On)',
      shortName: 'Cabina / Carry-On',
      placement: 'Compartimento superior',
      maxLinearCm: 115,
      tareKg: 2.6,
      color: '#0284c7',
      minWeightKg: 7,
      maxWeightKg: 14.99,
      dimsRange: {
        height: [48, 55],
        width: [32, 40],
        depth: [20, 23],
      },
    },
    MEDIUM: {
      id: 'medium',
      name: 'Maleta Mediana de Bodega',
      shortName: 'Mediana (Bodega)',
      placement: 'Bodega del avión',
      maxLinearCm: 142,
      tareKg: 3.6,
      color: '#0d9488',
      minWeightKg: 15,
      maxWeightKg: 23.99,
      dimsRange: {
        height: [60, 68],
        width: [40, 46],
        depth: [24, 28],
      },
    },
    LARGE: {
      id: 'large',
      name: 'Maleta Grande de Bodega',
      shortName: 'Grande (Bodega)',
      placement: 'Bodega del avión',
      maxLinearCm: 158,
      tareKg: 4.4,
      color: '#2563eb',
      minWeightKg: 24,
      maxWeightKg: 32,
      dimsRange: {
        height: [70, 78],
        width: [46, 52],
        depth: [27, 30],
      },
    },
  };

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function round1(val) {
    return Math.round(val * 10) / 10;
  }

  function lerp(min, max, t) {
    return min + (max - min) * clamp(t, 0, 1);
  }

  /**
   * Calcula el cupo equitativo por pasajero a partir de los datos de la aerolínea.
   */
  function calculateFlightQuota({ maxPayloadKg, passengerCapacity, safetyReservePercent = 0 }) {
    const payload = Number(maxPayloadKg);
    const capacity = Number(passengerCapacity);
    const reservePct = clamp(Number(safetyReservePercent) || 0, 0, 30);

    if (!Number.isFinite(payload) || payload <= 0) {
      throw new Error('El peso máximo del avión debe ser mayor a 0 kg.');
    }
    if (!Number.isFinite(capacity) || capacity <= 0 || !Number.isInteger(capacity)) {
      throw new Error('La cantidad de pasajeros debe ser un número entero mayor a 0.');
    }

    const reservedKg = payload * (reservePct / 100);
    const effectivePayloadKg = payload - reservedKg;
    const perPassengerQuotaKg = effectivePayloadKg / capacity;

    return {
      maxPayloadKg: round1(payload),
      passengerCapacity: capacity,
      safetyReservePercent: round1(reservePct),
      reservedKg: round1(reservedKg),
      effectivePayloadKg: round1(effectivePayloadKg),
      perPassengerQuotaKg: round1(perPassengerQuotaKg),
      perPassengerQuotaExactKg: perPassengerQuotaKg,
    };
  }

  /**
   * Determina la categoría de equipaje según el peso disponible para la pieza principal.
   */
  function resolveTier(pieceWeightKg) {
    if (pieceWeightKg <= 0) return BAG_TIERS.NONE;
    if (pieceWeightKg < 7) return BAG_TIERS.PERSONAL;
    if (pieceWeightKg < 15) return BAG_TIERS.CABIN;
    if (pieceWeightKg < 24) return BAG_TIERS.MEDIUM;
    return BAG_TIERS.LARGE;
  }

  /**
   * Calcula dimensiones exactas (Alto x Ancho x Fondo en cm) y volumen en litros
   * combinando el peso permitido de la maleta y la estatura del pasajero.
   */
  function calculateSuitcaseDimensions(pieceWeightKg, passengerHeightCm, tier) {
    if (!tier || tier.id === 'none' || pieceWeightKg <= 0) {
      return {
        heightCm: 0,
        widthCm: 0,
        depthCm: 0,
        linearCm: 0,
        volumeLiters: 0,
        maxLinearCm: 0,
        handleHeightCm: 0,
        ergonomicNote: 'El peso corporal supera o iguala el cupo asignado por pasajero.',
      };
    }

    const range = tier.dimsRange;
    const weightSpan = Math.max(1, tier.maxWeightKg - Math.max(0, tier.minWeightKg));
    const weightProgress = clamp((pieceWeightKg - Math.max(0, tier.minWeightKg)) / weightSpan, 0, 1);

    // Estatura normalizada alrededor de 170 cm (130 cm -> 0, 170 cm -> 0.5, 210 cm -> 1)
    const heightNorm = clamp((passengerHeightCm - 130) / 80, 0, 1);

    // La altura de la maleta responde tanto al peso disponible (55%) como a la estatura del pasajero (45%),
    // mientras que el ancho/fondo compensan para mantener el volumen acorde al peso permitido.
    const heightT = clamp(weightProgress * 0.55 + heightNorm * 0.45, 0, 1);
    const widthT = clamp(weightProgress * 0.72 + (1 - heightNorm) * 0.28, 0, 1);
    const depthT = clamp(weightProgress * 0.78 + (1 - heightNorm) * 0.22, 0, 1);

    let heightCm = Math.round(lerp(range.height[0], range.height[1], heightT));
    let widthCm = Math.round(lerp(range.width[0], range.width[1], widthT));
    let depthCm = Math.round(lerp(range.depth[0], range.depth[1], depthT));

    // Garantizar que nunca supere el límite lineal IATA de la categoría
    let linearCm = heightCm + widthCm + depthCm;
    while (linearCm > tier.maxLinearCm) {
      if (heightCm > range.height[0]) {
        heightCm -= 1;
      } else if (widthCm > range.width[0]) {
        widthCm -= 1;
      } else if (depthCm > range.depth[0]) {
        depthCm -= 1;
      } else {
        break;
      }
      linearCm = heightCm + widthCm + depthCm;
    }

    // Volumen útil estimado (factor ~0.92 por esquinas redondeadas, ruedas y manija)
    const grossLiters = (heightCm * widthCm * depthCm) / 1000;
    const volumeLiters = Math.round(grossLiters * 0.92);

    // Altura ergonómica recomendada del asa telescópica (~53% de la estatura)
    const handleHeightCm = Math.round(clamp(passengerHeightCm * 0.53, 72, 108));

    let ergonomicNote = '';
    if (passengerHeightCm < 155) {
      ergonomicNote =
        'Perfil compacto en altura optimizado para menor esfuerzo de tracción y fácil elevación.';
    } else if (passengerHeightCm <= 182) {
      ergonomicNote =
        'Proporción estándar equilibrada entre capacidad volumétrica y maniobrabilidad.';
    } else {
      ergonomicNote =
        'Formato estilizado de mayor altura para prendas más largas y desplazamiento ergonómico sin encorvarse.';
    }

    return {
      heightCm,
      widthCm,
      depthCm,
      linearCm,
      volumeLiters,
      maxLinearCm: tier.maxLinearCm,
      handleHeightCm,
      ergonomicNote,
    };
  }

  /**
   * Cálculo completo de equipaje para un pasajero en un vuelo dado.
   */
  function calculatePassengerLuggage({
    maxPayloadKg,
    passengerCapacity,
    safetyReservePercent = 0,
    passengerWeightKg,
    passengerHeightCm,
  }) {
    const quota = calculateFlightQuota({
      maxPayloadKg,
      passengerCapacity,
      safetyReservePercent,
    });

    const weight = Number(passengerWeightKg);
    const height = Number(passengerHeightCm);

    if (!Number.isFinite(weight) || weight < 10 || weight > 300) {
      throw new Error('El peso del pasajero debe estar entre 10 kg y 300 kg.');
    }
    if (!Number.isFinite(height) || height < 60 || height > 240) {
      throw new Error('La estatura del pasajero debe estar entre 60 cm y 240 cm.');
    }

    const rawAvailableKg = quota.perPassengerQuotaExactKg - weight;
    const allowedTotalKg = rawAvailableKg > 0 ? round1(rawAvailableKg) : 0;
    const excessWeightKg = rawAvailableKg < 0 ? round1(Math.abs(rawAvailableKg)) : 0;

    // Normativa IATA de seguridad ocupacional: máximo 32 kg por pieza individual
    const splitIntoTwoPieces = allowedTotalKg > IATA_MAX_SINGLE_BAG_KG;
    const mainBagMaxKg = splitIntoTwoPieces ? IATA_MAX_SINGLE_BAG_KG : allowedTotalKg;
    const secondaryBagMaxKg = splitIntoTwoPieces
      ? round1(allowedTotalKg - IATA_MAX_SINGLE_BAG_KG)
      : 0;

    const tier = resolveTier(mainBagMaxKg);
    const dimensions = calculateSuitcaseDimensions(mainBagMaxKg, height, tier);

    // Si tiene peso restante para segunda pieza (> 32 kg en total), calcular también esa pieza
    let secondaryBag = null;
    if (splitIntoTwoPieces && secondaryBagMaxKg >= 0.5) {
      const secTier = resolveTier(Math.min(secondaryBagMaxKg, IATA_MAX_SINGLE_BAG_KG));
      const secDims = calculateSuitcaseDimensions(
        Math.min(secondaryBagMaxKg, IATA_MAX_SINGLE_BAG_KG),
        height,
        secTier
      );
      secondaryBag = {
        maxWeightKg: secondaryBagMaxKg,
        tier: secTier,
        dimensions: secDims,
      };
    }

    const estimatedTareKg = mainBagMaxKg > 0 ? Math.min(tier.tareKg, round1(mainBagMaxKg * 0.45)) : 0;
    const netContentsKg = mainBagMaxKg > 0 ? round1(Math.max(0, mainBagMaxKg - estimatedTareKg)) : 0;

    // IMC solo como indicador informativo de relación talla/peso (sin penalización)
    const heightM = height / 100;
    const bmi = round1(weight / (heightM * heightM));

    // Estado del resultado
    let status = 'ok';
    let statusLabel = 'Equipaje Aprobado';
    let recommendations = [];

    if (allowedTotalKg <= 0) {
      status = 'exceeded';
      statusLabel = 'Sin cupo de equipaje incluido';
      recommendations.push(
        `Tu peso corporal (${round1(weight)} kg) excede en ${excessWeightKg} kg el cupo base por pasajero (${quota.perPassengerQuotaKg} kg).`
      );
      recommendations.push(
        'Puedes consultar en el mostrador o con la aerolínea si el vuelo dispone de margen global sobrante para adquirir cupo adicional de equipaje.'
      );
    } else if (allowedTotalKg < 7) {
      status = 'warning';
      statusLabel = 'Cupo Reducido (Artículo Personal)';
      recommendations.push(
        `Dispones de ${allowedTotalKg} kg para equipaje. Te recomendamos una mochila ultraligera (< 0.8 kg vacía) para maximizar tu carga útil (${netContentsKg} kg).`
      );
      recommendations.push(dimensions.ergonomicNote);
    } else {
      recommendations.push(
        `Puedes empacar hasta ${netContentsKg} kg de pertenencias (descontando ~${estimatedTareKg} kg del peso promedio de la maleta vacía).`
      );
      recommendations.push(dimensions.ergonomicNote);
      if (splitIntoTwoPieces) {
        recommendations.push(
          `Tu cupo total (${allowedTotalKg} kg) supera el límite IATA de 32 kg por pieza individual: divídelo en una maleta principal de hasta 32 kg y una pieza adicional de ${secondaryBagMaxKg} kg.`
        );
      }
    }

    return {
      quota,
      passenger: {
        weightKg: round1(weight),
        heightCm: Math.round(height),
        bmi,
      },
      luggage: {
        allowedTotalKg,
        mainBagMaxKg,
        secondaryBagMaxKg,
        excessWeightKg,
        splitIntoTwoPieces,
        estimatedTareKg,
        netContentsKg,
        tier,
        dimensions,
        secondaryBag,
      },
      status,
      statusLabel,
      recommendations,
      formulaBreakdown: {
        step1: `${quota.effectivePayloadKg.toLocaleString('es-ES')} kg ÷ ${quota.passengerCapacity} pasajeros = ${quota.perPassengerQuotaKg} kg / pasajero`,
        step2: `${quota.perPassengerQuotaKg} kg − ${round1(weight)} kg (peso pasajero) = ${round1(rawAvailableKg)} kg`,
        step3:
          allowedTotalKg > 0
            ? `Categoría ${tier.shortName} ajustada a estatura de ${Math.round(height)} cm → ${dimensions.heightCm} × ${dimensions.widthCm} × ${dimensions.depthCm} cm (${dimensions.volumeLiters} L)`
            : 'Sin peso disponible para equipaje incluido en el cupo base.',
      },
    };
  }

  return {
    IATA_MAX_SINGLE_BAG_KG,
    REFERENCE_HEIGHT_CM,
    BAG_TIERS,
    calculateFlightQuota,
    resolveTier,
    calculateSuitcaseDimensions,
    calculatePassengerLuggage,
  };
});

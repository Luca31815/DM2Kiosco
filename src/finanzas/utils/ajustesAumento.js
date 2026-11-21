import { toNumber } from './formatters.js'
import { parseDailyPlantillaNombre, formatDailyPlantillaNombre } from './gastoDiario.js'

export const MOTIVOS_AUMENTO_GASTO = [
  { value: 'vencimiento_mora', label: 'Fin de vencimiento / mora' },
  { value: 'intereses', label: 'Intereses / recargo' },
  { value: 'aumento_mensual', label: 'Aumento mensual / inflación' },
  { value: 'fin_promocion', label: 'Fin de promoción / descuento' },
  { value: 'ajuste_tarifa', label: 'Ajuste de tarifa / boleta' },
  { value: 'otro', label: 'Otro motivo' },
]

export const MOTIVOS_AUMENTO_DEUDA = [
  { value: 'intereses', label: 'Intereses por mora / punitorios' },
  { value: 'vencimiento_mora', label: 'Fin de vencimiento / mora' },
  { value: 'ajuste_tarifa', label: 'Ajuste de cuota / tasa' },
  { value: 'fin_promocion', label: 'Fin de período sin interés' },
  { value: 'refinanciacion', label: 'Refinanciación' },
  { value: 'otro', label: 'Otro motivo' },
]

export const MOTIVOS_AUMENTO_INGRESO = [
  { value: 'paritaria', label: 'Paritaria / aumento salarial' },
  { value: 'actualizacion_mes', label: 'Actualización mes a mes' },
  { value: 'bono_adicional', label: 'Bono / adicional puntual' },
  { value: 'horas_extra', label: 'Horas extras / plus' },
  { value: 'otro', label: 'Otro motivo' },
]

export const MOTIVOS_RECARGO_PAGO_DEUDA = [
  'Fin de vencimiento / mora',
  'Interés punitorio por atraso',
  'Comisión / gasto administrativo',
  'Ajuste / diferencia de cierre',
  'Otro recargo',
]

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

export function getMotivosForContext(contexto = 'gasto') {
  if (contexto === 'deuda') return MOTIVOS_AUMENTO_DEUDA
  if (contexto === 'ingreso') return MOTIVOS_AUMENTO_INGRESO
  return MOTIVOS_AUMENTO_GASTO
}

export function getMotivoLabel(tipo, contexto = 'gasto') {
  const list = getMotivosForContext(contexto)
  const found = list.find((m) => m.value === tipo)
  return found ? found.label : 'Aumento / ajuste'
}

export function calculateAdjustedAmount({ base, modo = 'porcentaje', valor }) {
  const anterior = Math.max(0, toNumber(base, 0))
  const valNum = toNumber(valor, 0)

  let rawNuevo = anterior
  if (modo === 'porcentaje') {
    rawNuevo = anterior * (1 + valNum / 100)
  } else if (modo === 'monto_fijo') {
    rawNuevo = anterior + valNum
  } else if (modo === 'nuevo_monto') {
    rawNuevo = valNum
  }

  const nuevo = round2(Math.max(0, rawNuevo))
  const delta = round2(nuevo - anterior)
  const pct = anterior > 0 ? round2(((nuevo - anterior) / anterior) * 100) : 0

  return { anterior, nuevo, delta, pct }
}

export function calculateDebtAdjustmentPreview({
  deuda,
  modoDeuda = 'aumentar_cuota',
  modo = 'porcentaje',
  valor,
}) {
  const totales = Math.max(1, Math.trunc(toNumber(deuda?.cuotas_totales, 1)))
  const pagadas = Math.max(0, Math.trunc(toNumber(deuda?.cuotas_pagadas, 0)))
  const cuotasRestantes = Math.max(1, totales - pagadas)
  const cuotaAnterior = Math.max(0, toNumber(deuda?.monto_cuota, 0))
  const saldoAnterior = Math.max(0, toNumber(deuda?.saldo_pendiente, 0))
  const totalAnterior = Math.max(0, toNumber(deuda?.monto_total, 0))

  if (modoDeuda === 'sumar_interes_saldo') {
    const res = calculateAdjustedAmount({ base: saldoAnterior, modo, valor })
    const saldoNuevo = res.nuevo
    const deltaSaldo = res.delta
    const cuotaNueva = round2(saldoNuevo / cuotasRestantes)
    const deltaCuota = round2(cuotaNueva - cuotaAnterior)
    const totalNuevo = Math.max(saldoNuevo, round2(totalAnterior + deltaSaldo))

    return {
      cuotasRestantes,
      cuotaAnterior,
      cuotaNueva,
      deltaCuota,
      saldoAnterior,
      saldoNuevo,
      deltaSaldo,
      totalNuevo,
      pct: res.pct,
    }
  }

  const res = calculateAdjustedAmount({ base: cuotaAnterior, modo, valor })
  const cuotaNueva = res.nuevo
  const deltaCuota = res.delta
  const deltaSaldo = round2(deltaCuota * cuotasRestantes)
  const saldoNuevo = Math.max(0, round2(saldoAnterior + deltaSaldo))
  const totalNuevo = Math.max(saldoNuevo, round2(totalAnterior + deltaSaldo))

  return {
    cuotasRestantes,
    cuotaAnterior,
    cuotaNueva,
    deltaCuota,
    saldoAnterior,
    saldoNuevo,
    deltaSaldo,
    totalNuevo,
    pct: res.pct,
  }
}

export function computeDailyAdjustedName({ nombre, montoNuevo }) {
  const parsed = parseDailyPlantillaNombre(nombre, montoNuevo)
  if (!parsed.isDaily) return null
  const dias = parsed.diasMes || 30
  const diarioNuevo = Math.max(0, toNumber(montoNuevo, 0) / dias)
  return formatDailyPlantillaNombre(parsed.baseNombre, diarioNuevo, dias)
}

export function extractItemVariation(item) {
  const esperado = Math.max(0, toNumber(item?.monto_esperado, 0))
  const real = Math.max(0, toNumber(item?.monto_real ?? item?.monto_esperado, 0))
  const delta = round2(real - esperado)
  const recargo = Math.max(0, toNumber(item?.monto_recargo, delta > 0 ? delta : 0))
  const historial = Array.isArray(item?.historial_ajustes) ? item.historial_ajustes : []
  const hasDiff = Math.abs(delta) >= 0.01 || recargo > 0
  const pct = esperado > 0 ? round2((delta / esperado) * 100) : 0
  const lastEntry = historial.length > 0 ? historial[historial.length - 1] : null
  const motivoLabel = item?.motivo_ajuste || lastEntry?.motivo_label || ''

  return {
    hasDiff,
    esperado,
    real,
    delta,
    pct,
    recargo,
    motivoLabel,
    historial,
  }
}

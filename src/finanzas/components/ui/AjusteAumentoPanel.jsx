import React, { useState, useMemo } from 'react'
import { TrendingUp, Check, X, Loader2, ChevronDown, ChevronUp, Info } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatARS, formatDateAR, formatPercent, toNumber } from '../../utils/formatters'
import {
  getMotivosForContext,
  getMotivoLabel,
  calculateAdjustedAmount,
  calculateDebtAdjustmentPreview,
  computeDailyAdjustedName,
} from '../../utils/ajustesAumento'

const QUICK_PERCENTS = [5, 10, 15, 20, 30]

export const AjusteAumentoPanel = ({
  idPrefix,
  contexto = 'gasto',
  titulo = 'Aplicar aumento o recargo',
  baseAmount = 0,
  plantillaBaseAmount = null,
  deuda = null,
  periodoYm = '',
  allowAlcance = false,
  defaultAlcance = 'solo_mes',
  lockAlcance = null,
  isCurrentSettled = false,
  dailyInfo = null,
  onApply,
  onCancel,
}) => {
  const motivos = useMemo(() => getMotivosForContext(contexto), [contexto])

  const [modoDeuda, setModoDeuda] = useState('aumentar_cuota')
  const [modo, setModo] = useState('porcentaje')
  const [valor, setValor] = useState('10')
  const [motivoTipo, setMotivoTipo] = useState(() => motivos[0]?.value || 'aumento_mensual')
  const [nota, setNota] = useState('')
  const [alcance, setAlcance] = useState(lockAlcance || defaultAlcance || 'solo_mes')
  const [actualizarActualSiCerrado, setActualizarActualSiCerrado] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const effectiveAlcance = lockAlcance || alcance

  const activeBase = useMemo(() => {
    if (contexto === 'deuda') {
      return modoDeuda === 'sumar_interes_saldo'
        ? toNumber(deuda?.saldo_pendiente, 0)
        : toNumber(deuda?.monto_cuota, 0)
    }
    if (effectiveAlcance === 'desde_este_mes' && plantillaBaseAmount !== null && plantillaBaseAmount !== undefined) {
      return toNumber(plantillaBaseAmount, 0)
    }
    return toNumber(baseAmount, 0)
  }, [contexto, modoDeuda, deuda, effectiveAlcance, plantillaBaseAmount, baseAmount])

  const previewAmount = useMemo(
    () =>
      contexto === 'deuda'
        ? null
        : calculateAdjustedAmount({
            base: activeBase,
            modo,
            valor: valor === '' ? 0 : valor,
          }),
    [contexto, activeBase, modo, valor]
  )

  const previewDebt = useMemo(
    () =>
      contexto === 'deuda'
        ? calculateDebtAdjustmentPreview({
            deuda,
            modoDeuda,
            modo,
            valor: valor === '' ? 0 : valor,
          })
        : null,
    [contexto, deuda, modoDeuda, modo, valor]
  )

  const dailyPreview = useMemo(() => {
    if (!dailyInfo?.isDaily || !previewAmount) return null
    const dias = dailyInfo.diasMes || 30
    const nuevoDiario = Math.round((previewAmount.nuevo / dias) * 100) / 100
    const nuevoNombre =
      effectiveAlcance === 'desde_este_mes'
        ? computeDailyAdjustedName({
            nombre: `${dailyInfo.baseNombre} ($${Math.round(dailyInfo.montoDiario).toLocaleString('es-AR')}/día × ${dias}d)`,
            montoNuevo: previewAmount.nuevo,
          })
        : null
    return { dias, nuevoDiario, nuevoNombre }
  }, [dailyInfo, previewAmount, effectiveAlcance])

  const handleSelectModo = (nextModo) => {
    setModo(nextModo)
    if (nextModo === 'porcentaje') {
      setValor('10')
    } else if (nextModo === 'monto_fijo') {
      setValor('')
    } else if (nextModo === 'nuevo_monto') {
      setValor(String(activeBase))
    }
  }

  const handleSelectModoDeuda = (nextModoDeuda) => {
    setModoDeuda(nextModoDeuda)
    if (modo === 'nuevo_monto') {
      const nextBase =
        nextModoDeuda === 'sumar_interes_saldo'
          ? toNumber(deuda?.saldo_pendiente, 0)
          : toNumber(deuda?.monto_cuota, 0)
      setValor(String(nextBase))
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (String(valor).trim() === '') {
      toast.error('Ingresá un valor para calcular el aumento o recargo.')
      return
    }
    const valorNum = toNumber(valor, Number.NaN)
    if (!Number.isFinite(valorNum)) {
      toast.error('El valor ingresado no es un número válido.')
      return
    }
    if (modo === 'nuevo_monto' && valorNum < 0) {
      toast.error('El nuevo monto no puede ser negativo.')
      return
    }

    const motivoLabel = getMotivoLabel(motivoTipo, contexto)

    setSubmitting(true)
    try {
      await onApply({
        alcance: effectiveAlcance,
        modoDeuda,
        modo,
        valor: valorNum,
        motivoTipo,
        motivoLabel,
        nota: nota.trim() || null,
        actualizarActualSiCerrado,
        nuevoNombre: dailyPreview?.nuevoNombre || null,
        preview: contexto === 'deuda' ? previewDebt : previewAmount,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const borderTone =
    contexto === 'ingreso'
      ? 'border-emerald-500/35'
      : 'border-amber-500/35'

  return (
    <form
      onSubmit={handleSubmit}
      className={`mt-4 p-4 rounded-2xl bg-slate-950/85 border ${borderTone} space-y-3.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp
            className={`h-4 w-4 ${contexto === 'ingreso' ? 'text-emerald-400' : 'text-amber-400'}`}
          />
          <p className="text-xs sm:text-sm font-bold text-slate-100">{titulo}</p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cerrar panel de aumento"
          className="btn-ghost border border-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {contexto === 'deuda' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSelectModoDeuda('aumentar_cuota')}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              modoDeuda === 'aumentar_cuota'
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            Aumentar valor de cuota (recalcula saldo pendiente)
          </button>
          <button
            type="button"
            onClick={() => handleSelectModoDeuda('sumar_interes_saldo')}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              modoDeuda === 'sumar_interes_saldo'
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            Sumar interés / mora al saldo pendiente
          </button>
        </div>
      )}

      {allowAlcance && !lockAlcance && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setAlcance('solo_mes')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer ${
              effectiveAlcance === 'solo_mes'
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <span className="block">Solo en {periodoYm} (puntual)</span>
            <span className="text-[11px] font-normal opacity-80">
              {contexto === 'ingreso'
                ? 'Mantiene sin cambios la plantilla futura'
                : 'Deja la base sin tocar; marca recargo por vencimiento/mora'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAlcance('desde_este_mes')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer ${
              effectiveAlcance === 'desde_este_mes'
                ? 'bg-blue-500/20 text-blue-200 border-blue-500/45'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <span className="block">Desde {periodoYm} en adelante</span>
            <span className="text-[11px] font-normal opacity-80">
              Actualiza plantilla y meses pendientes (no toca meses ya cerrados)
            </span>
          </button>
        </div>
      )}

      {/* Forma del ajuste */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800">
          {[
            { id: 'porcentaje', label: '+% Porcentaje' },
            { id: 'monto_fijo', label: '+$ Monto fijo' },
            { id: 'nuevo_monto', label: '= Nuevo monto' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectModo(opt.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                modo === opt.id
                  ? 'bg-blue-600/25 text-blue-200 border border-blue-500/35'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {modo === 'porcentaje' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PERCENTS.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setValor(String(pct))}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer tabular-nums ${
                  Number(valor) === pct
                    ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                +{pct}%
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-3">
          <label htmlFor={`${idPrefix}-val`} className="block text-xs font-semibold text-slate-300 mb-1">
            {modo === 'porcentaje'
              ? 'Porcentaje (%)'
              : modo === 'monto_fijo'
                ? 'Sumar monto (ARS)'
                : 'Nuevo monto total (ARS)'}
          </label>
          <input
            id={`${idPrefix}-val`}
            type="number"
            step="any"
            required
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder={modo === 'porcentaje' ? '10' : '15000'}
            className="input-field tabular-nums"
          />
        </div>

        <div className="sm:col-span-4">
          <label htmlFor={`${idPrefix}-motivo`} className="block text-xs font-semibold text-slate-300 mb-1">
            Motivo del aumento
          </label>
          <select
            id={`${idPrefix}-motivo`}
            value={motivoTipo}
            onChange={(e) => setMotivoTipo(e.target.value)}
            className="input-field"
          >
            {motivos.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-5">
          <label htmlFor={`${idPrefix}-nota`} className="block text-xs font-semibold text-slate-300 mb-1">
            Detalle / nota (opcional)
          </label>
          <input
            id={`${idPrefix}-nota`}
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej: Venció el 10 y se sumó mora, aumento mensual..."
            className="input-field"
          />
        </div>
      </div>

      {effectiveAlcance === 'desde_este_mes' && isCurrentSettled && (
        <label
          htmlFor={`${idPrefix}-update-settled`}
          className="inline-flex items-center gap-2 min-h-[44px] text-xs text-amber-200 cursor-pointer"
        >
          <input
            id={`${idPrefix}-update-settled`}
            type="checkbox"
            checked={actualizarActualSiCerrado}
            onChange={(e) => setActualizarActualSiCerrado(e.target.checked)}
            className="h-4 w-4 accent-amber-500 rounded"
          />
          <span>
            Este registro en {periodoYm} ya figuraba {contexto === 'ingreso' ? 'cobrado' : 'pagado'}:
            también actualizar su monto de {periodoYm}
          </span>
        </label>
      )}

      {/* Preview box */}
      <div className="p-3 rounded-xl bg-slate-900/85 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {contexto === 'deuda' && previewDebt ? (
          <div className="text-xs space-y-1">
            <p className="text-slate-300">
              Cuota ({previewDebt.cuotasRestantes} restantes):{' '}
              <span className="line-through text-slate-500 tabular-nums">
                {formatARS(previewDebt.cuotaAnterior)}
              </span>{' '}
              →{' '}
              <strong className="text-amber-300 tabular-nums">
                {formatARS(previewDebt.cuotaNueva)}
              </strong>{' '}
              <span className="text-slate-400 tabular-nums">
                ({previewDebt.deltaCuota >= 0 ? '+' : ''}
                {formatARS(previewDebt.deltaCuota)}/cuota)
              </span>
            </p>
            <p className="text-slate-300">
              Saldo pendiente:{' '}
              <span className="line-through text-slate-500 tabular-nums">
                {formatARS(previewDebt.saldoAnterior)}
              </span>{' '}
              →{' '}
              <strong className="text-rose-300 tabular-nums">
                {formatARS(previewDebt.saldoNuevo)}
              </strong>{' '}
              <span className="text-slate-400 tabular-nums">
                ({previewDebt.deltaSaldo >= 0 ? '+' : ''}
                {formatARS(previewDebt.deltaSaldo)} · {previewDebt.pct >= 0 ? '+' : ''}
                {formatPercent(previewDebt.pct)})
              </span>
            </p>
          </div>
        ) : previewAmount ? (
          <div className="text-xs space-y-1">
            <p className="text-slate-300">
              Vista previa:{' '}
              <span className="line-through text-slate-500 tabular-nums">
                {formatARS(previewAmount.anterior)}
              </span>{' '}
              →{' '}
              <strong
                className={`tabular-nums ${
                  contexto === 'ingreso' ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {formatARS(previewAmount.nuevo)}
              </strong>{' '}
              <span className="text-slate-400 tabular-nums">
                ({previewAmount.delta >= 0 ? '+' : ''}
                {formatARS(previewAmount.delta)} · {previewAmount.pct >= 0 ? '+' : ''}
                {formatPercent(previewAmount.pct)})
              </span>
            </p>
            {dailyPreview && (
              <p className="text-[11px] text-blue-300 tabular-nums">
                Equivale a {formatARS(dailyPreview.nuevoDiario)}/día × {dailyPreview.dias}d
                {dailyPreview.nuevoNombre ? ` · Nuevo nombre: "${dailyPreview.nuevoNombre}"` : ''}
              </p>
            )}
          </div>
        ) : null}

        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={onCancel} className="btn-secondary text-xs">
            Cancelar
          </button>
          <button type="submit" disabled={submitting} className="btn-primary text-xs">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            <span>Aplicar ajuste</span>
          </button>
        </div>
      </div>
    </form>
  )
}

export const HistorialAjustesList = ({ historial = [], contexto = 'gasto' }) => {
  const [open, setOpen] = useState(false)

  if (!Array.isArray(historial) || historial.length === 0) return null

  const ordered = [...historial].reverse()

  return (
    <div className="mt-2.5 pt-2.5 border-t border-slate-800/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
      >
        <Info className="h-3.5 w-3.5" />
        <span>Historial de aumentos / recargos ({historial.length})</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <ul className="mt-2 space-y-1.5">
          {ordered.map((entry) => {
            const delta = toNumber(entry.delta, 0)
            const pct = toNumber(entry.pct, 0)
            return (
              <li
                key={`${entry.fecha || 'adj'}-${entry.periodo_ym || ''}-${entry.monto_anterior}-${entry.monto_nuevo}-${entry.delta}-${entry.motivo_tipo || ''}-${entry.nota || ''}`}
                className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-200">
                    {entry.motivo_label || 'Ajuste'}
                  </span>
                  <span className="text-slate-400 ml-2">
                    {formatDateAR(entry.fecha)}
                    {entry.periodo_ym ? ` · ${entry.periodo_ym}` : ''}
                    {entry.alcance === 'desde_este_mes'
                      ? ' · Plantilla y siguientes'
                      : entry.alcance === 'solo_mes'
                        ? ' · Solo mes'
                        : entry.modo_deuda === 'sumar_interes_saldo'
                          ? ' · Sobre saldo'
                          : contexto === 'deuda'
                            ? ' · Sobre cuota'
                            : ''}
                    {entry.nota ? ` · ${entry.nota}` : ''}
                  </span>
                </div>
                <div className="tabular-nums text-right shrink-0">
                  <span className="text-slate-500 line-through mr-1.5">
                    {formatARS(entry.monto_anterior)}
                  </span>
                  <span className="font-semibold text-slate-100">
                    {formatARS(entry.monto_nuevo)}
                  </span>
                  <span
                    className={`ml-2 font-semibold ${
                      delta >= 0
                        ? contexto === 'ingreso'
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                        : 'text-blue-300'
                    }`}
                  >
                    ({delta >= 0 ? '+' : ''}
                    {formatARS(delta)} · {pct >= 0 ? '+' : ''}
                    {formatPercent(pct)})
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

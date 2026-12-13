import React, { useState, useMemo, useCallback } from 'react'
import {
    SlidersHorizontal,
    Copy,
    CheckCircle2,
    AlertCircle,
    Plus,
    Minus,
    Sparkles,
    MessageCircle,
    Sliders,
    Search,
    Flame,
    Clock,
    PackageCheck,
    Package,
    ChevronDown,
    ArrowUp,
    ArrowDown,
    EyeOff,
    UserPlus,
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
    URGENCY_META,
    formatARS,
    formatSalesPace,
    formatOrderQty,
    getSupplierScheduleInfo,
    evaluateSupplierOrder,
    getSmartFillerSuggestions,
    buildWhatsAppOrderText,
} from './reposicionUtils'

const EMPTY_FORMAT_MAP = {}

const SupplierOrderCard = ({
    group,
    config,
    onEditRules,
    onAdjustStock,
    collapsed = false,
    onToggleCollapse,
    canMoveUp = false,
    canMoveDown = false,
    onMoveUp,
    onMoveDown,
    availableSuppliers = [],
    onAssignSupplier,
    onHideProduct,
    qtyFormatMap = EMPTY_FORMAT_MAP,
    onToggleQtyFormat,
}) => {
    const isNoSupplier = group.proveedor === 'SIN PROVEEDOR'
    const [overrides, setOverrides] = useState({})
    const [expandedAll, setExpandedAll] = useState(false)
    const [includeTotal, setIncludeTotal] = useState(false)

    const schedule = useMemo(() => getSupplierScheduleInfo(config), [config])

    const initialSelection = useMemo(() => {
        const map = {}
        for (const item of group.items) {
            const isActionable = ['CRITICO', 'REPONER_PRONTO', 'ACELERANDO'].includes(item.estado_urgencia)
            if (isActionable && Number(item.cantidad_sugerida || 0) > 0) {
                map[item.nombre] = {
                    selected: true,
                    qty: Number(item.cantidad_sugerida),
                }
            }
        }
        return map
    }, [group.items])

    const effectiveItems = useMemo(() => {
        return group.items.map((item) => {
            const ov = overrides[item.nombre]
            const init = initialSelection[item.nombre]
            const selected = ov ? ov.selected : Boolean(init?.selected)
            const qty = ov ? ov.qty : (init?.qty ?? (Number(item.cantidad_sugerida || 0) || Number(item.bulto_efectivo || 1)))
            return {
                ...item,
                selected,
                qty: selected ? Math.max(0, Number(qty || 0)) : 0,
                displayQty: Math.max(0, Number(qty || 0)),
            }
        })
    }, [group.items, overrides, initialSelection])

    const selectedItems = useMemo(
        () => effectiveItems.filter((it) => it.selected && it.qty > 0),
        [effectiveItems]
    )

    const evaluation = useMemo(
        () => evaluateSupplierOrder(selectedItems, config),
        [selectedItems, config]
    )

    const selectedNamesSet = useMemo(
        () => new Set(selectedItems.map((it) => it.nombre)),
        [selectedItems]
    )

    const fillerSuggestions = useMemo(() => {
        if (evaluation.cumpleTodo || !evaluation.hasRules) return []
        return getSmartFillerSuggestions(group.items, selectedNamesSet, 4)
    }, [evaluation.cumpleTodo, evaluation.hasRules, group.items, selectedNamesSet])

    const toggleItem = useCallback((item) => {
        setOverrides((prev) => {
            const cur = prev[item.nombre]
            const wasSelected = cur ? cur.selected : Boolean(initialSelection[item.nombre]?.selected)
            const curQty = cur ? cur.qty : (initialSelection[item.nombre]?.qty ?? (Number(item.cantidad_sugerida || 0) || Number(item.bulto_efectivo || 1)))
            return {
                ...prev,
                [item.nombre]: {
                    selected: !wasSelected,
                    qty: curQty > 0 ? curQty : Number(item.bulto_efectivo || 1),
                },
            }
        })
    }, [initialSelection])

    const stepItemQty = useCallback((item, delta) => {
        const qtyFmt = formatOrderQty(item, qtyFormatMap)
        const step = qtyFmt.mode === 'pack' ? qtyFmt.meta.stepPack : 1
        setOverrides((prev) => {
            const cur = prev[item.nombre]
            const curQty = cur ? cur.qty : (initialSelection[item.nombre]?.qty ?? (Number(item.cantidad_sugerida || 0) || step))
            const nextQty = Math.max(0, curQty + (delta * step))
            return {
                ...prev,
                [item.nombre]: {
                    selected: nextQty > 0,
                    qty: nextQty,
                },
            }
        })
    }, [initialSelection, qtyFormatMap])

    const setDirectQty = useCallback((item, rawVal) => {
        const nextQty = Math.max(0, Math.round(Number(rawVal || 0)))
        setOverrides((prev) => ({
            ...prev,
            [item.nombre]: {
                selected: nextQty > 0,
                qty: nextQty,
            },
        }))
    }, [])

    const addFillerItem = useCallback((filler) => {
        setOverrides((prev) => ({
            ...prev,
            [filler.nombre]: {
                selected: true,
                qty: filler.fillerQty,
            },
        }))
        toast.success(`Sumado ${filler.fillerQty} x ${filler.nombre}`)
    }, [])

    const handleCopyWhatsApp = async () => {
        const text = buildWhatsAppOrderText(group.proveedor, selectedItems, evaluation.totalMonto, { includeTotal, qtyFormatMap })
        if (!text) {
            toast.error('Seleccioná al menos un producto para copiar el pedido')
            return
        }
        try {
            await navigator.clipboard.writeText(text)
            toast.success(`Pedido de ${group.proveedor} copiado para WhatsApp`)
        } catch {
            toast.error('No se pudo copiar al portapapeles')
        }
    }

    const visibleItems = useMemo(() => {
        if (expandedAll) return effectiveItems
        const activeOrUrgent = effectiveItems.filter(
            (it) => it.selected || ['CRITICO', 'REPONER_PRONTO', 'ACELERANDO', 'REVISAR_STOCK'].includes(it.estado_urgencia)
        )
        return activeOrUrgent.length > 0 ? activeOrUrgent : effectiveItems.slice(0, 6)
    }, [effectiveItems, expandedAll])

    const statusBadge = evaluation.totalSkus === 0
        ? { text: 'Sin ítems en pedido', cls: 'bg-slate-800 text-slate-400 border-white/10' }
        : !evaluation.hasRules || evaluation.cumpleTodo
            ? { text: 'Listo para pedir', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' }
            : { text: 'Falta para el mínimo', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' }

    const scheduleBadgeClass =
        schedule.badgeTone === 'hot'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
            : schedule.badgeTone === 'warm'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-slate-800/80 text-slate-300 border-white/10'

    const whatsappPhone = config?.telefono_whatsapp ? String(config.telefono_whatsapp).replace(/[^\d]/g, '') : ''
    const whatsappHref = whatsappPhone && selectedItems.length > 0
        ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(buildWhatsAppOrderText(group.proveedor, selectedItems, evaluation.totalMonto, { includeTotal, qtyFormatMap }))}`
        : null

    return (
        <article className="rounded-3xl bg-slate-900/90 border border-white/10 shadow-xl overflow-hidden">
            {/* Header del Proveedor */}
            <div className={`p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900 ${collapsed ? '' : 'border-b border-white/10'} ${isNoSupplier ? 'border-l-4 border-l-amber-500/60' : ''}`}>
                <div className="flex items-start gap-2 min-w-0">
                <button
                    type="button"
                    onClick={onToggleCollapse}
                    aria-expanded={!collapsed}
                    aria-label={collapsed ? `Expandir ${group.proveedor}` : `Comprimir ${group.proveedor}`}
                    className="mt-0.5 p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-300 shrink-0 transition-colors"
                >
                    <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`} />
                </button>
                <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                            {isNoSupplier ? `Sin proveedor asignado (${group.items.length})` : group.proveedor}
                        </h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${statusBadge.cls}`}>
                            {statusBadge.text}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border flex items-center gap-1 ${scheduleBadgeClass}`}>
                            <Clock className="h-3 w-3" /> {schedule.label}
                        </span>
                        {schedule.diasEntrega > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/5 text-slate-300 border border-white/10">
                                Demora {schedule.diasEntrega}d
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        <span>
                            <strong className="text-rose-300">{group.criticosCount}</strong> críticos
                        </span>
                        <span>
                            <strong className="text-amber-300">{group.prontoCount}</strong> pronto
                        </span>
                        <span>
                            <strong className="text-orange-300">{group.acelerandoCount}</strong> acelerando
                        </span>
                        <span className="text-slate-500">· {group.items.length} productos asociados</span>
                    </div>
                </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl bg-slate-950/70 border border-white/10 text-right">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">Pedido actual</div>
                        <div className="text-lg font-black text-white tabular-nums">
                            {formatARS(evaluation.totalMonto)}
                            <span className="text-xs font-bold text-slate-400 ml-1.5">
                                ({evaluation.totalUnidades} u.)
                            </span>
                        </div>
                    </div>

                    {!isNoSupplier && (
                        <>
                            <div className="flex items-center rounded-xl bg-slate-950/70 border border-white/10 p-0.5">
                                <button
                                    type="button"
                                    onClick={onMoveUp}
                                    disabled={!canMoveUp}
                                    aria-label={`Subir prioridad de ${group.proveedor}`}
                                    title="Subir prioridad"
                                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                >
                                    <ArrowUp className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={onMoveDown}
                                    disabled={!canMoveDown}
                                    aria-label={`Bajar prioridad de ${group.proveedor}`}
                                    title="Bajar prioridad"
                                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                >
                                    <ArrowDown className="h-4 w-4" />
                                </button>
                            </div>
                            <button
                                type="button"
                                onClick={() => onEditRules(group.proveedor)}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-200 transition-colors"
                            >
                                <SlidersHorizontal className="h-4 w-4 text-blue-400" />
                                Reglas
                            </button>
                        </>
                    )}
                </div>
            </div>

            {!collapsed && (<>
            {/* Barras de progreso de reglas mínimas */}
            {evaluation.hasRules && (
                <div className="px-5 sm:px-6 py-3.5 bg-slate-950/50 border-b border-white/5 grid grid-cols-1 md:grid-cols-3 gap-3">
                    {evaluation.rules.map((rule) => (
                        <div key={rule.key} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-300 flex items-center gap-1.5">
                                    {rule.cumplida ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                        <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                                    )}
                                    {rule.label}
                                </span>
                                <span className="font-black text-white tabular-nums">
                                    {rule.formattedActual} / {rule.formattedObjetivo}
                                </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        rule.cumplida ? 'bg-emerald-500' : 'bg-amber-400'
                                    }`}
                                    style={{ width: `${rule.pct}%` }}
                                />
                            </div>
                            {!rule.cumplida && (
                                <p className="text-[11px] font-semibold text-amber-300">
                                    Faltan {rule.formattedFaltante} para llegar al mínimo
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Lista de ítems del proveedor */}
            <div className="divide-y divide-white/5">
                {visibleItems.map((item) => {
                    const urg = URGENCY_META[item.estado_urgencia] || URGENCY_META.OK
                    const bulto = Math.max(1, Number(item.bulto_efectivo || 1))
                    const subtotal = item.selected ? Math.round(item.qty * Number(item.ultimo_costo || 0)) : 0
                    const qtyFmt = formatOrderQty({ ...item, qty: item.displayQty }, qtyFormatMap)

                    return (
                        <div
                            key={item.nombre}
                            className={`px-3.5 sm:px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                                item.selected ? 'bg-blue-500/[0.04]' : 'hover:bg-white/[0.02]'
                            }`}
                        >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                                <input
                                    type="checkbox"
                                    checked={item.selected}
                                    onChange={() => toggleItem(item)}
                                    aria-label={`Incluir ${item.nombre}`}
                                    className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-800 text-blue-500 focus:ring-blue-500/50 cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold text-sm text-white break-words">
                                            {item.nombre}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${urg.badgeClass}`}>
                                            {urg.label}
                                        </span>
                                        {item.tendencia_venta === 'ACELERANDO' && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-500/15 text-orange-300 border border-orange-500/30">
                                                <Flame className="h-3 w-3" /> +{item.aceleracion_pct}%
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                        <span>
                                            Stock est.: <strong className="text-slate-200">{item.stock_estimado} u.</strong>
                                        </span>
                                        <span>
                                            Ritmo: <strong className="text-slate-200">{formatSalesPace(item.ventas_diarias_promedio).label}</strong>
                                        </span>
                                        {item.dias_para_quiebre !== null && item.dias_para_quiebre !== undefined && (
                                            <span>
                                                Dura: <strong className={item.dias_para_quiebre <= 3 ? 'text-rose-300' : 'text-slate-200'}>
                                                    {item.dias_para_quiebre}d
                                                </strong>
                                            </span>
                                        )}
                                        <span className="text-slate-500">
                                            Pack: <strong className="text-slate-300">x{bulto}</strong> ({item.bulto_origen === 'MANUAL' ? 'fijo' : item.bulto_origen === 'AUTO' ? 'auto' : 'suelto'})
                                        </span>
                                        <span>
                                            Costo u.: <strong className="text-slate-300">{formatARS(item.ultimo_costo)}</strong>
                                        </span>
                                    </div>
                                </div>
                            </div>

                                <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 shrink-0 min-w-0">
                                {qtyFmt.meta.supportsPack && onToggleQtyFormat && (
                                    <button
                                        type="button"
                                        onClick={() => onToggleQtyFormat(item.nombre)}
                                        title={qtyFmt.mode === 'pack'
                                            ? 'Modo pack/cartón en el mensaje. Tocá para pasar a unidades normales.'
                                            : 'Modo unidades normales. Tocá para volver a pack/cartón.'}
                                        aria-label={`Cambiar formato de pedido para ${item.nombre}`}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-black tabular-nums transition-colors ${
                                            qtyFmt.mode === 'pack'
                                                ? 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/35 text-indigo-200'
                                                : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-300'
                                        }`}
                                    >
                                        <Package className="h-3 w-3 shrink-0" />
                                        {qtyFmt.token}
                                    </button>
                                )}
                                {isNoSupplier && onAssignSupplier && (
                                    <label className="inline-flex items-center gap-1 min-w-0 max-w-full">
                                        <UserPlus className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                        <select
                                            aria-label={`Asignar proveedor a ${item.nombre}`}
                                            value=""
                                            onChange={(e) => {
                                                if (e.target.value) onAssignSupplier(item, e.target.value)
                                            }}
                                            className="min-w-0 max-w-[170px] px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-bold text-amber-200 outline-none focus:ring-1 focus:ring-amber-400"
                                        >
                                            <option value="" className="bg-slate-900">Asignar proveedor…</option>
                                            {availableSuppliers.map((s) => (
                                                <option key={s} value={s} className="bg-slate-900 text-white">{s}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                                <button
                                    type="button"
                                    onClick={() => onAdjustStock(item)}
                                    title="Contar stock o registrar merma"
                                    className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-400 hover:text-white transition-colors"
                                >
                                    <Sliders className="h-3.5 w-3.5" />
                                </button>
                                {onHideProduct && (
                                    <button
                                        type="button"
                                        onClick={() => onHideProduct(item)}
                                        title="No mostrar más este producto"
                                        aria-label={`No mostrar más ${item.nombre}`}
                                        className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors"
                                    >
                                        <EyeOff className="h-3.5 w-3.5" />
                                    </button>
                                )}

                                <div className="flex items-center rounded-xl bg-slate-950/70 border border-white/10 p-0.5">
                                    <button
                                        type="button"
                                        onClick={() => stepItemQty(item, -1)}
                                        aria-label={`Restar ${bulto} a ${item.nombre}`}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                    >
                                        <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <input
                                        type="number"
                                        min="0"
                                        aria-label={`Cantidad para ${item.nombre}`}
                                        value={item.selected ? item.qty : 0}
                                        onChange={(e) => setDirectQty(item, e.target.value)}
                                        className="w-14 text-center bg-transparent text-sm font-black text-white tabular-nums outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => stepItemQty(item, 1)}
                                        aria-label={`Sumar ${bulto} a ${item.nombre}`}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                    </button>
                                </div>

                                <div className="min-w-[4.5rem] sm:w-24 text-right font-black text-sm text-white tabular-nums">
                                    {formatARS(subtotal)}
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Relleno Inteligente para llegar al mínimo */}
            {fillerSuggestions.length > 0 && (
                <div className="px-5 sm:px-6 py-4 bg-amber-500/[0.06] border-t border-amber-500/20 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                        <Sparkles className="h-4 w-4" />
                        Sugerencias para completar el mínimo sin clavar mercadería
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {fillerSuggestions.map((f) => (
                            <div
                                key={f.nombre}
                                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-900/90 border border-white/10"
                            >
                                <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">{f.nombre}</div>
                                    <div className="text-[11px] text-slate-400">
                                        Dura {f.dias_para_quiebre ?? '-'}d · {formatSalesPace(f.ventas_diarias_promedio).shortLabel} · +{f.fillerQty} u. ({formatARS(f.fillerCosto)})
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => addFillerItem(f)}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 text-xs font-black shrink-0 transition-colors"
                                >
                                    + Sumar
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Footer de acciones */}
            <div className="px-5 sm:px-6 py-4 bg-slate-950/60 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => setExpandedAll((v) => !v)}
                    className="text-xs font-bold text-slate-400 hover:text-white transition-colors"
                >
                    {expandedAll
                        ? 'Mostrar solo urgentes y seleccionados'
                        : `Ver los ${effectiveItems.length} productos del proveedor`}
                </button>

                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-[11px] font-bold text-slate-300 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={includeTotal}
                            onChange={(e) => setIncludeTotal(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-white/20 bg-slate-800 text-blue-500"
                        />
                        Incluir total $
                    </label>
                    {whatsappHref && (
                        <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-black transition-colors"
                        >
                            <MessageCircle className="h-4 w-4" />
                            Abrir WhatsApp
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={handleCopyWhatsApp}
                        disabled={selectedItems.length === 0}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-black transition-all shadow-lg shadow-blue-600/20"
                    >
                        <Copy className="h-4 w-4" />
                        Copiar pedido WhatsApp
                    </button>
                </div>
            </div>
            </>)}
        </article>
    )
}

const COLLAPSED_STORAGE_KEY = 'dm2_reposicion_collapsed_suppliers'
const NO_SUPPLIER_KEY = 'SIN PROVEEDOR'

const ProveedorOrderBuilder = ({
    products = [],
    configsMap = {},
    priorityMap = {},
    availableSuppliers = [],
    qtyFormatMap = EMPTY_FORMAT_MAP,
    onToggleQtyFormat,
    onEditRules,
    onAdjustStock,
    onHideProduct,
    onAssignSupplier,
    onMoveSupplierPriority,
}) => {
    const [search, setSearch] = useState('')
    const [onlyActionable, setOnlyActionable] = useState(true)
    const [collapsedMap, setCollapsedMap] = useState(() => {
        try {
            const raw = localStorage.getItem(COLLAPSED_STORAGE_KEY)
            return raw ? JSON.parse(raw) : {}
        } catch {
            return {}
        }
    })

    const persistCollapsed = useCallback((next) => {
        setCollapsedMap(next)
        try {
            localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next))
        } catch {
            /* storage unavailable */
        }
    }, [])

    const isCollapsed = useCallback(
        (name) => (Object.prototype.hasOwnProperty.call(collapsedMap, name) ? Boolean(collapsedMap[name]) : name === NO_SUPPLIER_KEY),
        [collapsedMap]
    )

    const compareSuppliers = useCallback((a, b) => {
        if (a.proveedor === NO_SUPPLIER_KEY) return 1
        if (b.proveedor === NO_SUPPLIER_KEY) return -1
        const pa = Number(priorityMap[a.proveedor] ?? 100)
        const pb = Number(priorityMap[b.proveedor] ?? 100)
        if (pa !== pb) return pa - pb
        if (b.criticosCount !== a.criticosCount) return b.criticosCount - a.criticosCount
        if (b.maxScore !== a.maxScore) return b.maxScore - a.maxScore
        return a.proveedor.localeCompare(b.proveedor)
    }, [priorityMap])

    const allSuppliersOrdered = useMemo(() => {
        const stats = new Map()
        for (const p of products) {
            const prov = (p.ultimo_proveedor || NO_SUPPLIER_KEY).trim().toUpperCase()
            if (prov === NO_SUPPLIER_KEY) continue
            if (!stats.has(prov)) stats.set(prov, { proveedor: prov, criticosCount: 0, maxScore: 0 })
            const s = stats.get(prov)
            if (p.estado_urgencia === 'CRITICO') s.criticosCount += 1
            s.maxScore = Math.max(s.maxScore, Number(p.prioridad_score || 0))
        }
        for (const name of Object.keys(priorityMap)) {
            if (name !== NO_SUPPLIER_KEY && !stats.has(name)) stats.set(name, { proveedor: name, criticosCount: 0, maxScore: 0 })
        }
        return Array.from(stats.values()).sort(compareSuppliers).map((s) => s.proveedor)
    }, [products, priorityMap, compareSuppliers])

    const groupedSuppliers = useMemo(() => {
        const groups = new Map()
        for (const p of products) {
            const prov = (p.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase()
            if (!groups.has(prov)) {
                groups.set(prov, {
                    proveedor: prov,
                    items: [],
                    criticosCount: 0,
                    prontoCount: 0,
                    acelerandoCount: 0,
                    hasUrgent: false,
                    maxScore: 0,
                })
            }
            const g = groups.get(prov)
            g.items.push(p)
            if (p.estado_urgencia === 'CRITICO') g.criticosCount += 1
            if (p.estado_urgencia === 'REPONER_PRONTO') g.prontoCount += 1
            if (p.estado_urgencia === 'ACELERANDO') g.acelerandoCount += 1
            if (['CRITICO', 'REPONER_PRONTO', 'ACELERANDO'].includes(p.estado_urgencia)) {
                g.hasUrgent = true
            }
            g.maxScore = Math.max(g.maxScore, Number(p.prioridad_score || 0))
        }

        const needle = search.trim().toLowerCase()
        return Array.from(groups.values())
            .filter((g) => {
                if (onlyActionable && !g.hasUrgent) return false
                if (!needle) return true
                const provMatch = g.proveedor.toLowerCase().includes(needle)
                const prodMatch = g.items.some((it) => it.nombre?.toLowerCase().includes(needle))
                return provMatch || prodMatch
            })
            .sort(compareSuppliers)
    }, [products, search, onlyActionable, compareSuppliers])

    const toggleCollapse = useCallback((name) => {
        persistCollapsed({ ...collapsedMap, [name]: !isCollapsed(name) })
    }, [collapsedMap, isCollapsed, persistCollapsed])

    const setAllCollapsed = useCallback((value) => {
        const next = { ...collapsedMap }
        for (const g of groupedSuppliers) next[g.proveedor] = value
        persistCollapsed(next)
    }, [collapsedMap, groupedSuppliers, persistCollapsed])

    const moveSupplier = useCallback((name, direction) => {
        if (!onMoveSupplierPriority) return
        const fullOrdered = allSuppliersOrdered
        const visibleReal = groupedSuppliers.map((g) => g.proveedor).filter((n) => n !== NO_SUPPLIER_KEY)
        const vIdx = visibleReal.indexOf(name)
        const neighbor = visibleReal[vIdx + direction]
        if (vIdx < 0 || !neighbor) return
        const fromIdx = fullOrdered.indexOf(name)
        const toIdx = fullOrdered.indexOf(neighbor)
        if (fromIdx < 0 || toIdx < 0) return
        onMoveSupplierPriority(fullOrdered, fromIdx, toIdx - fromIdx)
    }, [onMoveSupplierPriority, allSuppliersOrdered, groupedSuppliers])

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/80 border border-white/10">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar proveedor o producto dentro del pedido..."
                        className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                </div>
                <button
                    type="button"
                    onClick={() => setOnlyActionable((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-black border transition-colors shrink-0 ${
                        onlyActionable
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/30'
                            : 'bg-slate-800 text-slate-300 border-white/10'
                    }`}
                >
                    {onlyActionable ? 'Solo con faltantes urgentes' : 'Mostrando todos los proveedores'}
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => setAllCollapsed(true)}
                        className="px-3 py-2 rounded-xl text-xs font-black bg-slate-800 text-slate-300 hover:text-white border border-white/10 transition-colors"
                    >
                        Comprimir todos
                    </button>
                    <button
                        type="button"
                        onClick={() => setAllCollapsed(false)}
                        className="px-3 py-2 rounded-xl text-xs font-black bg-slate-800 text-slate-300 hover:text-white border border-white/10 transition-colors"
                    >
                        Expandir todos
                    </button>
                </div>
            </div>

            {groupedSuppliers.length === 0 ? (
                <div className="p-12 rounded-3xl bg-slate-900/70 border border-white/10 text-center space-y-2">
                    <PackageCheck className="h-10 w-10 text-emerald-400 mx-auto opacity-80" />
                    <h3 className="text-lg font-black text-white">Todo cubierto por ahora</h3>
                    <p className="text-sm text-slate-400">
                        No hay proveedores con faltantes urgentes para ese filtro. Probá desactivar el filtro de urgentes.
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    {groupedSuppliers.map((group) => {
                        const visibleReal = groupedSuppliers.map((g) => g.proveedor).filter((n) => n !== NO_SUPPLIER_KEY)
                        const vIdx = visibleReal.indexOf(group.proveedor)
                        return (
                            <SupplierOrderCard
                                key={group.proveedor}
                                group={group}
                                config={configsMap[group.proveedor] || null}
                                onEditRules={onEditRules}
                                onAdjustStock={onAdjustStock}
                                collapsed={isCollapsed(group.proveedor)}
                                onToggleCollapse={() => toggleCollapse(group.proveedor)}
                                canMoveUp={vIdx > 0}
                                canMoveDown={vIdx >= 0 && vIdx < visibleReal.length - 1}
                                onMoveUp={() => moveSupplier(group.proveedor, -1)}
                                onMoveDown={() => moveSupplier(group.proveedor, 1)}
                                availableSuppliers={availableSuppliers}
                                onAssignSupplier={onAssignSupplier}
                                onHideProduct={onHideProduct}
                                qtyFormatMap={qtyFormatMap}
                                onToggleQtyFormat={onToggleQtyFormat}
                            />
                        )
                    })}
                </div>
            )}
        </div>
    )
}

export default ProveedorOrderBuilder

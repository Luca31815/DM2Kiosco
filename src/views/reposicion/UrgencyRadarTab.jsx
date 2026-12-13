import React, { useState, useMemo } from 'react'
import { Search, Flame, Sliders, TrendingDown, AlertTriangle, Plus, Check, EyeOff, UserPlus } from 'lucide-react'
import {
    URGENCY_META,
    CONFIANZA_META,
    METODO_LABELS,
    formatARS,
    formatSalesPace,
    filterPredictiveProducts,
} from './reposicionUtils'

const URGENCY_FILTER_OPTIONS = [
    { value: 'REQUIERE_ACCION', label: 'Necesitan atención' },
    { value: 'TODAS', label: 'Todos los productos' },
    { value: 'CRITICO', label: 'Críticos (Pedir ya)' },
    { value: 'REPONER_PRONTO', label: 'Reponer pronto' },
    { value: 'ACELERANDO', label: 'Volando 🔥' },
    { value: 'REVISAR_STOCK', label: 'Revisar en góndola' },
    { value: 'OK', label: 'Cubiertos' },
]

const PAGE_SIZE = 30

const UrgencyRadarTab = ({
    products = [],
    orderDraft = {},
    availableSuppliers = [],
    onToggleDraftItem,
    onAdjustStock,
    onHideProduct,
    onAssignSupplier,
}) => {
    const [search, setSearch] = useState('')
    const [urgencia, setUrgencia] = useState('REQUIERE_ACCION')
    const [proveedor, setProveedor] = useState('TODOS')
    const [categoria, setCategoria] = useState('TODAS')
    const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)

    const proveedoresList = useMemo(() => {
        const set = new Set()
        for (const p of products) {
            set.add((p.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase())
        }
        return ['TODOS', ...Array.from(set).sort()]
    }, [products])

    const categoriasList = useMemo(() => {
        const set = new Set()
        for (const p of products) {
            if (p.categoria) set.add(String(p.categoria).trim().toUpperCase())
        }
        return ['TODAS', ...Array.from(set).sort()]
    }, [products])

    const filtered = useMemo(
        () => filterPredictiveProducts(products, { search, urgencia, proveedor, categoria }),
        [products, search, urgencia, proveedor, categoria]
    )

    const visibleRows = useMemo(
        () => filtered.slice(0, visibleLimit),
        [filtered, visibleLimit]
    )

    return (
        <div className="space-y-4">
            {/* Barra de filtros */}
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setVisibleLimit(PAGE_SIZE)
                        }}
                        placeholder="Buscar producto, proveedor o rubro..."
                        className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                </div>

                <select
                    aria-label="Filtrar por urgencia"
                    value={urgencia}
                    onChange={(e) => {
                        setUrgencia(e.target.value)
                        setVisibleLimit(PAGE_SIZE)
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                >
                    {URGENCY_FILTER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-slate-900">
                            {opt.label}
                        </option>
                    ))}
                </select>

                <select
                    aria-label="Filtrar por proveedor"
                    value={proveedor}
                    onChange={(e) => {
                        setProveedor(e.target.value)
                        setVisibleLimit(PAGE_SIZE)
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                >
                    {proveedoresList.map((prov) => (
                        <option key={prov} value={prov} className="bg-slate-900">
                            {prov === 'TODOS' ? 'Todos los proveedores' : prov}
                        </option>
                    ))}
                </select>

                <select
                    aria-label="Filtrar por categoría"
                    value={categoria}
                    onChange={(e) => {
                        setCategoria(e.target.value)
                        setVisibleLimit(PAGE_SIZE)
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                >
                    {categoriasList.map((cat) => (
                        <option key={cat} value={cat} className="bg-slate-900">
                            {cat === 'TODAS' ? 'Todas las categorías' : cat}
                        </option>
                    ))}
                </select>
            </div>

            <div className="flex items-center justify-between px-1 text-xs text-slate-400">
                <span>
                    Mostrando <strong className="text-white">{visibleRows.length}</strong> de <strong className="text-white">{filtered.length}</strong> productos
                </span>
                <span>Ordenado por urgencia y velocidad de venta</span>
            </div>

            {/* Tarjetas (pantallas chicas) */}
            <div className="lg:hidden space-y-2.5">
                {visibleRows.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-slate-900/90 border border-white/10 text-center text-sm text-slate-400">
                        No hay productos que coincidan con los filtros seleccionados.
                    </div>
                ) : (
                    visibleRows.map((row) => {
                        const urg = URGENCY_META[row.estado_urgencia] || URGENCY_META.OK
                        const conf = CONFIANZA_META[row.confianza] || CONFIANZA_META.MEDIA
                        const inDraft = Boolean(orderDraft[row.nombre])
                        const noSupplier = !row.ultimo_proveedor
                        return (
                            <article key={row.producto_id || row.nombre} className="p-3.5 rounded-2xl bg-slate-900/90 border border-white/10 space-y-2.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${urg.badgeClass}`}>{urg.label}</span>
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${conf.badgeClass}`}>{conf.label}</span>
                                    {row.tendencia_venta === 'ACELERANDO' && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-300">
                                            <Flame className="h-3 w-3" /> +{row.aceleracion_pct}%
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-white leading-snug break-words">{row.nombre}</div>
                                    <div className={`text-xs mt-0.5 ${noSupplier ? 'text-amber-300' : 'text-slate-400'}`}>
                                        {row.ultimo_proveedor || 'Sin proveedor'}
                                        {row.categoria ? ` · ${row.categoria}` : ''}
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-400">
                                    <span>Stock: <strong className="text-white">{row.stock_estimado} u.</strong> <span className="text-slate-500">(hist {row.stock_historico})</span></span>
                                    <span>Ritmo: <strong className="text-white">{formatSalesPace(row.ventas_diarias_promedio).label}</strong></span>
                                    <span>Dura: <strong className="text-white">{row.dias_para_quiebre === null || row.dias_para_quiebre === undefined ? '—' : `${row.dias_para_quiebre}d`}</strong></span>
                                    <span>Sugerido: <strong className="text-white">{Number(row.cantidad_sugerida || 0) > 0 ? `${row.cantidad_sugerida} u. (${formatARS(row.costo_sugerido)})` : 'No hace falta'}</strong></span>
                                </div>
                                {noSupplier && onAssignSupplier && (
                                    <label className="flex items-center gap-1.5 min-w-0">
                                        <UserPlus className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                        <select
                                            aria-label={`Asignar proveedor a ${row.nombre}`}
                                            value=""
                                            onChange={(e) => { if (e.target.value) onAssignSupplier(row, e.target.value) }}
                                            className="min-w-0 flex-1 px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-200 outline-none"
                                        >
                                            <option value="" className="bg-slate-900">Asignar proveedor…</option>
                                            {availableSuppliers.map((s) => (
                                                <option key={s} value={s} className="bg-slate-900 text-white">{s}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {onToggleDraftItem && (
                                        <button
                                            type="button"
                                            onClick={() => onToggleDraftItem(row)}
                                            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-black transition-colors ${
                                                inDraft
                                                    ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                                                    : 'bg-blue-600/20 border-blue-500/35 text-blue-300'
                                            }`}
                                        >
                                            {inDraft ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                                            {inDraft ? 'En pedido' : 'Pedido'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => onAdjustStock(row)}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-xs font-bold text-slate-200"
                                    >
                                        <Sliders className="h-3.5 w-3.5 text-blue-400" />
                                        Ajustar
                                    </button>
                                    {onHideProduct && (
                                        <button
                                            type="button"
                                            onClick={() => onHideProduct(row)}
                                            title="No mostrar más este producto"
                                            aria-label={`No mostrar más ${row.nombre}`}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-xs font-bold text-slate-400 hover:text-rose-300"
                                        >
                                            <EyeOff className="h-3.5 w-3.5" />
                                            Ocultar
                                        </button>
                                    )}
                                </div>
                            </article>
                        )
                    })
                )}
            </div>

            {/* Tabla (desktop) */}
            <div className="hidden lg:block rounded-3xl bg-slate-900/90 border border-white/10 overflow-hidden shadow-xl">
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full min-w-[820px] text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/10 bg-slate-950/60 text-[10px] font-black uppercase tracking-widest text-slate-400">
                                <th className="py-3.5 px-4">Producto / Proveedor</th>
                                <th className="py-3.5 px-3">Stock Est. vs Hist.</th>
                                <th className="py-3.5 px-3">Ritmo & Tendencia</th>
                                <th className="py-3.5 px-3">Cobertura</th>
                                <th className="py-3.5 px-3">Sugerido Compra</th>
                                <th className="py-3.5 px-4 text-right">Calibrar</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-sm">
                            {visibleRows.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-400">
                                        No hay productos que coincidan con los filtros seleccionados.
                                    </td>
                                </tr>
                            ) : (
                                visibleRows.map((row) => {
                                    const urg = URGENCY_META[row.estado_urgencia] || URGENCY_META.OK
                                    const conf = CONFIANZA_META[row.confianza] || CONFIANZA_META.MEDIA
                                    const diffHist = Number(row.stock_estimado || 0) - Number(row.stock_historico || 0)

                                    return (
                                        <tr key={row.producto_id || row.nombre} className="hover:bg-white/[0.025] transition-colors">
                                            <td className="py-3.5 px-4 max-w-[300px]">
                                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${urg.badgeClass}`}>
                                                        {urg.label}
                                                    </span>
                                                    {row.categoria && (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-400">
                                                            {row.categoria}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="font-bold text-white leading-snug">{row.nombre}</div>
                                                <div className="text-xs text-slate-400 mt-0.5">
                                                    {row.ultimo_proveedor || 'Sin proveedor registrado'}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-3">
                                                <div className="flex items-baseline gap-2">
                                                    <span className="text-base font-black text-white tabular-nums">
                                                        {row.stock_estimado} u.
                                                    </span>
                                                    <span className="text-xs text-slate-500 tabular-nums">
                                                        Hist: {row.stock_historico}
                                                        {diffHist !== 0 && (
                                                            <span className={diffHist > 0 ? ' text-emerald-400' : ' text-amber-400'}>
                                                                {' '}({diffHist > 0 ? `+${diffHist}` : diffHist})
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${conf.badgeClass}`}>
                                                        {row.confianza === 'REVISAR' && <AlertTriangle className="inline h-2.5 w-2.5 mr-0.5" />}
                                                        {conf.label}
                                                    </span>
                                                    <span className="text-[10px] text-slate-500">
                                                        {METODO_LABELS[row.metodo_stock] || row.metodo_stock}
                                                    </span>
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-3">
                                                <div className="font-bold text-slate-200 tabular-nums">
                                                    {formatSalesPace(row.ventas_diarias_promedio).label}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs mt-0.5">
                                                    <span className="text-slate-500 tabular-nums">
                                                        7d: {row.vendido_7d} · 30d: {row.vendido_30d}
                                                    </span>
                                                    {row.tendencia_venta === 'ACELERANDO' && (
                                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-300">
                                                            <Flame className="h-3 w-3" /> +{row.aceleracion_pct}%
                                                        </span>
                                                    )}
                                                    {row.tendencia_venta === 'BAJANDO' && (
                                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400">
                                                            <TrendingDown className="h-3 w-3" /> {row.aceleracion_pct}%
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-3">
                                                {row.dias_para_quiebre === null || row.dias_para_quiebre === undefined ? (
                                                    <span className="text-xs text-slate-500 italic">Sin ventas</span>
                                                ) : (
                                                    <div>
                                                        <div className={`font-black tabular-nums ${
                                                            row.dias_para_quiebre <= 3
                                                                ? 'text-rose-400'
                                                                : row.dias_para_quiebre <= 7
                                                                    ? 'text-amber-300'
                                                                    : 'text-emerald-400'
                                                        }`}>
                                                            {row.dias_para_quiebre} días
                                                        </div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {row.dias_para_pedir <= 0
                                                                ? 'Pedir hoy'
                                                                : `Pedir en ${row.dias_para_pedir}d`}
                                                        </div>
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-3">
                                                {Number(row.cantidad_sugerida || 0) > 0 ? (
                                                    <div>
                                                        <div className="font-black text-white tabular-nums">
                                                            {row.cantidad_sugerida} u.
                                                            <span className="text-xs font-semibold text-slate-400 ml-1">
                                                                (pack x{row.bulto_efectivo || 1})
                                                            </span>
                                                        </div>
                                                        <div className="text-xs text-emerald-400 font-bold tabular-nums">
                                                            {formatARS(row.costo_sugerido)}
                                                            {Number(row.margen_pct || 0) > 0 && (
                                                                <span className="text-slate-500 font-normal"> · margen {row.margen_pct}%</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-500">No hace falta</span>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4 text-right">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    {onToggleDraftItem && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onToggleDraftItem(row)}
                                                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-black transition-colors ${
                                                                orderDraft[row.nombre]
                                                                    ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/30'
                                                                    : 'bg-blue-600/20 border-blue-500/35 text-blue-300 hover:bg-blue-600/30'
                                                            }`}
                                                        >
                                                            {orderDraft[row.nombre] ? (
                                                                <>
                                                                    <Check className="h-3.5 w-3.5" />
                                                                    En pedido
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Plus className="h-3.5 w-3.5" />
                                                                    Pedido
                                                                </>
                                                            )}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => onAdjustStock(row)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-blue-600/20 border border-white/10 hover:border-blue-500/40 text-xs font-bold text-slate-200 transition-colors"
                                                    >
                                                        <Sliders className="h-3.5 w-3.5 text-blue-400" />
                                                        Ajustar
                                                    </button>
                                                    {onHideProduct && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onHideProduct(row)}
                                                            title="No mostrar más este producto"
                                                            aria-label={`No mostrar más ${row.nombre}`}
                                                            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors"
                                                        >
                                                            <EyeOff className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                                {!row.ultimo_proveedor && onAssignSupplier && (
                                                    <select
                                                        aria-label={`Asignar proveedor a ${row.nombre}`}
                                                        value=""
                                                        onChange={(e) => { if (e.target.value) onAssignSupplier(row, e.target.value) }}
                                                        className="mt-1.5 max-w-[170px] px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-bold text-amber-200 outline-none"
                                                    >
                                                        <option value="" className="bg-slate-900">Asignar proveedor…</option>
                                                        {availableSuppliers.map((s) => (
                                                            <option key={s} value={s} className="bg-slate-900 text-white">{s}</option>
                                                        ))}
                                                    </select>
                                                )}
                                            </td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {visibleRows.length < filtered.length && (
                <div className="flex justify-center pt-2">
                    <button
                        type="button"
                        onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-black text-white transition-colors"
                    >
                        Cargar {Math.min(PAGE_SIZE, filtered.length - visibleRows.length)} más
                    </button>
                </div>
            )}
        </div>
    )
}

export default UrgencyRadarTab

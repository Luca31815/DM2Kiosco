import React, { useState, useMemo } from 'react'
import {
    Search,
    Plus,
    Minus,
    Trash2,
    Copy,
    Check,
    MessageCircle,
    SlidersHorizontal,
    Sliders,
    Sparkles,
    ShoppingCart,
    CheckCircle2,
    AlertCircle,
    PackagePlus,
    Package,
    EyeOff,
    TrendingUp,
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
    URGENCY_META,
    formatARS,
    formatSalesPace,
    formatOrderQty,
    filterPredictiveProducts,
    groupOrderDraftBySupplier,
    evaluateSupplierOrder,
    buildWhatsAppOrderText,
    buildAllSuppliersOrderText,
} from './reposicionUtils'
import InlineStockEditor from './InlineStockEditor'

const CATALOG_PAGE_SIZE = 30
const EMPTY_SAVING_MAP = {}
const EMPTY_FORMAT_MAP = {}

const PedidoSelectorTab = ({
    products = [],
    orderDraft = {},
    configsMap = {},
    availableSuppliers = [],
    onAddOrUpdateItem,
    onRemoveItem,
    onChangeSupplier,
    onLoadUrgents,
    onClearDraft,
    onEditRules,
    onAdjustStock,
    onQuickAdjustStock,
    savingStockIds = EMPTY_SAVING_MAP,
    qtyFormatMap = EMPTY_FORMAT_MAP,
    onToggleQtyFormat,
    onHideProduct,
}) => {
    const [search, setSearch] = useState('')
    const [filterProv, setFilterProv] = useState('TODOS')
    const [filterCat, setFilterCat] = useState('TODAS')
    const [onlyUrgent, setOnlyUrgent] = useState(false)
    const [visibleLimit, setVisibleLimit] = useState(CATALOG_PAGE_SIZE)
    const [includeTotal, setIncludeTotal] = useState(false)
    const [copiedKey, setCopiedKey] = useState(null)
    const [editingStockKey, setEditingStockKey] = useState(null)

    const productsMap = useMemo(() => {
        const map = new Map()
        for (const p of products) {
            if (p.nombre) map.set(p.nombre, p)
        }
        return map
    }, [products])

    const categoriasList = useMemo(() => {
        const set = new Set()
        for (const p of products) {
            if (p.categoria) set.add(String(p.categoria).trim().toUpperCase())
        }
        return ['TODAS', ...Array.from(set).sort()]
    }, [products])

    const proveedoresCatalogList = useMemo(() => {
        const set = new Set(availableSuppliers)
        for (const p of products) {
            set.add((p.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase())
        }
        return ['TODOS', ...Array.from(set).filter((s) => s !== 'SIN PROVEEDOR').sort(), 'SIN PROVEEDOR']
    }, [products, availableSuppliers])

    const filteredCatalog = useMemo(() => {
        return filterPredictiveProducts(products, {
            search,
            urgencia: onlyUrgent ? 'REQUIERE_ACCION' : 'TODAS',
            proveedor: filterProv,
            categoria: filterCat,
        })
    }, [products, search, onlyUrgent, filterProv, filterCat])

    const visibleCatalog = useMemo(
        () => filteredCatalog.slice(0, visibleLimit),
        [filteredCatalog, visibleLimit]
    )

    const supplierGroups = useMemo(
        () => groupOrderDraftBySupplier(orderDraft, productsMap),
        [orderDraft, productsMap]
    )

    const draftSummary = useMemo(() => {
        let totalSkus = 0
        let totalUnidades = 0
        let totalMonto = 0
        for (const g of supplierGroups) {
            totalSkus += g.totalSkus
            totalUnidades += g.totalUnidades
            totalMonto += g.totalMonto
        }
        return {
            totalProveedores: supplierGroups.length,
            totalSkus,
            totalUnidades,
            totalMonto,
        }
    }, [supplierGroups])

    const supplierOptionsForSelect = useMemo(() => {
        const set = new Set(availableSuppliers)
        for (const g of supplierGroups) {
            set.add(g.proveedor)
        }
        const sorted = Array.from(set)
            .map((s) => String(s || '').trim().toUpperCase())
            .filter((s) => s && s !== 'SIN PROVEEDOR')
            .sort()
        return [...sorted, 'SIN PROVEEDOR']
    }, [availableSuppliers, supplierGroups])

    const markCopied = (key) => {
        setCopiedKey(key)
        setTimeout(() => {
            setCopiedKey((prev) => (prev === key ? null : prev))
        }, 2000)
    }

    const handleCopySupplier = async (group, messageText) => {
        if (!messageText) return
        try {
            await navigator.clipboard.writeText(messageText)
            markCopied(group.proveedor)
            toast.success(`Mensaje para ${group.proveedor} copiado`)
        } catch {
            toast.error('No se pudo copiar al portapapeles')
        }
    }

    const handleCopyAll = async () => {
        const allText = buildAllSuppliersOrderText(supplierGroups, { includeTotal, qtyFormatMap })
        if (!allText) return
        try {
            await navigator.clipboard.writeText(allText)
            markCopied('__ALL__')
            toast.success(`Copiados los ${supplierGroups.length} pedidos separados por proveedor`)
        } catch {
            toast.error('No se pudo copiar al portapapeles')
        }
    }

    const handleClearConfirm = () => {
        if (draftSummary.totalSkus === 0) return
        if (window.confirm(`¿Vaciar los ${draftSummary.totalSkus} productos del pedido armado?`)) {
            onClearDraft()
        }
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start min-w-0">
            {draftSummary.totalSkus > 0 && (
                <button
                    type="button"
                    onClick={() => document.getElementById('pedidos-armados-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="lg:hidden w-full px-4 py-2.5 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-black"
                >
                    Ir a pedidos armados ({draftSummary.totalSkus}) ↓
                </button>
            )}
            {/* Columna Izquierda: Selector de Productos */}
            <section className="lg:col-span-6 min-w-0 space-y-4 rounded-3xl bg-slate-900/90 border border-white/10 p-3.5 sm:p-5 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                            <PackagePlus className="h-5 w-5 text-blue-400" />
                            Elegir Productos
                        </h2>
                        <p className="text-xs text-slate-400">
                            Buscá y sumá productos; se agrupan solos según su proveedor.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={onLoadUrgents}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-black transition-colors"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            Cargar urgentes
                        </button>
                        {draftSummary.totalSkus > 0 && (
                            <button
                                type="button"
                                onClick={handleClearConfirm}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-bold transition-colors"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Vaciar
                            </button>
                        )}
                    </div>
                </div>

                {/* Buscador y filtros */}
                <div className="space-y-2.5">
                    <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value)
                                setVisibleLimit(CATALOG_PAGE_SIZE)
                            }}
                            placeholder="Buscar producto, marca, categoría o proveedor..."
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                            aria-label="Filtrar selector por proveedor"
                            value={filterProv}
                            onChange={(e) => {
                                setFilterProv(e.target.value)
                                setVisibleLimit(CATALOG_PAGE_SIZE)
                            }}
                            className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs font-semibold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                        >
                            {proveedoresCatalogList.map((p) => (
                                <option key={p} value={p} className="bg-slate-900">
                                    {p === 'TODOS' ? 'Todos los proveedores' : p}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filtrar selector por categoría"
                            value={filterCat}
                            onChange={(e) => {
                                setFilterCat(e.target.value)
                                setVisibleLimit(CATALOG_PAGE_SIZE)
                            }}
                            className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs font-semibold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                        >
                            {categoriasList.map((c) => (
                                <option key={c} value={c} className="bg-slate-900">
                                    {c === 'TODAS' ? 'Todas las categorías' : c}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            onClick={() => {
                                setOnlyUrgent((v) => !v)
                                setVisibleLimit(CATALOG_PAGE_SIZE)
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-black border transition-colors ${
                                onlyUrgent
                                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                    : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
                            }`}
                        >
                            {onlyUrgent ? '✓ Solo urgentes' : 'Solo urgentes'}
                        </button>
                    </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>
                        Mostrando <strong className="text-white">{visibleCatalog.length}</strong> de <strong className="text-white">{filteredCatalog.length}</strong>
                    </span>
                    <span>Pack = salto automático de +/-</span>
                </div>

                {/* Lista de productos */}
                <div className="space-y-2 lg:max-h-[68vh] lg:overflow-y-auto custom-scrollbar lg:pr-1">
                    {visibleCatalog.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            No se encontraron productos con ese filtro.
                        </div>
                    ) : (
                        visibleCatalog.map((prod) => {
                            const draftItem = orderDraft[prod.nombre]
                            const isAdded = Boolean(draftItem && Number(draftItem.qty || 0) > 0)
                            const bulto = Math.max(1, Number(prod.bulto_efectivo || 1))
                            const defaultQty = Number(prod.cantidad_sugerida || 0) > 0
                                ? Number(prod.cantidad_sugerida)
                                : bulto
                            const defaultProv = String(prod.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
                            const urg = URGENCY_META[prod.estado_urgencia] || URGENCY_META.OK
                            const leftEditKey = prod.producto_id ? `left:${prod.producto_id}` : null
                            const pace = formatSalesPace(prod.ventas_diarias_promedio)
                            const paceTitle = `Ritmo estimado: ${pace.label} (7d: ${prod.vendido_7d ?? 0} u. · 30d: ${prod.vendido_30d ?? 0} u.)`
                            const draftQtyFmt = isAdded ? formatOrderQty({ ...prod, qty: draftItem.qty }, qtyFormatMap) : null
                            const leftStep = draftQtyFmt && draftQtyFmt.mode === 'pack' ? draftQtyFmt.meta.stepPack : 1

                            return (
                                <div
                                    key={prod.producto_id || prod.nombre}
                                    className={`p-3.5 rounded-2xl border transition-colors flex flex-col gap-2.5 ${
                                        isAdded
                                            ? 'bg-blue-500/[0.08] border-blue-500/35'
                                            : 'bg-slate-950/60 border-white/5 hover:border-white/15'
                                    }`}
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${urg.badgeClass}`}>
                                                    {urg.label}
                                                </span>
                                                <InlineStockEditor
                                                    product={prod}
                                                    fallbackStock={prod.stock_estimado ?? 0}
                                                    isEditing={Boolean(leftEditKey && editingStockKey === leftEditKey)}
                                                    isSaving={Boolean(prod.producto_id && savingStockIds[prod.producto_id])}
                                                    onStartEdit={() => {
                                                        if (leftEditKey) setEditingStockKey(leftEditKey)
                                                    }}
                                                    onCancelEdit={() => setEditingStockKey(null)}
                                                    onSaveStock={onQuickAdjustStock}
                                                />
                                                <span className="text-[10px] text-slate-500">
                                                    Pack x{bulto} · {formatARS(prod.ultimo_costo)}/u
                                                </span>
                                            </div>
                                            <div className="font-bold text-sm text-white leading-snug break-words">
                                                {prod.nombre}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 mt-0.5">
                                                <span>
                                                    {defaultProv}
                                                    {prod.categoria ? ` · ${prod.categoria}` : ''}
                                                </span>
                                                <span
                                                    title={paceTitle}
                                                    className={`inline-flex items-center gap-1 text-[10px] font-bold tabular-nums ${
                                                        pace.isZero ? 'text-slate-500' : 'text-sky-300'
                                                    }`}
                                                >
                                                    <TrendingUp className="h-3 w-3 shrink-0" />
                                                    {pace.isZero ? pace.label : `Vende ${pace.label}`}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-1.5 shrink-0">
                                        {onAdjustStock && prod.producto_id && (
                                            <button
                                                type="button"
                                                onClick={() => onAdjustStock(prod)}
                                                title="Calibrar stock, merma, pack o proveedor"
                                                aria-label={`Calibrar ${prod.nombre}`}
                                                className="p-2 rounded-xl bg-slate-800/80 hover:bg-blue-500/20 border border-white/10 hover:border-blue-500/40 text-slate-400 hover:text-blue-300 transition-colors"
                                            >
                                                <Sliders className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        {onHideProduct && (
                                            <button
                                                type="button"
                                                onClick={() => onHideProduct(prod)}
                                                title="No mostrar más este producto"
                                                aria-label={`No mostrar más ${prod.nombre}`}
                                                className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors"
                                            >
                                                <EyeOff className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        {!isAdded ? (
                                            <button
                                                type="button"
                                                onClick={() => onAddOrUpdateItem(prod.nombre, defaultProv, defaultQty)}
                                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shrink-0 transition-colors shadow-sm shadow-blue-600/20"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Agregar ({defaultQty})
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => onRemoveItem(prod.nombre)}
                                                aria-label={`Quitar ${prod.nombre} del pedido`}
                                                className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 shrink-0 transition-colors"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        </div>
                                    </div>

                                    {isAdded && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">
                                                    Para:
                                                </span>
                                                <select
                                                    aria-label={`Proveedor asignado para ${prod.nombre}`}
                                                    value={draftItem.proveedor}
                                                    onChange={(e) => onChangeSupplier(prod.nombre, e.target.value)}
                                                    className="min-w-0 flex-1 max-w-[210px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs font-bold text-blue-300 outline-none focus:ring-1 focus:ring-blue-500"
                                                >
                                                    {supplierOptionsForSelect.map((s) => (
                                                        <option key={s} value={s} className="bg-slate-900 text-white">
                                                            {s}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                {draftQtyFmt?.meta?.supportsPack && onToggleQtyFormat && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onToggleQtyFormat(prod.nombre)}
                                                        title={draftQtyFmt.mode === 'pack'
                                                            ? 'Modo pack/cartón en el mensaje. Tocá para pasar a unidades normales.'
                                                            : 'Modo unidades normales. Tocá para volver a pack/cartón.'}
                                                        aria-label={`Cambiar formato de pedido para ${prod.nombre}`}
                                                        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px] font-black tabular-nums transition-colors ${
                                                            draftQtyFmt.mode === 'pack'
                                                                ? 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/35 text-indigo-200'
                                                                : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-300'
                                                        }`}
                                                    >
                                                        <Package className="h-3 w-3 shrink-0" />
                                                        {draftQtyFmt.token}
                                                    </button>
                                                )}
                                                <div className="flex items-center rounded-xl bg-slate-900 border border-white/10 p-0.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const next = Math.max(0, Number(draftItem.qty) - leftStep)
                                                            if (next <= 0) onRemoveItem(prod.nombre)
                                                            else onAddOrUpdateItem(prod.nombre, draftItem.proveedor, next)
                                                        }}
                                                        aria-label={`Restar ${leftStep} a ${prod.nombre}`}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                                    >
                                                        <Minus className="h-3.5 w-3.5" />
                                                    </button>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        aria-label={`Cantidad en pedido para ${prod.nombre}`}
                                                        value={draftItem.qty}
                                                        onChange={(e) => {
                                                            const val = Math.max(0, Math.round(Number(e.target.value || 0)))
                                                            if (val <= 0) onRemoveItem(prod.nombre)
                                                            else onAddOrUpdateItem(prod.nombre, draftItem.proveedor, val)
                                                        }}
                                                        className="w-14 text-center bg-transparent text-sm font-black text-white tabular-nums outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => onAddOrUpdateItem(prod.nombre, draftItem.proveedor, Number(draftItem.qty) + leftStep)}
                                                        aria-label={`Sumar ${leftStep} a ${prod.nombre}`}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })
                    )}

                    {visibleCatalog.length < filteredCatalog.length && (
                        <div className="pt-2 flex justify-center">
                            <button
                                type="button"
                                onClick={() => setVisibleLimit((v) => v + CATALOG_PAGE_SIZE)}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-black text-white transition-colors"
                            >
                                Ver {Math.min(CATALOG_PAGE_SIZE, filteredCatalog.length - visibleCatalog.length)} más
                            </button>
                        </div>
                    )}
                </div>
            </section>

            {/* Columna Derecha: Mensajes separados por Proveedor */}
            <section id="pedidos-armados-panel" className="lg:col-span-6 min-w-0 space-y-4">
                <div className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                            <ShoppingCart className="h-5 w-5 text-emerald-400" />
                            Pedidos Separados por Proveedor
                        </h2>
                        <p className="text-xs text-slate-400 tabular-nums">
                            {draftSummary.totalProveedores} proveedores · {draftSummary.totalSkus} productos · {draftSummary.totalUnidades} u. · {formatARS(draftSummary.totalMonto)} aprox.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includeTotal}
                                onChange={(e) => setIncludeTotal(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-white/20 bg-slate-800 text-blue-500"
                            />
                            Incluir total $
                        </label>

                        {supplierGroups.length >= 2 && (
                            <button
                                type="button"
                                onClick={handleCopyAll}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-colors shadow-lg shadow-emerald-600/20"
                            >
                                {copiedKey === '__ALL__' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                {copiedKey === '__ALL__' ? 'Copiados todos' : 'Copiar todos'}
                            </button>
                        )}
                    </div>
                </div>

                {supplierGroups.length === 0 ? (
                    <div className="rounded-3xl bg-slate-900/70 border border-dashed border-white/15 p-10 text-center space-y-3">
                        <ShoppingCart className="h-10 w-10 text-slate-500 mx-auto" />
                        <h3 className="text-base font-black text-white">Todavía no agregaste productos</h3>
                        <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                            Tocá <strong>+ Agregar</strong> en la lista de la izquierda (o usá <strong>Cargar urgentes</strong>) y acá te armamos el mensaje separado para cada proveedor listo para copiar y pegar.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {supplierGroups.map((group) => {
                            const cfg = configsMap[group.proveedor] || null
                            const evaluation = evaluateSupplierOrder(group.items, cfg)
                            const messageText = buildWhatsAppOrderText(group.proveedor, group.items, group.totalMonto, { includeTotal, qtyFormatMap })
                            const phone = cfg?.telefono_whatsapp ? String(cfg.telefono_whatsapp).replace(/[^\d]/g, '') : ''
                            const whatsappUrl = phone && messageText
                                ? `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`
                                : null
                            const isCopied = copiedKey === group.proveedor

                            return (
                                <article
                                    key={group.proveedor}
                                    className="rounded-3xl bg-slate-900/95 border border-white/10 shadow-xl overflow-hidden"
                                >
                                    <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                                        <div className="min-w-0">
                                            <h3 className="text-base font-black text-white truncate">{group.proveedor}</h3>
                                            <div className="text-xs text-slate-400 tabular-nums">
                                                {group.totalSkus} productos · {group.totalUnidades} u. · <strong className="text-emerald-400">{formatARS(group.totalMonto)}</strong>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => onEditRules(group.proveedor)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-200 transition-colors"
                                        >
                                            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
                                            Reglas
                                        </button>
                                    </div>

                                    {/* Progreso contra mínimos si tiene reglas */}
                                    {evaluation.hasRules && (
                                        <div className="px-5 py-3 bg-slate-950/50 border-b border-white/5 space-y-2">
                                            {evaluation.rules.map((rule) => (
                                                <div key={rule.key} className="space-y-1">
                                                    <div className="flex items-center justify-between text-[11px]">
                                                        <span className="font-bold text-slate-300 flex items-center gap-1">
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
                                                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                                                        <div
                                                            className={`h-full rounded-full ${rule.cumplida ? 'bg-emerald-500' : 'bg-amber-400'}`}
                                                            style={{ width: `${rule.pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Ítems editables */}
                                    <div className="divide-y divide-white/5 max-h-60 overflow-y-auto custom-scrollbar">
                                        {group.items.map((item) => {
                                            const fullProd = productsMap.get(item.nombre) || null
                                            const itemUrg = URGENCY_META[fullProd?.estado_urgencia || item.estado_urgencia] || URGENCY_META.OK
                                            const rightEditKey = fullProd?.producto_id ? `right:${fullProd.producto_id}` : null
                                            const pace = fullProd ? formatSalesPace(fullProd.ventas_diarias_promedio) : null
                                            const paceTitle = fullProd && pace
                                                ? `Ritmo estimado: ${pace.label} (7d: ${fullProd.vendido_7d ?? 0} u. · 30d: ${fullProd.vendido_30d ?? 0} u.)`
                                                : ''
                                            const rightQtyFmt = formatOrderQty(item, qtyFormatMap)
                                            const step = rightQtyFmt.mode === 'pack' ? rightQtyFmt.meta.stepPack : 1
                                            return (
                                                <div key={item.nombre} className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className={`h-2 w-2 rounded-full shrink-0 ${itemUrg.dotClass}`} title={itemUrg.label} />
                                                            <div className="font-bold text-slate-200 truncate">{item.nombre}</div>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            <InlineStockEditor
                                                                product={fullProd}
                                                                fallbackStock={item.stock_estimado ?? 0}
                                                                isEditing={Boolean(rightEditKey && editingStockKey === rightEditKey)}
                                                                isSaving={Boolean(fullProd?.producto_id && savingStockIds[fullProd.producto_id])}
                                                                onStartEdit={() => {
                                                                    if (rightEditKey) setEditingStockKey(rightEditKey)
                                                                }}
                                                                onCancelEdit={() => setEditingStockKey(null)}
                                                                onSaveStock={onQuickAdjustStock}
                                                            />
                                                            {pace && (
                                                                <span
                                                                    title={paceTitle}
                                                                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold tabular-nums ${
                                                                        pace.isZero ? 'text-slate-500' : 'text-sky-300'
                                                                    }`}
                                                                >
                                                                    <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                                                                    {pace.shortLabel}
                                                                </span>
                                                            )}
                                                            <select
                                                                aria-label={`Mover ${item.nombre} a otro proveedor`}
                                                                value={item.proveedor}
                                                                onChange={(e) => onChangeSupplier(item.nombre, e.target.value)}
                                                                className="max-w-[140px] sm:max-w-[165px] truncate px-2 py-0.5 rounded bg-slate-950 border border-white/10 text-[10px] font-bold text-slate-400 hover:text-white outline-none"
                                                            >
                                                                {supplierOptionsForSelect.map((s) => (
                                                                    <option key={s} value={s} className="bg-slate-900 text-white">
                                                                        {s}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                            <span className="text-[11px] text-slate-500 tabular-nums">
                                                                {formatARS(item.subtotal)}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                                                        {rightQtyFmt.meta.supportsPack && onToggleQtyFormat && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onToggleQtyFormat(item.nombre)}
                                                                title={rightQtyFmt.mode === 'pack'
                                                                    ? 'Modo pack/cartón en el mensaje. Tocá para pasar a unidades normales.'
                                                                    : 'Modo unidades normales. Tocá para volver a pack/cartón.'}
                                                                aria-label={`Cambiar formato de pedido para ${item.nombre}`}
                                                                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10px] font-black tabular-nums transition-colors ${
                                                                    rightQtyFmt.mode === 'pack'
                                                                        ? 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/35 text-indigo-200'
                                                                        : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-300'
                                                                }`}
                                                            >
                                                                <Package className="h-3 w-3 shrink-0" />
                                                                {rightQtyFmt.token}
                                                            </button>
                                                        )}
                                                        {onAdjustStock && fullProd?.producto_id && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onAdjustStock(fullProd)}
                                                                title="Calibrar stock, merma, pack o proveedor"
                                                                aria-label={`Calibrar ${item.nombre}`}
                                                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-300 hover:bg-blue-500/10 transition-colors"
                                                            >
                                                                <Sliders className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <div className="flex items-center rounded-lg bg-slate-950/80 border border-white/10 p-0.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const next = Math.max(0, item.qty - step)
                                                                    if (next <= 0) onRemoveItem(item.nombre)
                                                                    else onAddOrUpdateItem(item.nombre, item.proveedor, next)
                                                                }}
                                                                aria-label={`Restar a ${item.nombre}`}
                                                                className="p-1 rounded text-slate-400 hover:text-white"
                                                            >
                                                                <Minus className="h-3 w-3" />
                                                            </button>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                aria-label={`Cantidad de ${item.nombre}`}
                                                                value={item.qty}
                                                                onChange={(e) => {
                                                                    const v = Math.max(0, Math.round(Number(e.target.value || 0)))
                                                                    if (v <= 0) onRemoveItem(item.nombre)
                                                                    else onAddOrUpdateItem(item.nombre, item.proveedor, v)
                                                                }}
                                                                className="w-11 text-center bg-transparent text-xs font-black text-white tabular-nums outline-none"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => onAddOrUpdateItem(item.nombre, item.proveedor, item.qty + step)}
                                                                aria-label={`Sumar a ${item.nombre}`}
                                                                className="p-1 rounded text-slate-400 hover:text-white"
                                                            >
                                                                <Plus className="h-3 w-3" />
                                                            </button>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => onRemoveItem(item.nombre)}
                                                            aria-label={`Quitar ${item.nombre}`}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>

                                    {/* Vista previa lista para copiar y pegar */}
                                    <div className="p-4 bg-slate-950/75 border-t border-white/10 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                                Mensaje listo para copiar y pegar
                                            </span>
                                        </div>
                                        <pre className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 text-xs text-slate-200 font-sans whitespace-pre-wrap break-words leading-relaxed select-all">
                                            {messageText}
                                        </pre>
                                        <div className="flex flex-wrap items-center justify-end gap-2">
                                            {whatsappUrl && (
                                                <a
                                                    href={whatsappUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-black transition-colors"
                                                >
                                                    <MessageCircle className="h-3.5 w-3.5" />
                                                    Abrir WhatsApp
                                                </a>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleCopySupplier(group, messageText)}
                                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition-all shadow-lg ${
                                                    isCopied
                                                        ? 'bg-emerald-600 text-white shadow-emerald-600/25'
                                                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/25'
                                                }`}
                                            >
                                                {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                                {isCopied ? '¡Copiado!' : `Copiar pedido ${group.proveedor}`}
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>
        </div>
    )
}

export default PedidoSelectorTab

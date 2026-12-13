import React, { useState, useMemo, useCallback, useEffect } from 'react'
import {
    ClipboardList,
    Flame,
    AlertOctagon,
    Clock,
    ShoppingBag,
    HelpCircle,
    Loader2,
    RefreshCw,
    EyeOff,
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
    usePredictiveStock,
    useProveedoresConfig,
    useProveedores,
    invalidatePredictiveStock,
    invalidateProveedoresConfig,
} from '../hooks/useData'
import * as api from '../services/api'
import ProveedorOrderBuilder from './reposicion/ProveedorOrderBuilder'
import UrgencyRadarTab from './reposicion/UrgencyRadarTab'
import PedidoSelectorTab from './reposicion/PedidoSelectorTab'
import StockAjusteModal from './reposicion/StockAjusteModal'
import ProveedorReglasModal from './reposicion/ProveedorReglasModal'
import ProductosOcultosModal from './reposicion/ProductosOcultosModal'

const ORDER_DRAFT_STORAGE_KEY = 'dm2_reposicion_pedido_draft_v1'
const QTY_FORMAT_STORAGE_KEY = 'dm2_reposicion_qty_format_v1'
const NO_SUPPLIER = 'SIN PROVEEDOR'

const CALC_MODES = [
    {
        id: 'auto',
        label: 'Inteligente (Recomendado)',
        desc: 'Usa tu último conteo físico si es reciente; si no, mira tus últimas 2 compras (o la última si la anterior fue hace más de 2 meses).',
    },
    {
        id: 'ultimas_2',
        label: 'Últimas 2 compras',
        desc: 'Calcula el stock mirando solo lo que entró en las últimas 2 compras menos lo que se vendió desde entonces, limpiando errores viejos.',
    },
    {
        id: 'ultima_1',
        label: 'Última compra',
        desc: 'Ideal si querés un control ultra estricto: mira solo desde la última vez que compraste el producto.',
    },
    {
        id: 'historico',
        label: 'Histórico completo',
        desc: 'Suma todos los movimientos desde el principio (puede arrastrar mermas o vencidos no anotados).',
    },
]

const normSupplier = (value) => {
    const clean = String(value || '').trim().toUpperCase()
    return clean && clean !== NO_SUPPLIER ? clean : ''
}

const ReposicionView = () => {
    const [modo, setModo] = useState('auto')
    const [activeTab, setActiveTab] = useState('proveedores')
    const [showHelp, setShowHelp] = useState(false)
    const [adjustingProduct, setAdjustingProduct] = useState(null)
    const [editingSupplierRules, setEditingSupplierRules] = useState(null)
    const [showHiddenModal, setShowHiddenModal] = useState(false)
    const [optimisticHidden, setOptimisticHidden] = useState({})
    const [optimisticSupplier, setOptimisticSupplier] = useState({})
    const [optimisticStock, setOptimisticStock] = useState({})
    const [savingStockIds, setSavingStockIds] = useState({})
    const [optimisticPriorities, setOptimisticPriorities] = useState({})
    const [orderDraft, setOrderDraft] = useState(() => {
        try {
            const raw = localStorage.getItem(ORDER_DRAFT_STORAGE_KEY)
            return raw ? JSON.parse(raw) : {}
        } catch {
            return {}
        }
    })
    const [qtyFormatMap, setQtyFormatMap] = useState(() => {
        try {
            const raw = localStorage.getItem(QTY_FORMAT_STORAGE_KEY)
            return raw ? JSON.parse(raw) : {}
        } catch {
            return {}
        }
    })

    useEffect(() => {
        try {
            localStorage.setItem(ORDER_DRAFT_STORAGE_KEY, JSON.stringify(orderDraft))
        } catch {
            /* storage unavailable */
        }
    }, [orderDraft])

    useEffect(() => {
        try {
            localStorage.setItem(QTY_FORMAT_STORAGE_KEY, JSON.stringify(qtyFormatMap))
        } catch {
            /* storage unavailable */
        }
    }, [qtyFormatMap])

    const handleToggleQtyFormat = useCallback((nombre) => {
        if (!nombre) return
        setQtyFormatMap((prev) => {
            const next = { ...prev }
            if (next[nombre] === 'units') {
                delete next[nombre]
            } else {
                next[nombre] = 'units'
            }
            return next
        })
    }, [])

    const { data: rawProducts, loading, mutate } = usePredictiveStock({ modo })
    const { data: configsList } = useProveedoresConfig()
    const { data: proveedoresList } = useProveedores({ pageSize: 200 })

    // Al llegar datos frescos del servidor, los overrides vinculados a una referencia previa expiran solos
    const products = useMemo(() => {
        return (rawProducts || []).map((p) => {
            const hiddenEntry = optimisticHidden[p.producto_id]
            const hidden = hiddenEntry && hiddenEntry.baseRef === rawProducts
                ? hiddenEntry.val
                : Boolean(p.ocultar_en_reposicion)
            const supEntry = optimisticSupplier[p.producto_id]
            const hasSupplierOverride = Boolean(supEntry && supEntry.baseRef === rawProducts)
            const stockEntry = optimisticStock[p.producto_id]
            const hasStockOverride = Boolean(stockEntry && stockEntry.baseRef === rawProducts)
            return {
                ...p,
                ocultar_en_reposicion: hidden,
                ultimo_proveedor: hasSupplierOverride ? (supEntry.val || null) : p.ultimo_proveedor,
                stock_estimado: hasStockOverride ? stockEntry.val : p.stock_estimado,
            }
        })
    }, [rawProducts, optimisticHidden, optimisticSupplier, optimisticStock])

    const activeProducts = useMemo(() => products.filter((p) => !p.ocultar_en_reposicion), [products])
    const hiddenProducts = useMemo(() => products.filter((p) => p.ocultar_en_reposicion), [products])

    const configsMap = useMemo(() => {
        const map = {}
        for (const cfg of configsList || []) {
            if (cfg.proveedor) {
                map[String(cfg.proveedor).trim().toUpperCase()] = cfg
            }
        }
        return map
    }, [configsList])

    const priorityMap = useMemo(() => {
        const map = {}
        for (const cfg of configsList || []) {
            if (cfg.proveedor) {
                map[String(cfg.proveedor).trim().toUpperCase()] = Number(cfg.orden_prioridad ?? 100)
            }
        }
        for (const [prov, entry] of Object.entries(optimisticPriorities)) {
            if (entry && entry.baseRef === configsList) {
                map[prov] = entry.val
            }
        }
        return map
    }, [configsList, optimisticPriorities])

    const availableSuppliers = useMemo(() => {
        const set = new Set()
        for (const p of proveedoresList || []) {
            if (p.nombre) set.add(String(p.nombre).trim().toUpperCase())
        }
        for (const p of rawProducts || []) {
            if (p.ultimo_proveedor) set.add(String(p.ultimo_proveedor).trim().toUpperCase())
        }
        for (const cfg of configsList || []) {
            if (cfg.proveedor) set.add(String(cfg.proveedor).trim().toUpperCase())
        }
        set.delete(NO_SUPPLIER)
        return Array.from(set).filter(Boolean).sort()
    }, [proveedoresList, rawProducts, configsList])

    // ---- Borrador de pedido ----
    const handleAddOrUpdateDraftItem = useCallback((nombre, proveedor, qty) => {
        if (!nombre) return
        const cleanProv = String(proveedor || NO_SUPPLIER).trim().toUpperCase() || NO_SUPPLIER
        const cleanQty = Math.max(1, Math.round(Number(qty || 1)))
        setOrderDraft((prev) => ({
            ...prev,
            [nombre]: { nombre, proveedor: cleanProv, qty: cleanQty },
        }))
    }, [])

    const handleRemoveDraftItem = useCallback((nombre) => {
        if (!nombre) return
        setOrderDraft((prev) => {
            if (!prev[nombre]) return prev
            const next = { ...prev }
            delete next[nombre]
            return next
        })
    }, [])

    const handleChangeDraftSupplier = useCallback((nombre, newProveedor) => {
        if (!nombre) return
        const cleanProv = String(newProveedor || NO_SUPPLIER).trim().toUpperCase() || NO_SUPPLIER
        setOrderDraft((prev) => {
            if (!prev[nombre]) return prev
            return { ...prev, [nombre]: { ...prev[nombre], proveedor: cleanProv } }
        })
    }, [])

    const handleToggleDraftFromRadar = useCallback((prod) => {
        if (!prod?.nombre) return
        setOrderDraft((prev) => {
            if (prev[prod.nombre]) {
                const next = { ...prev }
                delete next[prod.nombre]
                toast.success(`${prod.nombre} quitado del pedido`)
                return next
            }
            const qty = Number(prod.cantidad_sugerida || 0) > 0
                ? Number(prod.cantidad_sugerida)
                : Math.max(1, Number(prod.bulto_efectivo || 1))
            const prov = String(prod.ultimo_proveedor || NO_SUPPLIER).trim().toUpperCase() || NO_SUPPLIER
            toast.success(`${prod.nombre} (${qty} u.) sumado a ${prov}`)
            return { ...prev, [prod.nombre]: { nombre: prod.nombre, proveedor: prov, qty } }
        })
    }, [])

    const handleLoadUrgentsToDraft = useCallback(() => {
        const urgentProducts = activeProducts.filter((p) =>
            ['CRITICO', 'REPONER_PRONTO'].includes(p.estado_urgencia)
        )
        if (urgentProducts.length === 0) {
            toast('No hay productos críticos ni por reponer pronto ahora')
            return
        }
        setOrderDraft((prev) => {
            const next = { ...prev }
            for (const p of urgentProducts) {
                if (next[p.nombre]) continue
                const qty = Number(p.cantidad_sugerida || 0) > 0
                    ? Number(p.cantidad_sugerida)
                    : Math.max(1, Number(p.bulto_efectivo || 1))
                const prov = String(p.ultimo_proveedor || NO_SUPPLIER).trim().toUpperCase() || NO_SUPPLIER
                next[p.nombre] = { nombre: p.nombre, proveedor: prov, qty }
            }
            return next
        })
        toast.success(`Cargados ${urgentProducts.length} productos urgentes al selector`)
    }, [activeProducts])

    const handleClearDraft = useCallback(() => {
        setOrderDraft({})
        toast.success('Pedido vaciado')
    }, [])

    // ---- Ocultar / restaurar ----
    const handleHideProduct = useCallback(async (prod) => {
        if (!prod?.producto_id) return
        setOptimisticHidden((prev) => ({ ...prev, [prod.producto_id]: { val: true, baseRef: rawProducts } }))
        setOrderDraft((prev) => {
            if (!prev[prod.nombre]) return prev
            const next = { ...prev }
            delete next[prod.nombre]
            return next
        })
        try {
            await api.toggleOcultarProductoReposicion(prod.producto_id, true)
            toast.success('Ocultado. Lo podés volver a agregar desde Ocultos')
            invalidatePredictiveStock()
        } catch (err) {
            setOptimisticHidden((prev) => {
                const next = { ...prev }
                delete next[prod.producto_id]
                return next
            })
            toast.error(err?.message || 'No se pudo ocultar el producto')
        }
    }, [rawProducts])

    const handleRestoreProduct = useCallback(async (prod) => {
        if (!prod?.producto_id) return
        setOptimisticHidden((prev) => ({ ...prev, [prod.producto_id]: { val: false, baseRef: rawProducts } }))
        try {
            await api.toggleOcultarProductoReposicion(prod.producto_id, false)
            toast.success(`${prod.nombre} volvió a la lista`)
            invalidatePredictiveStock()
        } catch (err) {
            setOptimisticHidden((prev) => {
                const next = { ...prev }
                delete next[prod.producto_id]
                return next
            })
            toast.error(err?.message || 'No se pudo volver a mostrar el producto')
        }
    }, [rawProducts])

    // ---- Proveedor de productos sin proveedor ----
    const handleAssignSupplier = useCallback(async (prod, proveedor) => {
        if (!prod?.producto_id) return
        const clean = normSupplier(proveedor)
        setOptimisticSupplier((prev) => ({ ...prev, [prod.producto_id]: { val: clean, baseRef: rawProducts } }))
        setOrderDraft((prev) => {
            if (!prev[prod.nombre]) return prev
            return { ...prev, [prod.nombre]: { ...prev[prod.nombre], proveedor: clean || NO_SUPPLIER } }
        })
        try {
            await api.asignarProveedorProducto(prod.producto_id, clean || null)
            toast.success(clean ? `${prod.nombre} asignado a ${clean}` : `${prod.nombre} quedó sin proveedor`)
            invalidatePredictiveStock()
        } catch (err) {
            setOptimisticSupplier((prev) => {
                const next = { ...prev }
                delete next[prod.producto_id]
                return next
            })
            toast.error(err?.message || 'No se pudo asignar el proveedor')
        }
    }, [rawProducts])

    // ---- Recuento rápido inline de stock físico ----
    const handleQuickStockRecount = useCallback(async (prod, newQty) => {
        if (!prod?.producto_id) return false
        const parsed = Number(newQty)
        if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
            toast.error('Ingresá un número entero mayor o igual a 0')
            return false
        }
        const pid = prod.producto_id
        setSavingStockIds((prev) => ({ ...prev, [pid]: true }))
        try {
            await api.registrarAjusteAlmacen({
                producto_id: pid,
                tipo: 'RECUENTO',
                cantidad: parsed,
                motivo: 'Recuento rápido desde Armar Pedido',
            })
            setOptimisticStock((prev) => ({ ...prev, [pid]: { val: parsed, baseRef: rawProducts } }))
            toast.success(`Stock de ${prod.nombre} actualizado a ${parsed} u.`)
            invalidatePredictiveStock()
            return true
        } catch (err) {
            toast.error(err?.message || 'No se pudo actualizar el stock')
            return false
        } finally {
            setSavingStockIds((prev) => {
                if (!prev[pid]) return prev
                const next = { ...prev }
                delete next[pid]
                return next
            })
        }
    }, [rawProducts])

    // ---- Prioridad de proveedores ----
    const handleMoveSupplierPriority = useCallback(async (orderedSuppliers, index, direction) => {
        const target = index + direction
        if (target < 0 || target >= orderedSuppliers.length) return
        const reordered = [...orderedSuppliers]
        const [moved] = reordered.splice(index, 1)
        reordered.splice(target, 0, moved)
        const ordenes = reordered.map((proveedor, i) => ({ proveedor, orden_prioridad: (i + 1) * 10 }))
        const optimistic = {}
        for (const o of ordenes) optimistic[o.proveedor] = { val: o.orden_prioridad, baseRef: configsList }
        setOptimisticPriorities((prev) => ({ ...prev, ...optimistic }))
        try {
            await api.actualizarPrioridadesProveedores(ordenes)
            invalidateProveedoresConfig()
        } catch (err) {
            setOptimisticPriorities({})
            toast.error(err?.message || 'No se pudo guardar el orden de proveedores')
        }
    }, [configsList])

    const draftCount = Object.keys(orderDraft).length

    const kpis = useMemo(() => {
        let criticos = 0
        let pronto = 0
        let acelerando = 0
        const urgentProvs = new Set()

        for (const p of activeProducts) {
            if (p.estado_urgencia === 'CRITICO') {
                criticos += 1
                if (p.ultimo_proveedor) urgentProvs.add(p.ultimo_proveedor)
            } else if (p.estado_urgencia === 'REPONER_PRONTO') {
                pronto += 1
                if (p.ultimo_proveedor) urgentProvs.add(p.ultimo_proveedor)
            } else if (p.estado_urgencia === 'ACELERANDO') {
                acelerando += 1
            }
        }

        return { criticos, pronto, acelerando, proveedoresConPedido: urgentProvs.size }
    }, [activeProducts])

    const currentModeMeta = CALC_MODES.find((m) => m.id === modo) || CALC_MODES[0]

    const tabClass = (id) =>
        `inline-flex items-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all ${
            activeTab === id
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                : 'text-slate-400 hover:text-white'
        }`

    return (
        <div className="space-y-4 sm:space-y-6 animate-fade-in min-w-0">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                <div className="space-y-1 min-w-0">
                    <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5 sm:gap-3">
                        <ClipboardList className="h-6 w-6 sm:h-8 sm:w-8 text-blue-400 shrink-0" />
                        <span className="truncate">Plan de Compras &amp; Almacén</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-400 font-medium">
                        Qué se vende rápido, qué stock real te queda y qué pedirle hoy a cada proveedor.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label="Modo de cálculo de stock"
                        value={modo}
                        onChange={(e) => setModo(e.target.value)}
                        className="min-w-0 max-w-full px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-slate-900 border border-white/10 text-xs sm:text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                    >
                        {CALC_MODES.map((m) => (
                            <option key={m.id} value={m.id} className="bg-slate-900">
                                Cálculo: {m.label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => setShowHelp((v) => !v)}
                        aria-label="Cómo se calcula"
                        className={`p-2 sm:p-2.5 rounded-2xl border transition-colors ${
                            showHelp
                                ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                                : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                        }`}
                    >
                        <HelpCircle className="h-5 w-5" />
                    </button>

                    <button
                        type="button"
                        onClick={() => mutate()}
                        disabled={loading}
                        aria-label="Actualizar cálculo"
                        className="p-2 sm:p-2.5 rounded-2xl bg-slate-900 border border-white/10 text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                    >
                        <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </header>

            {showHelp && (
                <div className="p-3 sm:p-4 rounded-2xl bg-blue-500/10 border border-blue-500/25 text-xs sm:text-sm text-slate-200 space-y-1">
                    <div className="font-black text-blue-300">Modo activo: {currentModeMeta.label}</div>
                    <p className="text-slate-300">{currentModeMeta.desc}</p>
                    <p className="text-slate-400 text-xs pt-1">
                        Tip: El ritmo de venta le da más peso a los últimos 7 días que al promedio del mes, así detecta al toque cuando algo empieza a volar (como helados o bebidas).
                    </p>
                </div>
            )}

            {/* KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-rose-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-rose-400 mb-1.5">
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider">Críticos</span>
                        <AlertOctagon className="h-4 w-4" />
                    </div>
                    <div className="text-xl sm:text-3xl font-black text-white tabular-nums">{kpis.criticos}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Se quedan sin stock en ≤ 2 días</div>
                </div>

                <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-amber-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-amber-400 mb-1.5">
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider">Reponer pronto</span>
                        <Clock className="h-4 w-4" />
                    </div>
                    <div className="text-xl sm:text-3xl font-black text-white tabular-nums">{kpis.pronto}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Aguantan entre 3 y 5 días</div>
                </div>

                <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-orange-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-orange-400 mb-1.5">
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider">Volando</span>
                        <Flame className="h-4 w-4" />
                    </div>
                    <div className="text-xl sm:text-3xl font-black text-white tabular-nums">{kpis.acelerando}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Vendiendo +25% vs su mes</div>
                </div>

                <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-blue-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-blue-400 mb-1.5">
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider">Proveedores</span>
                        <ShoppingBag className="h-4 w-4" />
                    </div>
                    <div className="text-xl sm:text-3xl font-black text-white tabular-nums">{kpis.proveedoresConPedido}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Con ítems urgentes hoy</div>
                </div>
            </section>

            {/* Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex flex-wrap bg-slate-900 p-1 rounded-2xl border border-white/10 gap-1 max-w-full">
                    <button type="button" onClick={() => setActiveTab('proveedores')} className={tabClass('proveedores')}>
                        Por Proveedor
                    </button>
                    <button type="button" onClick={() => setActiveTab('selector')} className={tabClass('selector')}>
                        <span>Armar Pedido</span>
                        {draftCount > 0 && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                                activeTab === 'selector'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                                {draftCount}
                            </span>
                        )}
                    </button>
                    <button type="button" onClick={() => setActiveTab('radar')} className={tabClass('radar')}>
                        Lista Completa
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => setShowHiddenModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-2xl bg-slate-900 border border-white/10 text-xs sm:text-sm font-bold text-slate-300 hover:text-white transition-colors"
                >
                    <EyeOff className="h-4 w-4" />
                    Ocultos ({hiddenProducts.length})
                </button>
            </div>

            {loading && activeProducts.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
                    <Loader2 className="h-9 w-9 animate-spin text-blue-500" />
                    <span className="text-sm font-semibold">Calculando rotación, packs y stock real...</span>
                </div>
            ) : activeTab === 'proveedores' ? (
                <ProveedorOrderBuilder
                    products={activeProducts}
                    configsMap={configsMap}
                    priorityMap={priorityMap}
                    availableSuppliers={availableSuppliers}
                    qtyFormatMap={qtyFormatMap}
                    onToggleQtyFormat={handleToggleQtyFormat}
                    onEditRules={(prov) => setEditingSupplierRules(prov)}
                    onAdjustStock={(prod) => setAdjustingProduct(prod)}
                    onHideProduct={handleHideProduct}
                    onAssignSupplier={handleAssignSupplier}
                    onMoveSupplierPriority={handleMoveSupplierPriority}
                />
            ) : activeTab === 'selector' ? (
                <PedidoSelectorTab
                    products={activeProducts}
                    orderDraft={orderDraft}
                    configsMap={configsMap}
                    availableSuppliers={availableSuppliers}
                    onAddOrUpdateItem={handleAddOrUpdateDraftItem}
                    onRemoveItem={handleRemoveDraftItem}
                    onChangeSupplier={handleChangeDraftSupplier}
                    onLoadUrgents={handleLoadUrgentsToDraft}
                    onClearDraft={handleClearDraft}
                    onEditRules={(prov) => setEditingSupplierRules(prov)}
                    onAdjustStock={(prod) => setAdjustingProduct(prod)}
                    onQuickAdjustStock={handleQuickStockRecount}
                    savingStockIds={savingStockIds}
                    qtyFormatMap={qtyFormatMap}
                    onToggleQtyFormat={handleToggleQtyFormat}
                    onHideProduct={handleHideProduct}
                />
            ) : (
                <UrgencyRadarTab
                    products={activeProducts}
                    orderDraft={orderDraft}
                    availableSuppliers={availableSuppliers}
                    onToggleDraftItem={handleToggleDraftFromRadar}
                    onAdjustStock={(prod) => setAdjustingProduct(prod)}
                    onHideProduct={handleHideProduct}
                    onAssignSupplier={handleAssignSupplier}
                />
            )}

            <StockAjusteModal
                isOpen={Boolean(adjustingProduct)}
                onClose={() => setAdjustingProduct(null)}
                product={adjustingProduct}
                availableSuppliers={availableSuppliers}
                onAssignSupplier={handleAssignSupplier}
            />

            <ProveedorReglasModal
                isOpen={Boolean(editingSupplierRules)}
                onClose={() => setEditingSupplierRules(null)}
                proveedor={editingSupplierRules}
                initialConfig={editingSupplierRules ? configsMap[editingSupplierRules] : null}
            />

            <ProductosOcultosModal
                isOpen={showHiddenModal}
                onClose={() => setShowHiddenModal(false)}
                hiddenProducts={hiddenProducts}
                onRestore={handleRestoreProduct}
            />
        </div>
    )
}

export default ReposicionView

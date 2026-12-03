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
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import { usePredictiveStock, useProveedoresConfig, useProveedores } from '../hooks/useData'
import ProveedorOrderBuilder from './reposicion/ProveedorOrderBuilder'
import UrgencyRadarTab from './reposicion/UrgencyRadarTab'
import PedidoSelectorTab from './reposicion/PedidoSelectorTab'
import StockAjusteModal from './reposicion/StockAjusteModal'
import ProveedorReglasModal from './reposicion/ProveedorReglasModal'

const ORDER_DRAFT_STORAGE_KEY = 'dm2_reposicion_pedido_draft_v1'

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

const ReposicionView = () => {
    const [modo, setModo] = useState('auto')
    const [activeTab, setActiveTab] = useState('proveedores')
    const [showHelp, setShowHelp] = useState(false)
    const [adjustingProduct, setAdjustingProduct] = useState(null)
    const [editingSupplierRules, setEditingSupplierRules] = useState(null)
    const [orderDraft, setOrderDraft] = useState(() => {
        try {
            const raw = localStorage.getItem(ORDER_DRAFT_STORAGE_KEY)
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

    const { data: products, loading, mutate } = usePredictiveStock({ modo })
    const { data: configsList } = useProveedoresConfig()
    const { data: proveedoresList } = useProveedores({ pageSize: 200 })

    const configsMap = useMemo(() => {
        const map = {}
        for (const cfg of configsList || []) {
            if (cfg.proveedor) {
                map[String(cfg.proveedor).trim().toUpperCase()] = cfg
            }
        }
        return map
    }, [configsList])

    const availableSuppliers = useMemo(() => {
        const set = new Set()
        for (const p of proveedoresList || []) {
            if (p.nombre) set.add(String(p.nombre).trim().toUpperCase())
        }
        for (const p of products || []) {
            if (p.ultimo_proveedor) set.add(String(p.ultimo_proveedor).trim().toUpperCase())
        }
        for (const cfg of configsList || []) {
            if (cfg.proveedor) set.add(String(cfg.proveedor).trim().toUpperCase())
        }
        return Array.from(set).filter(Boolean).sort()
    }, [proveedoresList, products, configsList])

    const handleAddOrUpdateDraftItem = useCallback((nombre, proveedor, qty) => {
        if (!nombre) return
        const cleanProv = String(proveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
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
        const cleanProv = String(newProveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
        setOrderDraft((prev) => {
            if (!prev[nombre]) return prev
            return {
                ...prev,
                [nombre]: { ...prev[nombre], proveedor: cleanProv },
            }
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
            const prov = String(prod.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
            toast.success(`${prod.nombre} (${qty} u.) sumado a ${prov}`)
            return {
                ...prev,
                [prod.nombre]: { nombre: prod.nombre, proveedor: prov, qty },
            }
        })
    }, [])

    const handleLoadUrgentsToDraft = useCallback(() => {
        const urgentProducts = (products || []).filter((p) =>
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
                const prov = String(p.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
                next[p.nombre] = { nombre: p.nombre, proveedor: prov, qty }
            }
            return next
        })
        toast.success(`Cargados ${urgentProducts.length} productos urgentes al selector`)
    }, [products])

    const handleClearDraft = useCallback(() => {
        setOrderDraft({})
        toast.success('Pedido vaciado')
    }, [])

    const draftCount = Object.keys(orderDraft).length

    const kpis = useMemo(() => {
        let criticos = 0
        let pronto = 0
        let acelerando = 0
        const urgentProvs = new Set()

        for (const p of products || []) {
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

        return {
            criticos,
            pronto,
            acelerando,
            proveedoresConPedido: urgentProvs.size,
        }
    }, [products])

    const currentModeMeta = CALC_MODES.find((m) => m.id === modo) || CALC_MODES[0]

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
                        <ClipboardList className="h-7 w-7 sm:h-8 sm:w-8 text-blue-400 shrink-0" />
                        <span>Plan de Compras &amp; Almacén</span>
                    </h1>
                    <p className="text-sm text-slate-400 font-medium">
                        Qué se está vendiendo rápido, qué stock real te queda y qué pedirle hoy a cada proveedor.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <select
                        aria-label="Modo de cálculo de stock"
                        value={modo}
                        onChange={(e) => setModo(e.target.value)}
                        className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-white/10 text-xs sm:text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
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
                        className={`p-2.5 rounded-2xl border transition-colors ${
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
                        className="p-2.5 rounded-2xl bg-slate-900 border border-white/10 text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                    >
                        <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </header>

            {showHelp && (
                <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/25 text-xs sm:text-sm text-slate-200 space-y-1">
                    <div className="font-black text-blue-300">Modo activo: {currentModeMeta.label}</div>
                    <p className="text-slate-300">{currentModeMeta.desc}</p>
                    <p className="text-slate-400 text-xs pt-1">
                        Tip: El ritmo de venta le da más peso a los últimos 7 días que al promedio del mes, así detecta al toque cuando algo empieza a volar (como helados o bebidas).
                    </p>
                </div>
            )}

            {/* KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-rose-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-rose-400 mb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider">Críticos (Pedir ya)</span>
                        <AlertOctagon className="h-4 w-4" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{kpis.criticos}</div>
                    <div className="text-[11px] text-slate-400 mt-1">Se quedan sin stock en ≤ 2 días</div>
                </div>

                <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-amber-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-amber-400 mb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider">Reponer pronto</span>
                        <Clock className="h-4 w-4" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{kpis.pronto}</div>
                    <div className="text-[11px] text-slate-400 mt-1">Aguantan entre 3 y 5 días</div>
                </div>

                <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-orange-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-orange-400 mb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider">Volando ahora</span>
                        <Flame className="h-4 w-4" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{kpis.acelerando}</div>
                    <div className="text-[11px] text-slate-400 mt-1">Vendiendo +25% vs su mes</div>
                </div>

                <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-blue-500/20 shadow-xl">
                    <div className="flex items-center justify-between text-blue-400 mb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider">Proveedores c/ pedido</span>
                        <ShoppingBag className="h-4 w-4" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{kpis.proveedoresConPedido}</div>
                    <div className="text-[11px] text-slate-400 mt-1">Con ítems urgentes hoy</div>
                </div>
            </section>

            {/* Tabs */}
            <div className="inline-flex flex-wrap bg-slate-900 p-1 rounded-2xl border border-white/10 gap-1">
                <button
                    type="button"
                    onClick={() => setActiveTab('proveedores')}
                    className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all ${
                        activeTab === 'proveedores'
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                            : 'text-slate-400 hover:text-white'
                    }`}
                >
                    Armador por Proveedor
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('selector')}
                    className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all ${
                        activeTab === 'selector'
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                            : 'text-slate-400 hover:text-white'
                    }`}
                >
                    <span>Selector de Pedido</span>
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
                <button
                    type="button"
                    onClick={() => setActiveTab('radar')}
                    className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all ${
                        activeTab === 'radar'
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                            : 'text-slate-400 hover:text-white'
                    }`}
                >
                    Radar de Urgencias
                </button>
            </div>

            {loading && (!products || products.length === 0) ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
                    <Loader2 className="h-9 w-9 animate-spin text-blue-500" />
                    <span className="text-sm font-semibold">Calculando rotación, packs y stock real...</span>
                </div>
            ) : activeTab === 'proveedores' ? (
                <ProveedorOrderBuilder
                    products={products}
                    configsMap={configsMap}
                    onEditRules={(prov) => setEditingSupplierRules(prov)}
                    onAdjustStock={(prod) => setAdjustingProduct(prod)}
                />
            ) : activeTab === 'selector' ? (
                <PedidoSelectorTab
                    products={products}
                    orderDraft={orderDraft}
                    configsMap={configsMap}
                    availableSuppliers={availableSuppliers}
                    onAddOrUpdateItem={handleAddOrUpdateDraftItem}
                    onRemoveItem={handleRemoveDraftItem}
                    onChangeSupplier={handleChangeDraftSupplier}
                    onLoadUrgents={handleLoadUrgentsToDraft}
                    onClearDraft={handleClearDraft}
                    onEditRules={(prov) => setEditingSupplierRules(prov)}
                />
            ) : (
                <UrgencyRadarTab
                    products={products}
                    orderDraft={orderDraft}
                    onToggleDraftItem={handleToggleDraftFromRadar}
                    onAdjustStock={(prod) => setAdjustingProduct(prod)}
                />
            )}

            <StockAjusteModal
                isOpen={Boolean(adjustingProduct)}
                onClose={() => setAdjustingProduct(null)}
                product={adjustingProduct}
            />

            <ProveedorReglasModal
                isOpen={Boolean(editingSupplierRules)}
                onClose={() => setEditingSupplierRules(null)}
                proveedor={editingSupplierRules}
                initialConfig={editingSupplierRules ? configsMap[editingSupplierRules] : null}
            />
        </div>
    )
}

export default ReposicionView

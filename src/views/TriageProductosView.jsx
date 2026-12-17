import React, { useState, useMemo, useCallback, useDeferredValue } from 'react'
import {
    Inbox,
    Zap,
    Check,
    Search,
    RefreshCw,
    CheckCheck,
    AlertCircle,
    Package,
    Clock,
    Sparkles,
    Filter,
    Loader2,
    CheckCircle2,
    MessageSquare,
    ChevronLeft,
    ChevronRight,
    GitMerge
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
    useTriageProducts,
    useTriagePendingCount,
    invalidateProductos,
    invalidateVentas,
    invalidateCompras,
    invalidateReservas
} from '../hooks/useData'
import * as api from '../services/api'
import ProductHistoryModal from '../components/ProductHistoryModal'
import DuplicateTargetPicker from './triage/DuplicateTargetPicker'
import {
    CATEGORIAS_LIST,
    SUBCATEGORIAS_BY_CATEGORIA,
    inferCategoryAndSubcategory
} from '../utils/triageClassifier'

const PAGE_SIZE = 40
const EMPTY_ARRAY = []

const currencyFormatter = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0
})

const formatCurrency = (val) => {
    const num = Number(val)
    if (isNaN(num) || num === 0) return '$0'
    return currencyFormatter.format(num)
}

const TriageProductCard = React.memo(({
    product,
    edit,
    onCategoryChange,
    onSubcategoryChange,
    onSuggestSingle,
    onSaveSingle,
    onToggleDuplicate,
    onSelectDuplicateTarget,
    onMergeSingle,
    onOpenHistory
}) => {
    const currentCat = edit?.categoria !== undefined ? edit.categoria : (product.categoria || '')
    const currentSub = edit?.subcategoria !== undefined ? edit.subcategoria : (product.subcategoria || '')
    const isModified = !!edit?.isModified
    const isSaving = !!edit?.isSaving
    const isDuplicate = !!edit?.isDuplicate
    const duplicateTarget = edit?.duplicateTarget || null
    const isReadyToMerge = isDuplicate && Boolean(duplicateTarget?.nombre)
    const availableSubs = SUBCATEGORIAS_BY_CATEGORIA[currentCat] || EMPTY_ARRAY
    const isUncategorized = !product.categoria || product.categoria === 'SIN_CATEGORIA' || product.categoria.trim() === ''

    return (
        <div
            className={`cv-auto p-4 rounded-2xl border transition-colors ${
                isDuplicate
                    ? 'bg-slate-900/90 border-fuchsia-500/35 shadow-lg shadow-fuchsia-500/5 ring-1 ring-fuchsia-500/20'
                    : isModified
                        ? 'bg-slate-900/90 border-amber-500/30 shadow-lg shadow-amber-500/5 ring-1 ring-amber-500/20'
                        : 'bg-slate-900/60 border-white/5 hover:border-white/10'
            }`}
        >
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                {/* Info de Producto y Precios */}
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-slate-500 bg-slate-950/80 px-2 py-0.5 rounded-md border border-white/5">
                            #{product.producto_id}
                        </span>
                        {isDuplicate && (
                            <span className="text-[10px] font-black text-fuchsia-300 bg-fuchsia-500/15 border border-fuchsia-500/25 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <GitMerge className="h-3 w-3" />
                                Duplicado
                            </span>
                        )}
                        {!isDuplicate && edit?.aiSuggested && (
                            <span className="text-[10px] font-black text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <Sparkles className="h-3 w-3" />
                                IA: {edit.regla || 'Inferido'}
                            </span>
                        )}
                        {isUncategorized && (
                            <span className="text-[10px] font-black text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-md">
                                Sin Categoría
                            </span>
                        )}
                    </div>
                    <h4 className="text-sm font-black text-white tracking-tight truncate" title={product.nombre}>
                        {product.nombre}
                    </h4>
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400 font-medium">
                        <span className="flex items-center gap-1">
                            <span className="text-slate-500">Costo:</span>
                            <strong className="text-slate-300 font-bold">{formatCurrency(product.ultimo_costo_compra)}</strong>
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="flex items-center gap-1">
                            <span className="text-slate-500">Venta:</span>
                            <strong className="text-emerald-400 font-bold">{formatCurrency(product.ultimo_precio_venta)}</strong>
                        </span>
                    </div>
                </div>

                {/* Controles: Nuevo vs Duplicado + Selectores / Buscador + Botones */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                    {/* Selector compacto Nuevo / Duplicado */}
                    <div
                        role="group"
                        aria-label={`Modo para ${product.nombre}`}
                        className="inline-flex items-center bg-slate-950 p-1 rounded-xl border border-white/10 shrink-0 self-start sm:self-center"
                    >
                        <button
                            type="button"
                            disabled={isSaving}
                            aria-pressed={!isDuplicate}
                            onClick={() => onToggleDuplicate(product.producto_id, false)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-colors cursor-pointer disabled:opacity-50 ${
                                !isDuplicate
                                    ? 'bg-slate-800 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Nuevo
                        </button>
                        <button
                            type="button"
                            disabled={isSaving}
                            aria-pressed={isDuplicate}
                            onClick={() => onToggleDuplicate(product.producto_id, true)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-colors cursor-pointer disabled:opacity-50 ${
                                isDuplicate
                                    ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-500/30 shadow-sm'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Duplicado
                        </button>
                    </div>

                    {isDuplicate ? (
                        <div className="flex-1 min-w-[260px] lg:w-[418px]">
                            <DuplicateTargetPicker
                                sourceProduct={product}
                                selectedTarget={duplicateTarget}
                                onSelectTarget={(target) => onSelectDuplicateTarget(product.producto_id, target)}
                                disabled={isSaving}
                            />
                        </div>
                    ) : (
                        <>
                            {/* Categoría Principal */}
                            <div className="relative min-w-[200px]">
                                <select
                                    aria-label={`Categoría para ${product.nombre}`}
                                    value={currentCat}
                                    onChange={(e) => onCategoryChange(product.producto_id, e.target.value)}
                                    className="w-full bg-slate-950 border border-white/15 text-white text-xs font-black rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/50 cursor-pointer appearance-none pr-8"
                                >
                                    <option value="" disabled>Seleccionar Categoría</option>
                                    {CATEGORIAS_LIST.map(cat => (
                                        <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500 text-[10px]">
                                    ▼
                                </div>
                            </div>

                            {/* Subcategoría */}
                            <div className="relative min-w-[210px]">
                                <select
                                    aria-label={`Subcategoría para ${product.nombre}`}
                                    value={currentSub}
                                    onChange={(e) => onSubcategoryChange(product.producto_id, e.target.value)}
                                    disabled={!currentCat || availableSubs.length === 0}
                                    className="w-full bg-slate-950 border border-white/15 text-slate-200 text-xs font-bold rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/50 cursor-pointer disabled:opacity-40 appearance-none pr-8"
                                >
                                    <option value="" disabled>Seleccionar Subcategoría</option>
                                    {availableSubs.map(sub => (
                                        <option key={sub} value={sub}>{sub}</option>
                                    ))}
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500 text-[10px]">
                                    ▼
                                </div>
                            </div>
                        </>
                    )}

                    {/* Botones de Fila: Historial + (IA + Clasificar | Fusionar) */}
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onOpenHistory(product)}
                            className="px-3 py-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 text-xs font-black transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                            title="Ver mensajes de WhatsApp donde apareció este producto"
                        >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Mensajes</span>
                        </button>

                        {isDuplicate ? (
                            <button
                                type="button"
                                onClick={() => onMergeSingle(product, duplicateTarget)}
                                disabled={isSaving || !isReadyToMerge}
                                className={`px-4 py-2.5 rounded-xl text-xs font-black tracking-wide uppercase transition-colors flex items-center justify-center gap-1.5 shadow-lg active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                    isReadyToMerge
                                        ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-fuchsia-600/20'
                                        : 'bg-slate-800 text-slate-300 border border-white/10'
                                }`}
                                title={isReadyToMerge ? `Fusionar con ${duplicateTarget.nombre}` : 'Seleccioná primero el producto existente'}
                            >
                                {isSaving ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <GitMerge className="h-3.5 w-3.5" />
                                )}
                                <span>Fusionar</span>
                            </button>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={() => onSuggestSingle(product)}
                                    className="px-3 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 text-xs font-black transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                                    title="Sugerir categoría con IA"
                                >
                                    <Zap className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">IA</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => onSaveSingle(product, currentCat, currentSub)}
                                    disabled={isSaving || !currentCat}
                                    className={`px-4 py-2.5 rounded-xl text-xs font-black tracking-wide uppercase transition-colors flex items-center justify-center gap-1.5 shadow-lg active:scale-95 cursor-pointer ${
                                        isModified
                                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10'
                                    }`}
                                    title="Guardar y Clasificar"
                                >
                                    {isSaving ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Check className="h-3.5 w-3.5" />
                                    )}
                                    <span>Clasificar</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
})
TriageProductCard.displayName = 'TriageProductCard'

export default function TriageProductosView() {
    const [activeTab, setActiveTab] = useState('criticos') // 'criticos' | 'recientes' | 'todos'
    const [searchTerm, setSearchTerm] = useState('')
    const deferredSearchTerm = useDeferredValue(searchTerm)
    const [filterCat, setFilterCat] = useState('')
    const [page, setPage] = useState(1)
    const [historyModalProduct, setHistoryModalProduct] = useState(null)

    // Form state local por producto: { [producto_id]: { categoria, subcategoria, isModified, aiSuggested, confianza, isSaving } }
    const [localEdits, setLocalEdits] = useState({})
    const [sessionClassifiedCount, setSessionClassifiedCount] = useState(0)
    const [isBatchSaving, setIsBatchSaving] = useState(false)

    // Carga de datos mediante SWR
    const { data: rawProducts, count: _count, loading, mutate: mutateTriage } = useTriageProducts(activeTab)
    const { count: pendingCount } = useTriagePendingCount()

    const handleTabChange = useCallback((tab) => {
        setActiveTab(tab)
        setPage(1)
    }, [])

    const handleSearchChange = useCallback((val) => {
        setSearchTerm(val)
        setPage(1)
    }, [])

    const handleFilterCatChange = useCallback((val) => {
        setFilterCat(val)
        setPage(1)
    }, [])

    // Handler para cambios de categoría en una fila
    const handleCategoryChange = useCallback((productoId, newCat) => {
        setLocalEdits(prev => {
            const current = prev[productoId] || {}
            const availableSubs = SUBCATEGORIAS_BY_CATEGORIA[newCat] || []
            const newSub = availableSubs.includes(current.subcategoria)
                ? current.subcategoria
                : (availableSubs[0] || '')

            return {
                ...prev,
                [productoId]: {
                    ...current,
                    categoria: newCat,
                    subcategoria: newSub,
                    isModified: true
                }
            }
        })
    }, [])

    // Handler para cambios de subcategoría en una fila
    const handleSubcategoryChange = useCallback((productoId, newSub) => {
        setLocalEdits(prev => ({
            ...prev,
            [productoId]: {
                ...(prev[productoId] || {}),
                subcategoria: newSub,
                isModified: true
            }
        }))
    }, [])

    // Sugerencia individual con IA para una fila
    const handleSuggestSingle = useCallback((product) => {
        const suggestion = inferCategoryAndSubcategory(product)
        setLocalEdits(prev => ({
            ...prev,
            [product.producto_id]: {
                categoria: suggestion.categoria,
                subcategoria: suggestion.subcategoria,
                isModified: true,
                aiSuggested: true,
                confianza: suggestion.confianza,
                regla: suggestion.regla
            }
        }))
        toast.success(`Sugerido: ${suggestion.categoria} > ${suggestion.subcategoria}`, {
            icon: '⚡',
            duration: 2500
        })
    }, [])

    // Handler para cambiar entre modo Nuevo y Duplicado
    const handleToggleDuplicate = useCallback((productoId, isDup) => {
        setLocalEdits(prev => {
            const current = prev[productoId] || {}
            return {
                ...prev,
                [productoId]: {
                    ...current,
                    isDuplicate: isDup,
                    duplicateTarget: isDup ? (current.duplicateTarget || null) : null
                }
            }
        })
    }, [])

    // Handler para elegir producto destino de fusión
    const handleSelectDuplicateTarget = useCallback((productoId, targetProduct) => {
        setLocalEdits(prev => ({
            ...prev,
            [productoId]: {
                ...(prev[productoId] || {}),
                isDuplicate: true,
                duplicateTarget: targetProduct
            }
        }))
    }, [])

    // Auto-sugerir todas las filas visibles (omitiendo las marcadas como duplicado)
    const handleSuggestAll = useCallback(() => {
        if (!rawProducts || rawProducts.length === 0) return

        let analyzedCount = 0
        setLocalEdits(prev => {
            const newEdits = { ...prev }
            rawProducts.forEach(prod => {
                if (newEdits[prod.producto_id]?.isDuplicate) return
                const suggestion = inferCategoryAndSubcategory(prod)
                newEdits[prod.producto_id] = {
                    ...(newEdits[prod.producto_id] || {}),
                    categoria: suggestion.categoria,
                    subcategoria: suggestion.subcategoria,
                    isModified: true,
                    aiSuggested: true,
                    confianza: suggestion.confianza,
                    regla: suggestion.regla,
                    isDuplicate: false,
                    duplicateTarget: null
                }
                analyzedCount += 1
            })
            return newEdits
        })

        if (analyzedCount === 0) {
            toast('Todos los productos visibles están marcados como duplicados', { icon: 'ℹ️' })
            return
        }
        toast.success(`⚡ Se analizaron y preclasificaron ${analyzedCount} productos`, {
            duration: 4000
        })
    }, [rawProducts])

    // Fusionar un producto marcado como duplicado dentro de otro existente
    const handleMergeSingle = useCallback(async (product, targetProduct) => {
        if (!targetProduct?.producto_id || !targetProduct?.nombre) {
            toast.error('Seleccioná primero el producto existente con el que querés fusionar')
            return
        }
        if (String(targetProduct.producto_id) === String(product.producto_id)) {
            toast.error('No podés fusionar un producto consigo mismo')
            return
        }

        const confirmed = window.confirm(
            `¿Confirmás fusionar "${product.nombre}" (#${product.producto_id}) dentro de "${targetProduct.nombre}" (#${targetProduct.producto_id})?\n\nSe moverán sus ventas, compras, reservas y stock al producto destino, se guardará el sinónimo para el bot y se eliminará el duplicado.`
        )
        if (!confirmed) return

        setLocalEdits(prev => ({
            ...prev,
            [product.producto_id]: {
                ...(prev[product.producto_id] || {}),
                isSaving: true
            }
        }))

        try {
            const result = await api.actualizarProducto({
                producto_id: product.producto_id,
                nombre: targetProduct.nombre,
                ultimo_precio_venta: null,
                ultimo_costo_compra: null,
                stock_actual: null,
                p_guardar_alias: true
            })

            if (!result?.success || result?.tipo_accion !== 'MERGE') {
                throw new Error(result?.error || result?.mensaje || 'No se pudo completar la fusión')
            }

            toast.success(`"${product.nombre}" fusionado en "${targetProduct.nombre}" (+ sinónimo guardado)`, {
                duration: 4000
            })
            setSessionClassifiedCount(c => c + 1)

            setLocalEdits(prev => {
                const next = { ...prev }
                delete next[product.producto_id]
                return next
            })

            mutateTriage()
            invalidateProductos()
            invalidateVentas()
            invalidateCompras()
            invalidateReservas()
        } catch (error) {
            toast.error(`Error al fusionar: ${error.message || 'Error desconocido'}`)
            setLocalEdits(prev => ({
                ...prev,
                [product.producto_id]: {
                    ...(prev[product.producto_id] || {}),
                    isSaving: false
                }
            }))
        }
    }, [mutateTriage])

    // Guardar clasificación individual
    const handleSaveSingle = useCallback(async (product, currentCat, currentSub) => {
        const categoria = currentCat || product.categoria
        const subcategoria = currentSub || product.subcategoria

        if (!categoria || categoria === 'SIN_CATEGORIA') {
            toast.error('Selecciona una categoría válida antes de guardar')
            return
        }

        // Marcar fila como guardando
        setLocalEdits(prev => ({
            ...prev,
            [product.producto_id]: {
                ...(prev[product.producto_id] || {}),
                isSaving: true
            }
        }))

        try {
            await api.clasificarProducto({
                producto_id: product.producto_id,
                categoria,
                subcategoria
            })

            toast.success(`"${product.nombre}" clasificado con éxito`, {
                icon: '✓'
            })
            setSessionClassifiedCount(c => c + 1)

            // Limpiar edición local
            setLocalEdits(prev => {
                const next = { ...prev }
                delete next[product.producto_id]
                return next
            })

            // Invalidate caches
            mutateTriage()
            invalidateProductos()
        } catch (error) {
            toast.error(`Error al guardar: ${error.message || 'Error desconocido'}`)
            setLocalEdits(prev => ({
                ...prev,
                [product.producto_id]: {
                    ...(prev[product.producto_id] || {}),
                    isSaving: false
                }
            }))
        }
    }, [mutateTriage])

    const rawProductsById = useMemo(() => {
        const map = new Map()
        ;(rawProducts || []).forEach((p) => {
            map.set(String(p.producto_id), p)
        })
        return map
    }, [rawProducts])

    // Guardar todos los productos modificados en lote (clasificaciones + fusiones)
    const handleSaveAllModified = useCallback(async () => {
        const classificationItems = []
        const mergeItems = []

        Object.entries(localEdits).forEach(([producto_id, edit]) => {
            if (edit?.isDuplicate) {
                if (edit.duplicateTarget?.nombre && String(edit.duplicateTarget.producto_id) !== String(producto_id)) {
                    const sourceProd = rawProductsById.get(String(producto_id))
                    mergeItems.push({
                        producto_id,
                        sourceName: sourceProd?.nombre || `#${producto_id}`,
                        targetId: edit.duplicateTarget.producto_id,
                        targetName: edit.duplicateTarget.nombre
                    })
                }
                return
            }

            if (edit?.isModified && edit.categoria && edit.categoria !== 'SIN_CATEGORIA') {
                classificationItems.push({
                    producto_id,
                    categoria: edit.categoria,
                    subcategoria: edit.subcategoria
                })
            }
        })

        if (classificationItems.length === 0 && mergeItems.length === 0) {
            toast('No hay productos con clasificaciones o fusiones listas para guardar', { icon: 'ℹ️' })
            return
        }

        if (mergeItems.length > 0) {
            const previewLines = mergeItems
                .slice(0, 10)
                .map(item => `• ${item.sourceName} → ${item.targetName}`)
            if (mergeItems.length > 10) {
                previewLines.push(`...y ${mergeItems.length - 10} más`)
            }
            const confirmed = window.confirm(
                `Se van a fusionar ${mergeItems.length} producto${mergeItems.length > 1 ? 's' : ''} duplicado${mergeItems.length > 1 ? 's' : ''}:\n\n${previewLines.join('\n')}\n\nSe moverán sus operaciones y stock al destino, se guardarán los sinónimos y se eliminarán los duplicados.${classificationItems.length > 0 ? ` Además se clasificarán ${classificationItems.length} productos.` : ''}\n\n¿Confirmás continuar?`
            )
            if (!confirmed) return
        }

        const totalPlanned = classificationItems.length + mergeItems.length
        const loadToast = toast.loading(`Procesando ${totalPlanned} cambios...`)
        setIsBatchSaving(true)

        const succeededIds = new Set()
        const failedMessages = []
        let classifiedCount = 0
        let mergedCount = 0

        try {
            if (classificationItems.length > 0) {
                try {
                    await api.clasificarProductosBatch(classificationItems)
                    classificationItems.forEach((item) => succeededIds.add(String(item.producto_id)))
                    classifiedCount = classificationItems.length
                } catch (err) {
                    failedMessages.push(`Clasificación masiva: ${err.message || 'Error desconocido'}`)
                }
            }

            for (const item of mergeItems) {
                try {
                    const result = await api.actualizarProducto({
                        producto_id: item.producto_id,
                        nombre: item.targetName,
                        ultimo_precio_venta: null,
                        ultimo_costo_compra: null,
                        stock_actual: null,
                        p_guardar_alias: true
                    })
                    if (!result?.success || result?.tipo_accion !== 'MERGE') {
                        throw new Error(result?.error || result?.mensaje || 'No se pudo fusionar')
                    }
                    succeededIds.add(String(item.producto_id))
                    mergedCount += 1
                } catch (err) {
                    failedMessages.push(`${item.sourceName}: ${err.message || 'Error desconocido'}`)
                }
            }

            if (succeededIds.size > 0) {
                setLocalEdits(prev => {
                    const next = { ...prev }
                    succeededIds.forEach((id) => {
                        delete next[id]
                    })
                    return next
                })
                setSessionClassifiedCount(c => c + classifiedCount + mergedCount)

                mutateTriage()
                invalidateProductos()
                if (mergedCount > 0) {
                    invalidateVentas()
                    invalidateCompras()
                    invalidateReservas()
                }
            }

            if (failedMessages.length === 0) {
                const parts = []
                if (classifiedCount > 0) parts.push(`${classifiedCount} clasificado${classifiedCount > 1 ? 's' : ''}`)
                if (mergedCount > 0) parts.push(`${mergedCount} fusionado${mergedCount > 1 ? 's' : ''}`)
                toast.success(`¡Listo! ${parts.join(' y ')} correctamente.`, { id: loadToast, duration: 4000 })
            } else {
                const partial = succeededIds.size > 0 ? `Se procesaron ${succeededIds.size}, pero fallaron ${failedMessages.length}. ` : ''
                toast.error(`${partial}${failedMessages[0]}`, { id: loadToast, duration: 5000 })
            }
        } finally {
            setIsBatchSaving(false)
        }
    }, [localEdits, rawProductsById, mutateTriage])

    // Filtro de productos en memoria para búsqueda y categoría
    const filteredProducts = useMemo(() => {
        if (!rawProducts) return EMPTY_ARRAY
        const normalizedQuery = deferredSearchTerm.toLowerCase().trim()

        return rawProducts.filter(p => {
            const matchesSearch = normalizedQuery === '' ||
                (p.nombre && p.nombre.toLowerCase().includes(normalizedQuery)) ||
                String(p.producto_id).includes(normalizedQuery)

            if (!matchesSearch) return false
            if (!filterCat) return true

            const edit = localEdits[p.producto_id]
            const currentCat = edit?.categoria || p.categoria || 'SIN_CATEGORIA'
            return currentCat === filterCat
        })
    }, [rawProducts, deferredSearchTerm, filterCat, localEdits])

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
    const currentPage = Math.min(page, totalPages)

    const paginatedProducts = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE
        return filteredProducts.slice(start, start + PAGE_SIZE)
    }, [filteredProducts, currentPage])

    // Cantidad total de modificados (clasificaciones válidas + fusiones listas) pendientes de guardar
    const totalModifiedCount = useMemo(() => {
        return Object.values(localEdits).filter((e) => {
            if (!e) return false
            if (e.isDuplicate) return Boolean(e.duplicateTarget?.nombre)
            return Boolean(e.isModified && e.categoria && e.categoria !== 'SIN_CATEGORIA')
        }).length
    }, [localEdits])

    const handleCloseHistoryModal = useCallback(() => setHistoryModalProduct(null), [])

    return (
        <div className="space-y-6 pb-12 max-w-7xl mx-auto">
            {/* Header Principal */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/90 p-6 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
                    
                    <div className="relative z-10">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-gradient-to-br from-amber-500/20 to-orange-500/20 rounded-2xl border border-amber-500/30 text-amber-400 shadow-lg shadow-amber-500/10">
                                <Inbox className="h-7 w-7" />
                            </div>
                            <div>
                                <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight flex items-center gap-3">
                                    Bandeja de Entrada
                                    {pendingCount > 0 && (
                                        <span className="px-2.5 py-0.5 text-xs font-black rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse">
                                            {pendingCount} pendientes
                                        </span>
                                    )}
                                </h1>
                                <p className="text-slate-400 text-xs md:text-sm font-medium mt-0.5">
                                    Triage y clasificación rápida de productos nuevos o pendientes con inteligencia predictiva.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* KPI Cards Rápidos */}
                    <div className="flex flex-wrap items-center gap-3 relative z-10 w-full md:w-auto">
                        <div className="flex-1 sm:flex-none px-4 py-2.5 rounded-2xl bg-slate-800/80 border border-white/5 flex items-center gap-3">
                            <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-400">
                                <AlertCircle className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Críticos</div>
                                <div className="text-sm font-black text-white">{pendingCount}</div>
                            </div>
                        </div>

                        <div className="flex-1 sm:flex-none px-4 py-2.5 rounded-2xl bg-slate-800/80 border border-white/5 flex items-center gap-3">
                            <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">En Sesión</div>
                                <div className="text-sm font-black text-emerald-400">+{sessionClassifiedCount}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Barra de Controles, Tabs y Acciones Masivas */}
                <div className="flex flex-col gap-4 bg-slate-900/40 p-4 rounded-3xl border border-white/5 backdrop-blur-md">
                    <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                        {/* Selector de Tabs */}
                        <div className="flex items-center gap-1.5 bg-slate-950/60 p-1.5 rounded-2xl border border-white/5 self-start w-full sm:w-auto overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => handleTabChange('criticos')}
                                className={`px-4 py-2 rounded-xl text-xs font-black transition-colors flex items-center gap-2 whitespace-nowrap ${
                                    activeTab === 'criticos'
                                        ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <AlertCircle className="h-3.5 w-3.5" />
                                <span>Pendientes Críticos</span>
                                {pendingCount > 0 && (
                                    <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${
                                        activeTab === 'criticos' ? 'bg-slate-950/30 text-slate-950' : 'bg-amber-500/20 text-amber-400'
                                    }`}>
                                        {pendingCount}
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => handleTabChange('recientes')}
                                className={`px-4 py-2 rounded-xl text-xs font-black transition-colors flex items-center gap-2 whitespace-nowrap ${
                                    activeTab === 'recientes'
                                        ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <Clock className="h-3.5 w-3.5" />
                                <span>Recientes (7 Días)</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleTabChange('todos')}
                                className={`px-4 py-2 rounded-xl text-xs font-black transition-colors flex items-center gap-2 whitespace-nowrap ${
                                    activeTab === 'todos'
                                        ? 'bg-slate-700 text-white shadow-lg shadow-slate-700/20'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <Package className="h-3.5 w-3.5" />
                                <span>Todos</span>
                            </button>
                        </div>

                        {/* Botones de Acción Global */}
                        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                            <button
                                type="button"
                                onClick={handleSuggestAll}
                                disabled={loading || !rawProducts?.length}
                                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-300 border border-amber-500/30 text-xs font-black tracking-wide uppercase flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-lg shadow-amber-500/5 min-h-[42px]"
                                title="Aplica el clasificador inteligente a todos los productos visibles"
                            >
                                <Sparkles className="h-4 w-4" />
                                <span>Auto-Sugerir Todos</span>
                            </button>

                            {totalModifiedCount > 0 && (
                                <button
                                    type="button"
                                    onClick={handleSaveAllModified}
                                    disabled={isBatchSaving}
                                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black tracking-wide uppercase flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg shadow-emerald-600/25 min-h-[42px]"
                                >
                                    {isBatchSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
                                    <span>Guardar {totalModifiedCount} Modificados</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => mutateTriage()}
                                disabled={loading}
                                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/5 transition-all flex items-center justify-center min-h-[42px]"
                                title="Refrescar catálogo"
                            >
                                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>

                    {/* Filtro de Búsqueda y Rubro */}
                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-white/5">
                        <div className="relative flex-1 w-full">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => handleSearchChange(e.target.value)}
                                placeholder="Buscar por nombre o ID del producto..."
                                className="w-full bg-slate-950/80 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-colors font-medium"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => handleSearchChange('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-white"
                                >
                                    Limpiar
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <Filter className="h-4 w-4 text-slate-500 flex-shrink-0" />
                            <select
                                aria-label="Filtrar por familia"
                                value={filterCat}
                                onChange={(e) => handleFilterCatChange(e.target.value)}
                                className="w-full sm:w-auto bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/50 cursor-pointer"
                            >
                                <option value="">Todas las Familias</option>
                                {CATEGORIAS_LIST.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Lista / Tabla de Triage */}
                {loading ? (
                    <div className="space-y-3">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <div key={i} className="h-24 bg-slate-900/40 rounded-2xl border border-white/5 animate-pulse" />
                        ))}
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="bg-slate-900/40 border border-white/5 rounded-3xl p-12 text-center">
                        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mb-4">
                            <CheckCircle2 className="h-7 w-7" />
                        </div>
                        <h3 className="text-lg font-black text-white tracking-tight">
                            {activeTab === 'criticos' ? '¡Bandeja de Entrada al Día!' : 'Sin productos encontrados'}
                        </h3>
                        <p className="text-slate-400 text-xs md:text-sm max-w-md mx-auto mt-1">
                            {activeTab === 'criticos'
                                ? 'No hay productos pendientes sin categoría. Todos los productos del catálogo están correctamente clasificados.'
                                : 'No se encontraron productos que coincidan con los filtros aplicados.'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2 flex flex-wrap justify-between items-center gap-2">
                            <span>
                                Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} de {filteredProducts.length} productos
                            </span>
                            {totalModifiedCount > 0 && (
                                <span className="text-amber-400 font-black">
                                    {totalModifiedCount} listos para guardar
                                </span>
                            )}
                        </div>

                        <div className="space-y-3">
                            {paginatedProducts.map((product) => (
                                <TriageProductCard
                                    key={product.producto_id}
                                    product={product}
                                    edit={localEdits[product.producto_id]}
                                    onCategoryChange={handleCategoryChange}
                                    onSubcategoryChange={handleSubcategoryChange}
                                    onSuggestSingle={handleSuggestSingle}
                                    onSaveSingle={handleSaveSingle}
                                    onToggleDuplicate={handleToggleDuplicate}
                                    onSelectDuplicateTarget={handleSelectDuplicateTarget}
                                    onMergeSingle={handleMergeSingle}
                                    onOpenHistory={setHistoryModalProduct}
                                />
                            ))}
                        </div>

                        {totalPages > 1 && (
                            <div className="flex items-center justify-between bg-slate-900/60 px-4 py-3 rounded-2xl border border-white/5 pt-3">
                                <span className="text-xs font-bold text-slate-400">
                                    Página <strong className="text-white">{currentPage}</strong> de <strong className="text-white">{totalPages}</strong>
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setPage(p => Math.max(1, p - 1))}
                                        disabled={currentPage <= 1}
                                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-black text-white flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5" />
                                        <span>Anterior</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                        disabled={currentPage >= totalPages}
                                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-black text-white flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                        <span>Siguiente</span>
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Modal de Historial de Mensajes WhatsApp */}
                <ProductHistoryModal
                    product={historyModalProduct}
                    isOpen={!!historyModalProduct}
                    onClose={handleCloseHistoryModal}
                />
            </div>
    )
}

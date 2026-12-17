import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Search, Loader2, X, GitMerge } from 'lucide-react'
import * as api from '../../services/api'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'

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

const formatCategoryLabel = (item) => {
    if (!item?.categoria || item.categoria === 'SIN_CATEGORIA' || item.categoria.trim() === '') {
        return null
    }
    return item.subcategoria ? `${item.categoria} > ${item.subcategoria}` : item.categoria
}

export default function DuplicateTargetPicker({
    sourceProduct,
    selectedTarget,
    onSelectTarget,
    disabled = false
}) {
    const [searchText, setSearchText] = useState('')
    const [isOpen, setIsOpen] = useState(false)
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 })
    const [initialSuggestions, setInitialSuggestions] = useState([])
    const [initialLoaded, setInitialLoaded] = useState(false)
    const [searchResults, setSearchResults] = useState([])
    const [fallbackCatalog, setFallbackCatalog] = useState([])
    const [loadingInitial, setLoadingInitial] = useState(false)
    const [loadingSearch, setLoadingSearch] = useState(false)

    const wrapperRef = useRef(null)
    const inputRef = useRef(null)
    const menuRef = useRef(null)

    const debouncedQuery = useDebouncedValue(searchText, 300)
    const hasSelected = Boolean(selectedTarget)
    const sourceId = sourceProduct?.producto_id
    const sourceName = sourceProduct?.nombre || ''

    // Precarga automática de sugerencias similares al activar modo duplicado
    useEffect(() => {
        if (hasSelected || !sourceName) return

        let cancelled = false
        const loadInitial = async () => {
            setLoadingInitial(true)
            try {
                const results = await api.buscarProductosCatalogo(sourceName, {
                    limit: 8,
                    excludeProductId: sourceId,
                    excludeProductName: sourceName
                })
                if (!cancelled) {
                    setInitialSuggestions(results)
                    setInitialLoaded(true)
                }
            } catch (err) {
                console.error('Error precargando sugerencias de duplicado:', err)
                if (!cancelled) setInitialLoaded(true)
            } finally {
                if (!cancelled) setLoadingInitial(false)
            }
        }

        loadInitial()
        return () => {
            cancelled = true
        }
    }, [hasSelected, sourceId, sourceName])

    // Búsqueda en vivo o respaldo del catálogo cuando el desplegable está abierto
    useEffect(() => {
        if (hasSelected) return

        const trimmed = debouncedQuery.trim()
        let cancelled = false

        if (trimmed.length > 0) {
            const runSearch = async () => {
                setLoadingSearch(true)
                try {
                    const results = await api.buscarProductosCatalogo(trimmed, {
                        limit: 15,
                        excludeProductId: sourceId,
                        excludeProductName: sourceName
                    })
                    if (!cancelled) setSearchResults(results)
                } catch (err) {
                    console.error('Error buscando productos en catálogo:', err)
                    if (!cancelled) setSearchResults([])
                } finally {
                    if (!cancelled) setLoadingSearch(false)
                }
            }

            runSearch()
            return () => {
                cancelled = true
            }
        }

        if (isOpen && initialLoaded && initialSuggestions.length === 0 && fallbackCatalog.length === 0) {
            const runFallback = async () => {
                setLoadingSearch(true)
                try {
                    const results = await api.buscarProductosCatalogo('', {
                        limit: 15,
                        excludeProductId: sourceId,
                        excludeProductName: sourceName
                    })
                    if (!cancelled) setFallbackCatalog(results)
                } catch (err) {
                    console.error('Error cargando catálogo de respaldo:', err)
                } finally {
                    if (!cancelled) setLoadingSearch(false)
                }
            }

            runFallback()
            return () => {
                cancelled = true
            }
        }

        return undefined
    }, [
        hasSelected,
        debouncedQuery,
        isOpen,
        initialLoaded,
        initialSuggestions.length,
        fallbackCatalog.length,
        sourceId,
        sourceName
    ])

    const updatePosition = useCallback(() => {
        if (!inputRef.current) return
        const rect = inputRef.current.getBoundingClientRect()
        const minWidth = Math.max(rect.width, 320)
        const maxLeft = Math.max(8, window.innerWidth - minWidth - 8)
        setCoords({
            top: rect.bottom + 4,
            left: Math.min(rect.left, maxLeft),
            width: minWidth
        })
    }, [])

    useEffect(() => {
        if (!isOpen || hasSelected) return

        let rafId = null
        const scheduleUpdate = () => {
            if (rafId !== null) return
            rafId = window.requestAnimationFrame(() => {
                rafId = null
                updatePosition()
            })
        }

        const handleClickOutside = (event) => {
            const inWrapper = wrapperRef.current && wrapperRef.current.contains(event.target)
            const inMenu = menuRef.current && menuRef.current.contains(event.target)
            if (!inWrapper && !inMenu) {
                setIsOpen(false)
            }
        }

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setIsOpen(false)
            }
        }

        scheduleUpdate()
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleKeyDown)
        window.addEventListener('scroll', scheduleUpdate, { capture: true, passive: true })
        window.addEventListener('resize', scheduleUpdate, { passive: true })

        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId)
            }
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleKeyDown)
            window.removeEventListener('scroll', scheduleUpdate, { capture: true })
            window.removeEventListener('resize', scheduleUpdate)
        }
    }, [isOpen, hasSelected, updatePosition])

    const handleSelect = useCallback((item) => {
        onSelectTarget(item)
        setSearchText('')
        setIsOpen(false)
    }, [onSelectTarget])

    const handleClearSelection = useCallback(() => {
        onSelectTarget(null)
        setSearchText('')
        setIsOpen(true)
    }, [onSelectTarget])

    const activeQuery = debouncedQuery.trim()
    const isShowingSearch = searchText.trim().length > 0 && activeQuery.length > 0
    const isLoading = loadingInitial || loadingSearch || (searchText.trim().length > 0 && searchText.trim() !== activeQuery)

    const visibleItems = useMemo(() => {
        if (isShowingSearch) return searchResults
        if (initialSuggestions.length > 0) return initialSuggestions
        return fallbackCatalog
    }, [isShowingSearch, searchResults, initialSuggestions, fallbackCatalog])

    const listTitle = isShowingSearch
        ? 'Resultados del catálogo'
        : (initialSuggestions.length > 0 ? 'Sugerencias similares' : 'Catálogo de productos')

    if (selectedTarget) {
        const catLabel = formatCategoryLabel(selectedTarget)
        return (
            <div className="w-full min-h-[42px] bg-slate-950 border border-fuchsia-500/40 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <GitMerge className="h-3.5 w-3.5 text-fuchsia-400 shrink-0" />
                        <span className="text-[10px] font-black text-fuchsia-300 bg-fuchsia-500/15 border border-fuchsia-500/25 px-1.5 py-0.5 rounded shrink-0">
                            #{selectedTarget.producto_id}
                        </span>
                        <span className="text-xs font-black text-white truncate" title={selectedTarget.nombre}>
                            {selectedTarget.nombre}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400 font-semibold truncate">
                        <span className={catLabel ? 'text-slate-400 truncate' : 'text-amber-400'}>
                            {catLabel || 'Sin Categoría'}
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="text-emerald-400 font-bold shrink-0">
                            {formatCurrency(selectedTarget.ultimo_precio_venta)}
                        </span>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={handleClearSelection}
                    disabled={disabled}
                    aria-label="Cambiar producto destino"
                    title="Cambiar producto destino"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
        )
    }

    const dropdownMenu = isOpen && (
        <div
            ref={menuRef}
            className="fixed z-[9999] bg-slate-950 border border-fuchsia-500/30 rounded-xl shadow-2xl shadow-black/70 overflow-hidden"
            style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                width: `${coords.width}px`
            }}
        >
            <div className="px-3 py-1.5 bg-slate-900/90 border-b border-white/5 flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
                    {listTitle}
                </span>
                {isLoading && <Loader2 className="h-3 w-3 animate-spin text-fuchsia-400" />}
            </div>

            {visibleItems.length === 0 ? (
                <div className="px-3 py-4 text-xs text-slate-400 text-center font-medium">
                    {isLoading ? 'Buscando productos...' : 'No se encontraron productos coincidentes'}
                </div>
            ) : (
                <ul className="max-h-64 overflow-y-auto divide-y divide-white/5">
                    {visibleItems.map((item) => {
                        const catLabel = formatCategoryLabel(item)
                        return (
                            <li key={item.producto_id}>
                                <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => handleSelect(item)}
                                    className="w-full text-left px-3 py-2.5 hover:bg-fuchsia-500/10 transition-colors cursor-pointer flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-black text-slate-500 shrink-0">
                                                #{item.producto_id}
                                            </span>
                                            <span className="text-xs font-bold text-white truncate">
                                                {item.nombre}
                                            </span>
                                        </div>
                                        <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                                            <span className={catLabel
                                                ? 'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold truncate max-w-[220px]'
                                                : 'px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 font-semibold'
                                            }>
                                                {catLabel || 'Sin Categoría'}
                                            </span>
                                        </div>
                                    </div>
                                    <span className="text-xs font-black text-emerald-400 shrink-0 tabular-nums">
                                        {formatCurrency(item.ultimo_precio_venta)}
                                    </span>
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )

    return (
        <div ref={wrapperRef} className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-fuchsia-400 pointer-events-none" />
            <input
                ref={inputRef}
                type="text"
                disabled={disabled}
                aria-label={`Buscar producto destino para ${sourceName}`}
                placeholder="¿Duplicado de cuál? Buscar..."
                value={searchText}
                onChange={(e) => {
                    setSearchText(e.target.value)
                    setIsOpen(true)
                    updatePosition()
                }}
                onFocus={() => {
                    updatePosition()
                    setIsOpen(true)
                }}
                className="w-full min-h-[42px] bg-slate-950 border border-fuchsia-500/35 text-white text-xs font-bold rounded-xl pl-8 pr-8 py-2.5 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50 disabled:opacity-50"
            />
            {isLoading && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-fuchsia-400 pointer-events-none" />
            )}
            {dropdownMenu && createPortal(dropdownMenu, document.body)}
        </div>
    )
}

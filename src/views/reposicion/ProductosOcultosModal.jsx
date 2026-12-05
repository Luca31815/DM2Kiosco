import React, { useState, useMemo } from 'react'
import { X, Search, RotateCcw, EyeOff } from 'lucide-react'

const ProductosOcultosModal = ({ isOpen, onClose, hiddenProducts = [], onRestore }) => {
    const [search, setSearch] = useState('')

    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase()
        if (!needle) return hiddenProducts
        return hiddenProducts.filter((p) =>
            String(p.nombre || '').toLowerCase().includes(needle) ||
            String(p.ultimo_proveedor || '').toLowerCase().includes(needle) ||
            String(p.categoria || '').toLowerCase().includes(needle)
        )
    }, [hiddenProducts, search])

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4">
            <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/10 shadow-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <EyeOff className="h-5 w-5 text-slate-400 shrink-0" />
                        <h3 className="text-base font-black text-white truncate">
                            Productos ocultos ({hiddenProducts.length})
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar productos ocultos"
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="px-5 py-3 border-b border-white/5 shrink-0">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar entre los ocultos..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-white/5">
                    {hiddenProducts.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-400">
                            No tenés productos ocultos. Tocá el ícono del ojo tachado en cualquier producto para sacarlo de la lista.
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-400">
                            Ningún oculto coincide con la búsqueda.
                        </div>
                    ) : (
                        filtered.map((p) => (
                            <div key={p.producto_id || p.nombre} className="px-5 py-3 flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-white break-words">{p.nombre}</div>
                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                        {p.ultimo_proveedor || 'Sin proveedor'}
                                        {p.categoria ? ` · ${p.categoria}` : ''}
                                        {` · Stock est.: ${p.stock_estimado ?? 0} u.`}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onRestore(p)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/35 text-blue-300 text-xs font-black shrink-0 transition-colors"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Volver a agregar
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}

export default ProductosOcultosModal

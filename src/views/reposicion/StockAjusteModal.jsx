import React, { useState } from 'react'
import { X, Check, Loader2, ClipboardCheck, AlertTriangle, Package } from 'lucide-react'
import { toast } from 'react-hot-toast'
import * as api from '../../services/api'
import { invalidatePredictiveStock } from '../../hooks/useData'

const MERMA_MOTIVOS = ['Consumo propio', 'Vencido', 'Roto / Dañado', 'Faltante']

const StockAjusteModalContent = ({ onClose, product, availableSuppliers = [], onAssignSupplier }) => {
    const [proveedor, setProveedor] = useState(() => product.proveedor_manual || '')
    const [tab, setTab] = useState('RECUENTO')
    const [cantidad, setCantidad] = useState(() => String(product.stock_estimado ?? 0))
    const [motivo, setMotivo] = useState('Consumo propio')
    const [multiplo, setMultiplo] = useState(() => (product.bulto_manual ? String(product.bulto_manual) : ''))
    const [saving, setSaving] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        const numQty = Number(cantidad)
        if (!Number.isFinite(numQty) || (tab === 'RECUENTO' && numQty < 0) || (tab === 'MERMA' && numQty <= 0)) {
            toast.error(tab === 'RECUENTO' ? 'Ingresá cuántas unidades ves (0 o más)' : 'Ingresá cuántas unidades se perdieron (mayor a 0)')
            return
        }

        setSaving(true)
        try {
            await api.registrarAjusteAlmacen({
                producto_id: product.producto_id,
                tipo: tab,
                cantidad: numQty,
                motivo: tab === 'MERMA' ? motivo : `Recuento rápido: quedan ${numQty} u.`,
            })

            const parsedMult = multiplo.trim() === '' ? null : Number(multiplo)
            const currentManual = product.bulto_manual ?? null
            if (parsedMult !== currentManual) {
                if (parsedMult === null || (Number.isInteger(parsedMult) && parsedMult >= 1)) {
                    await api.actualizarMultiploProducto(product.producto_id, parsedMult)
                }
            }

            const currentManualProv = product.proveedor_manual || ''
            if (onAssignSupplier && proveedor !== currentManualProv) {
                onAssignSupplier(product, proveedor)
            }

            toast.success(
                tab === 'RECUENTO'
                    ? `Stock de ${product.nombre} calibrado a ${numQty} u.`
                    : `Descontadas ${numQty} u. (${motivo}) de ${product.nombre}`
            )
            invalidatePredictiveStock()
            onClose()
        } catch (err) {
            toast.error(err?.message || 'No se pudo guardar el ajuste')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/10 shadow-2xl overflow-hidden">
                <div className="px-6 py-5 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                            Calibrar en Góndola
                        </span>
                        <h3 className="text-base font-black text-white leading-snug mt-0.5 break-words">
                            {product.nombre}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Estimado actual: <strong className="text-white">{product.stock_estimado} u.</strong>
                            {' · '}Histórico: <span className="text-slate-300">{product.stock_historico} u.</span>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar modal"
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto">
                    {/* Selector de modo */}
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950/70 border border-white/5">
                        <button
                            type="button"
                            onClick={() => {
                                setTab('RECUENTO')
                                setCantidad(String(product.stock_estimado ?? 0))
                            }}
                            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all ${
                                tab === 'RECUENTO'
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <ClipboardCheck className="h-4 w-4" />
                            Contar stock real
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setTab('MERMA')
                                setCantidad('1')
                            }}
                            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all ${
                                tab === 'MERMA'
                                    ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/25'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <AlertTriangle className="h-4 w-4" />
                            Registrar merma
                        </button>
                    </div>

                    {tab === 'RECUENTO' ? (
                        <label className="block space-y-2">
                            <span className="text-xs font-bold text-slate-300">
                                ¿Cuántas unidades hay físicamente ahora?
                            </span>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                value={cantidad}
                                onChange={(e) => setCantidad(e.target.value)}
                                className="w-full px-4 py-3 rounded-2xl bg-slate-800 border border-white/10 text-xl font-black text-white tabular-nums outline-none focus:ring-2 focus:ring-blue-500/50"
                                autoFocus
                            />
                            <span className="block text-[11px] text-slate-400">
                                Esto deja el producto en confianza <strong className="text-emerald-400">Confiable</strong> desde hoy.
                            </span>
                        </label>
                    ) : (
                        <div className="space-y-4">
                            <label className="block space-y-2">
                                <span className="text-xs font-bold text-slate-300">
                                    ¿Cuántas unidades se descontaron sin venta?
                                </span>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={cantidad}
                                    onChange={(e) => setCantidad(e.target.value)}
                                    className="w-full px-4 py-3 rounded-2xl bg-slate-800 border border-white/10 text-xl font-black text-white tabular-nums outline-none focus:ring-2 focus:ring-rose-500/50"
                                    autoFocus
                                />
                            </label>

                            <div className="space-y-2">
                                <span className="text-xs font-bold text-slate-400 block">Motivo</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {MERMA_MOTIVOS.map((m) => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => setMotivo(m)}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                                motivo === m
                                                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                                    : 'bg-slate-800 text-slate-400 border-white/10 hover:text-white'
                                            }`}
                                        >
                                            {m}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Proveedor habitual */}
                    {availableSuppliers.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-slate-800/50 border border-white/5 space-y-2">
                            <span className="text-xs font-bold text-slate-300 block">Proveedor habitual</span>
                            <select
                                aria-label="Proveedor habitual del producto"
                                value={proveedor}
                                onChange={(e) => setProveedor(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            >
                                <option value="" className="bg-slate-900">
                                    Automático{product.ultimo_proveedor && !product.proveedor_manual ? ` (${product.ultimo_proveedor})` : ''}
                                </option>
                                {availableSuppliers.map((s) => (
                                    <option key={s} value={s} className="bg-slate-900">{s}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Pack / bulto fijo opcional */}
                    <div className="p-3.5 rounded-2xl bg-slate-800/50 border border-white/5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-300 flex items-center gap-1.5">
                                <Package className="h-3.5 w-3.5 text-amber-400" /> Pack / Bulto habitual
                            </span>
                            <span className="text-[11px] text-slate-400">
                                Detectado: <strong className="text-white">x{product.bulto_inferido || 1}</strong>
                            </span>
                        </div>
                        <input
                            type="number"
                            min="1"
                            placeholder={`Automático (x${product.bulto_inferido || 1}) — dejá vacío para auto`}
                            value={multiplo}
                            onChange={(e) => setMultiplo(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-black transition-all shadow-lg disabled:opacity-50 ${
                                tab === 'RECUENTO'
                                    ? 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/25'
                                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                            }`}
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            {tab === 'RECUENTO' ? 'Guardar conteo' : 'Descontar merma'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

const StockAjusteModal = ({ isOpen, onClose, product, availableSuppliers = [], onAssignSupplier }) => {
    if (!isOpen || !product) return null
    const modalKey = `${product.producto_id}-${product.stock_estimado ?? 0}-${product.proveedor_manual || ''}`
    return (
        <StockAjusteModalContent
            key={modalKey}
            onClose={onClose}
            product={product}
            availableSuppliers={availableSuppliers}
            onAssignSupplier={onAssignSupplier}
        />
    )
}

export default StockAjusteModal

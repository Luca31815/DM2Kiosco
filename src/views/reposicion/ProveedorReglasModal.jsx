import React, { useState } from 'react'
import { X, Save, Loader2, SlidersHorizontal, Calendar, Truck, DollarSign, Package, Layers, Phone } from 'lucide-react'
import { toast } from 'react-hot-toast'
import * as api from '../../services/api'
import { invalidateProveedoresConfig } from '../../hooks/useData'
import { DAYS_ORDER, DAY_LABELS } from './reposicionUtils'

const DEFAULT_FORM = {
    monto_minimo: 0,
    unidades_minimas: 0,
    skus_minimos: 0,
    dias_cobertura_objetivo: 7,
    dias_entrega: 1,
    cualquier_dia: true,
    dias_pedido: [],
    telefono_whatsapp: '',
    notas: '',
}

const buildInitialForm = (initialConfig) => {
    if (!initialConfig) return DEFAULT_FORM
    return {
        monto_minimo: Number(initialConfig.monto_minimo || 0),
        unidades_minimas: Number(initialConfig.unidades_minimas || 0),
        skus_minimos: Number(initialConfig.skus_minimos || 0),
        dias_cobertura_objetivo: Number(initialConfig.dias_cobertura_objetivo || 7),
        dias_entrega: Number(initialConfig.dias_entrega ?? 1),
        cualquier_dia: initialConfig.cualquier_dia !== false,
        dias_pedido: Array.isArray(initialConfig.dias_pedido) ? initialConfig.dias_pedido : [],
        telefono_whatsapp: initialConfig.telefono_whatsapp || '',
        notas: initialConfig.notas || '',
    }
}

const ProveedorReglasModalContent = ({ onClose, proveedor, initialConfig }) => {
    const [form, setForm] = useState(() => buildInitialForm(initialConfig))
    const [saving, setSaving] = useState(false)

    const toggleDay = (day) => {
        setForm((prev) => {
            const exists = prev.dias_pedido.includes(day)
            const nextDays = exists
                ? prev.dias_pedido.filter((d) => d !== day)
                : [...prev.dias_pedido, day]
            return { ...prev, dias_pedido: nextDays, cualquier_dia: false }
        })
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setSaving(true)
        try {
            await api.guardarProveedorConfig({
                proveedor,
                ...form,
                dias_pedido: form.cualquier_dia ? [] : form.dias_pedido,
            })
            toast.success(`Reglas guardadas para ${proveedor}`)
            invalidateProveedoresConfig()
            onClose()
        } catch (err) {
            toast.error(err?.message || 'No se pudieron guardar las reglas')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/10 shadow-2xl overflow-hidden">
                <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-slate-900/90 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-400">
                            <SlidersHorizontal className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-lg font-black text-white truncate">Reglas de Compra</h3>
                            <p className="text-xs font-bold text-blue-400 truncate">{proveedor}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar modal"
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                    {/* Mínimos de compra */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <DollarSign className="h-3.5 w-3.5 text-emerald-400" /> Mínimo ($)
                            </span>
                            <input
                                type="number"
                                min="0"
                                step="500"
                                value={form.monto_minimo}
                                onChange={(e) => setForm((f) => ({ ...f, monto_minimo: Number(e.target.value || 0) }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                        </label>

                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <Package className="h-3.5 w-3.5 text-sky-400" /> Mín. unidades
                            </span>
                            <input
                                type="number"
                                min="0"
                                value={form.unidades_minimas}
                                onChange={(e) => setForm((f) => ({ ...f, unidades_minimas: Number(e.target.value || 0) }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                        </label>

                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <Layers className="h-3.5 w-3.5 text-violet-400" /> Mín. productos
                            </span>
                            <input
                                type="number"
                                min="0"
                                value={form.skus_minimos}
                                onChange={(e) => setForm((f) => ({ ...f, skus_minimos: Number(e.target.value || 0) }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                        </label>
                    </div>

                    {/* Cobertura y entrega */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <Calendar className="h-3.5 w-3.5 text-amber-400" /> Comprar para (días)
                            </span>
                            <input
                                type="number"
                                min="1"
                                max="90"
                                value={form.dias_cobertura_objetivo}
                                onChange={(e) => setForm((f) => ({ ...f, dias_cobertura_objetivo: Math.max(1, Number(e.target.value || 7)) }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                            <span className="block text-[10px] text-slate-500">Cuántos días de venta querés cubrir en cada pedido</span>
                        </label>

                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <Truck className="h-3.5 w-3.5 text-cyan-400" /> Demora entrega (días)
                            </span>
                            <input
                                type="number"
                                min="0"
                                max="30"
                                value={form.dias_entrega}
                                onChange={(e) => setForm((f) => ({ ...f, dias_entrega: Math.max(0, Number(e.target.value || 0)) }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                            <span className="block text-[10px] text-slate-500">0 = lo traés en el día, 1 = al día siguiente</span>
                        </label>
                    </div>

                    {/* Días de pedido / visita */}
                    <div className="space-y-2.5 p-4 rounded-2xl bg-slate-800/60 border border-white/5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                                ¿Qué días se le pide o pasa?
                            </span>
                            <button
                                type="button"
                                onClick={() => setForm((f) => ({ ...f, cualquier_dia: !f.cualquier_dia }))}
                                className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                    form.cualquier_dia
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                        : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                }`}
                            >
                                {form.cualquier_dia ? '✓ Cualquier día' : 'Días fijos'}
                            </button>
                        </div>

                        {!form.cualquier_dia && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {DAYS_ORDER.map((day) => {
                                    const active = form.dias_pedido.includes(day)
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => toggleDay(day)}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                                active
                                                    ? 'bg-blue-600 text-white border-blue-400 shadow-sm shadow-blue-600/30'
                                                    : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                            }`}
                                        >
                                            {DAY_LABELS[day]}
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>

                    {/* WhatsApp y notas */}
                    <div className="grid grid-cols-1 gap-3">
                        <label className="block space-y-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <Phone className="h-3.5 w-3.5 text-emerald-400" /> WhatsApp del proveedor (opcional)
                            </span>
                            <input
                                type="text"
                                placeholder="Ej: 5491123456789"
                                value={form.telefono_whatsapp}
                                onChange={(e) => setForm((f) => ({ ...f, telefono_whatsapp: e.target.value }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                        </label>

                        <label className="block space-y-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Notas (opcional)
                            </span>
                            <input
                                type="text"
                                placeholder="Ej: Pide antes de las 12hs, envío gratis desde $60.000..."
                                value={form.notas}
                                onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
                                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50"
                            />
                        </label>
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
                            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-black transition-all shadow-lg shadow-blue-600/25"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            Guardar reglas
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

const ProveedorReglasModal = ({ isOpen, onClose, proveedor, initialConfig }) => {
    if (!isOpen || !proveedor) return null
    const modalKey = `${proveedor}-${initialConfig?.updated_at || 'new'}`
    return (
        <ProveedorReglasModalContent
            key={modalKey}
            onClose={onClose}
            proveedor={proveedor}
            initialConfig={initialConfig}
        />
    )
}

export default ProveedorReglasModal

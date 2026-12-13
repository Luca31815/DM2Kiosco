import React, { useState, useEffect, useRef } from 'react'
import { Check, X, Pencil, Loader2 } from 'lucide-react'
import { toast } from 'react-hot-toast'

const BLOCKED_NUMBER_KEYS = new Set(['-', '+', 'e', 'E', '.', ','])

/**
 * Input inline montado bajo demanda para inicializar el estado sin useEffect setState.
 */
const InlineStockInput = ({
    product,
    initialValue,
    isSaving,
    onCancelEdit,
    onSaveStock,
}) => {
    const [value, setValue] = useState(() => initialValue)
    const inputRef = useRef(null)

    useEffect(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
    }, [])

    const handleConfirm = async () => {
        if (isSaving || !onSaveStock) return
        const trimmed = String(value).trim()
        if (trimmed === '') {
            toast.error('Ingresá cuántas unidades hay (0 o más)')
            inputRef.current?.focus()
            return
        }
        const parsed = Number(trimmed)
        if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
            toast.error('Ingresá un número entero mayor o igual a 0')
            inputRef.current?.focus()
            return
        }
        const ok = await onSaveStock(product, parsed)
        if (ok) onCancelEdit()
    }

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault()
            handleConfirm()
            return
        }
        if (e.key === 'Escape') {
            e.preventDefault()
            if (!isSaving) onCancelEdit()
            return
        }
        if (BLOCKED_NUMBER_KEYS.has(e.key)) {
            e.preventDefault()
        }
    }

    return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-blue-500/50 p-0.5 shadow-sm shadow-blue-500/10">
            <span className="text-[10px] font-bold text-slate-400 pl-1 select-none hidden sm:inline">
                Stock:
            </span>
            <input
                ref={inputRef}
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                disabled={isSaving}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label={`Nuevo stock físico para ${product.nombre}`}
                className="w-12 sm:w-14 px-1 py-0.5 rounded bg-slate-950/90 text-[11px] font-black text-white text-center tabular-nums outline-none focus:ring-1 focus:ring-blue-400 disabled:opacity-60"
            />
            <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirm}
                title="Guardar recuento (Enter)"
                aria-label={`Guardar stock de ${product.nombre}`}
                className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
            >
                {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
            </button>
            <button
                type="button"
                disabled={isSaving}
                onClick={onCancelEdit}
                title="Cancelar (Esc)"
                aria-label={`Cancelar edición de stock de ${product.nombre}`}
                className="p-1 rounded-md bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors disabled:opacity-50"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}

/**
 * Indicador compacto de stock físico con edición rápida inline (RECUENTO).
 */
const InlineStockEditor = ({
    product = null,
    fallbackStock = 0,
    isEditing = false,
    isSaving = false,
    onStartEdit,
    onCancelEdit,
    onSaveStock,
}) => {
    if (!product?.producto_id) {
        return (
            <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                Stock: <strong className="text-slate-200">{fallbackStock} u.</strong>
            </span>
        )
    }

    const stockDisplay = Math.max(0, Math.round(Number(product.stock_estimado ?? fallbackStock ?? 0)))

    if (isEditing) {
        return (
            <InlineStockInput
                key={`${product.producto_id}-${stockDisplay}`}
                product={product}
                initialValue={String(stockDisplay)}
                isSaving={isSaving}
                onCancelEdit={onCancelEdit}
                onSaveStock={onSaveStock}
            />
        )
    }

    return (
        <button
            type="button"
            disabled={isSaving}
            onClick={() => {
                if (!isSaving && onStartEdit) onStartEdit()
            }}
            title="Clic para corregir stock físico"
            aria-label={`Corregir stock físico de ${product.nombre} (actual: ${stockDisplay} u.)`}
            className="group inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-800/80 hover:bg-blue-500/20 border border-white/10 hover:border-blue-400/40 text-[10px] font-bold text-slate-300 hover:text-white transition-colors tabular-nums disabled:opacity-60"
        >
            {isSaving && <Loader2 className="h-2.5 w-2.5 animate-spin text-blue-400 shrink-0" />}
            <span>
                Stock: <strong className="text-slate-100">{stockDisplay} u.</strong>
            </span>
            {!isSaving && (
                <Pencil className="h-2.5 w-2.5 text-slate-500 group-hover:text-blue-300 shrink-0 transition-colors" />
            )}
        </button>
    )
}

export default InlineStockEditor

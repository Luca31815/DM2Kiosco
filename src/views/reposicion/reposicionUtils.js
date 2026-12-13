export const DAYS_ORDER = ['LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB', 'DOM']

export const DAY_LABELS = {
    LUN: 'Lun',
    MAR: 'Mar',
    MIE: 'Mié',
    JUE: 'Jue',
    VIE: 'Vie',
    SAB: 'Sáb',
    DOM: 'Dom',
}

// JS Date.getDay(): 0 = DOM, 1 = LUN, ..., 6 = SAB
const JS_DAY_TO_CODE = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB']

export const URGENCY_META = {
    CRITICO: {
        label: 'Crítico',
        shortLabel: 'Pedir ya',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        dotClass: 'bg-rose-500',
    },
    REPONER_PRONTO: {
        label: 'Reponer pronto',
        shortLabel: 'Pronto',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dotClass: 'bg-amber-400',
    },
    ACELERANDO: {
        label: 'Volando 🔥',
        shortLabel: 'Acelera',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
        dotClass: 'bg-orange-400',
    },
    REVISAR_STOCK: {
        label: 'Revisar stock',
        shortLabel: 'Revisar',
        badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
        dotClass: 'bg-violet-400',
    },
    OK: {
        label: 'Cubierto',
        shortLabel: 'OK',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        dotClass: 'bg-emerald-400',
    },
    SIN_MOVIMIENTO: {
        label: 'Sin ventas',
        shortLabel: 'Sin mov.',
        badgeClass: 'bg-slate-700/40 text-slate-400 border-white/10',
        dotClass: 'bg-slate-500',
    },
}

export const METODO_LABELS = {
    RECUENTO_RECIENTE: 'Conteo físico reciente',
    ULTIMAS_2_COMPRAS: 'Últimas 2 compras',
    ULTIMA_COMPRA: 'Última compra',
    HISTORICO: 'Histórico acumulado',
}

export const CONFIANZA_META = {
    ALTA: {
        label: 'Confiable',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    MEDIA: {
        label: 'Estimado',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    },
    REVISAR: {
        label: 'Revisar en góndola',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    },
}

const AR_PACE_DECIMAL_FMT = new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 1,
})

export function formatARS(value) {
    const num = Number(value || 0)
    return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        maximumFractionDigits: 0,
    }).format(Number.isFinite(num) ? num : 0)
}

export function formatSalesPace(ventasDiarias) {
    const v = Number(ventasDiarias || 0)
    if (!Number.isFinite(v) || v <= 0) {
        return { label: 'Sin ventas', shortLabel: 'Sin ventas', isZero: true }
    }
    const diasPorUnidad = 1 / v
    if (diasPorUnidad >= 1.5) {
        const dias = Math.round(diasPorUnidad)
        if (dias > 90) {
            return { label: '1 cada +90 días', shortLabel: '1 c/+90d', isZero: false }
        }
        return { label: `1 cada ${dias} días`, shortLabel: `1 c/${dias}d`, isZero: false }
    }
    const rounded = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10
    const formatted = AR_PACE_DECIMAL_FMT.format(rounded)
    return {
        label: `~${formatted} u/día`,
        shortLabel: `~${formatted}/día`,
        isZero: false,
    }
}

export function getSupplierScheduleInfo(config, nowDate = new Date()) {
    if (!config || config.cualquier_dia !== false || !Array.isArray(config.dias_pedido) || config.dias_pedido.length === 0) {
        const diasEntrega = Number(config?.dias_entrega ?? 1)
        return {
            cualquierDia: true,
            pasaHoy: false,
            pasaManana: false,
            diasHastaProximoPedido: 0,
            diasEntrega,
            label: 'Cualquier día',
            badgeTone: 'neutral',
        }
    }

    const allowed = new Set(config.dias_pedido.map((d) => String(d).trim().toUpperCase()))
    const todayIdx = nowDate.getDay()
    let minOffset = null

    for (let offset = 0; offset < 7; offset += 1) {
        const code = JS_DAY_TO_CODE[(todayIdx + offset) % 7]
        if (allowed.has(code)) {
            minOffset = offset
            break
        }
    }

    const diasEntrega = Number(config.dias_entrega ?? 1)
    if (minOffset === null) {
        return {
            cualquierDia: true,
            pasaHoy: false,
            pasaManana: false,
            diasHastaProximoPedido: 0,
            diasEntrega,
            label: 'Cualquier día',
            badgeTone: 'neutral',
        }
    }

    if (minOffset === 0) {
        return {
            cualquierDia: false,
            pasaHoy: true,
            pasaManana: false,
            diasHastaProximoPedido: 0,
            diasEntrega,
            label: 'Pide / Pasa HOY',
            badgeTone: 'hot',
        }
    }

    if (minOffset === 1) {
        return {
            cualquierDia: false,
            pasaHoy: false,
            pasaManana: true,
            diasHastaProximoPedido: 1,
            diasEntrega,
            label: 'Pide MAÑANA',
            badgeTone: 'warm',
        }
    }

    const nextCode = JS_DAY_TO_CODE[(todayIdx + minOffset) % 7]
    return {
        cualquierDia: false,
        pasaHoy: false,
        pasaManana: false,
        diasHastaProximoPedido: minOffset,
        diasEntrega,
        label: `Próx. ${DAY_LABELS[nextCode] || nextCode} (en ${minOffset}d)`,
        badgeTone: 'cool',
    }
}

export function evaluateSupplierOrder(selectedItems = [], config = null) {
    let totalMonto = 0
    let totalUnidades = 0
    let totalSkus = 0

    for (const item of selectedItems) {
        const qty = Math.max(0, Number(item.qty || 0))
        if (qty <= 0) continue
        totalSkus += 1
        totalUnidades += qty
        totalMonto += qty * Number(item.ultimo_costo || 0)
    }

    const montoMin = Math.max(0, Number(config?.monto_minimo || 0))
    const unidadesMin = Math.max(0, Number(config?.unidades_minimas || 0))
    const skusMin = Math.max(0, Number(config?.skus_minimos || 0))

    const rules = []
    if (montoMin > 0) {
        const pct = Math.min(100, Math.round((totalMonto / montoMin) * 100))
        rules.push({
            key: 'monto',
            label: 'Monto mínimo',
            actual: totalMonto,
            objetivo: montoMin,
            faltante: Math.max(0, montoMin - totalMonto),
            pct,
            cumplida: totalMonto >= montoMin,
            formattedActual: formatARS(totalMonto),
            formattedObjetivo: formatARS(montoMin),
            formattedFaltante: formatARS(Math.max(0, montoMin - totalMonto)),
        })
    }
    if (unidadesMin > 0) {
        const pct = Math.min(100, Math.round((totalUnidades / unidadesMin) * 100))
        rules.push({
            key: 'unidades',
            label: 'Unidades mínimas',
            actual: totalUnidades,
            objetivo: unidadesMin,
            faltante: Math.max(0, unidadesMin - totalUnidades),
            pct,
            cumplida: totalUnidades >= unidadesMin,
            formattedActual: `${totalUnidades} u.`,
            formattedObjetivo: `${unidadesMin} u.`,
            formattedFaltante: `${Math.max(0, unidadesMin - totalUnidades)} u.`,
        })
    }
    if (skusMin > 0) {
        const pct = Math.min(100, Math.round((totalSkus / skusMin) * 100))
        rules.push({
            key: 'skus',
            label: 'Productos distintos',
            actual: totalSkus,
            objetivo: skusMin,
            faltante: Math.max(0, skusMin - totalSkus),
            pct,
            cumplida: totalSkus >= skusMin,
            formattedActual: `${totalSkus} prod.`,
            formattedObjetivo: `${skusMin} prod.`,
            formattedFaltante: `${Math.max(0, skusMin - totalSkus)} prod.`,
        })
    }

    const hasRules = rules.length > 0
    const cumpleTodo = totalSkus > 0 && rules.every((r) => r.cumplida)

    return {
        totalMonto: Math.round(totalMonto),
        totalUnidades,
        totalSkus,
        hasRules,
        cumpleTodo,
        rules,
    }
}

export function getSmartFillerSuggestions(allSupplierProducts = [], selectedNamesSet = new Set(), limit = 4) {
    return allSupplierProducts
        .filter((p) => {
            if (selectedNamesSet.has(p.nombre)) return false
            if (Number(p.ventas_diarias_promedio || 0) <= 0) return false
            return true
        })
        .map((p) => {
            const bulto = Math.max(1, Number(p.bulto_efectivo || 1))
            const sugerido = Number(p.cantidad_sugerida || 0) > 0 ? Number(p.cantidad_sugerida) : bulto
            const diasPedir = p.dias_para_pedir === null || p.dias_para_pedir === undefined ? 999 : Number(p.dias_para_pedir)
            const vel = Number(p.ventas_diarias_promedio || 0)
            const margen = Math.max(0, Number(p.margen_pct || 0))
            // Priorizar los que antes se van a quedar sin stock, luego mayor rotación y margen
            const fillerScore = (100 / Math.max(0.5, diasPedir + 1)) + (vel * 12) + (margen * 0.25)
            return {
                ...p,
                fillerQty: sugerido,
                fillerCosto: Math.round(sugerido * Number(p.ultimo_costo || 0)),
                fillerScore,
            }
        })
        .sort((a, b) => b.fillerScore - a.fillerScore)
        .slice(0, limit)
}

export function isCigarrilloProduct(item) {
    const cat = String(item?.categoria || '').trim().toUpperCase()
    const sub = String(item?.subcategoria || '').trim().toUpperCase()
    if (sub === 'CIGARRILLOS') return true
    if (!cat.includes('CIGARRILLO')) return false
    return (
        !sub.includes('ENCENDEDOR')
        && !sub.includes('ACCESORIO')
        && !sub.includes('TABACO')
        && !sub.includes('SEDA')
    )
}

export function getItemPackMeta(item) {
    if (isCigarrilloProduct(item)) {
        return { supportsPack: true, kind: 'cigarrillo', packSize: 10, stepPack: 5 }
    }
    const bulto = Math.max(1, Math.round(Number(item?.bulto_efectivo || 1)))
    if (bulto > 1) {
        return { supportsPack: true, kind: 'pack', packSize: bulto, stepPack: bulto }
    }
    return { supportsPack: false, kind: 'unit', packSize: 1, stepPack: 1 }
}

export function formatOrderQty(item, qtyFormatMap = null) {
    const qty = Math.max(0, Math.round(Number(item?.qty || 0)))
    const meta = getItemPackMeta(item)
    const savedMode = qtyFormatMap && item?.nombre ? qtyFormatMap[item.nombre] : null
    const mode = meta.supportsPack ? (savedMode === 'units' ? 'units' : 'pack') : 'units'

    if (mode === 'pack') {
        if (meta.kind === 'cigarrillo') {
            if (qty > 0 && qty % 5 === 0) {
                const enteros = Math.floor(qty / 10)
                const medio = qty % 10 === 5
                const token = enteros > 0 ? (medio ? `${enteros} 1/2` : String(enteros)) : '1/2'
                return { mode: 'pack', effectivePack: true, token, linePrefix: token, meta }
            }
            return { mode: 'pack', effectivePack: false, token: `${qty} u.`, linePrefix: `${qty} x`, meta }
        }
        if (meta.kind === 'pack') {
            if (qty > 0 && qty % meta.packSize === 0) {
                const packs = qty / meta.packSize
                const token = `${packs}x`
                return { mode: 'pack', effectivePack: true, token, linePrefix: token, meta }
            }
            return { mode: 'pack', effectivePack: false, token: `${qty} u.`, linePrefix: `${qty} x`, meta }
        }
    }

    return { mode: 'units', effectivePack: false, token: `${qty} u.`, linePrefix: `${qty} x`, meta }
}

export function buildWhatsAppOrderText(
    proveedor,
    selectedItems = [],
    totalEstimado = 0,
    { includeTotal = false, headerPrefix = true, qtyFormatMap = null } = {}
) {
    const validItems = selectedItems.filter((item) => Number(item.qty || 0) > 0)
    if (validItems.length === 0) return ''

    const provName = String(proveedor || 'SIN PROVEEDOR').trim()
    const lines = []
    if (headerPrefix) {
        lines.push(`Hola! Te paso pedido para *${provName}* (DM2 Kiosco):`, '')
    } else {
        lines.push(`*${provName}*`, '')
    }

    for (const item of validItems) {
        const { linePrefix } = formatOrderQty(item, qtyFormatMap)
        lines.push(`• ${linePrefix} ${item.nombre}`)
    }

    if (includeTotal) {
        lines.push('', `Total aprox.: ${formatARS(totalEstimado)} (${validItems.length} productos)`)
    }
    return lines.join('\n')
}

export function buildAllSuppliersOrderText(supplierGroups = [], options = {}) {
    const blocks = []
    for (const group of supplierGroups) {
        const txt = buildWhatsAppOrderText(group.proveedor, group.items, group.totalMonto ?? group.totalEstimado ?? 0, options)
        if (txt) blocks.push(txt)
    }
    return blocks.join('\n\n━━━━━━━━━━━━━━\n\n')
}

export function groupOrderDraftBySupplier(draftMap = {}, productsMap = new Map()) {
    const groups = new Map()
    const entries = Object.values(draftMap || {})

    for (const entry of entries) {
        if (!entry || !entry.nombre) continue
        const qty = Math.max(0, Number(entry.qty || 0))
        if (qty <= 0) continue

        const prod = productsMap instanceof Map ? productsMap.get(entry.nombre) : productsMap?.[entry.nombre]
        const prov = String(entry.proveedor || prod?.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase() || 'SIN PROVEEDOR'
        const costoUnit = Number(prod?.ultimo_costo || 0)
        const subtotal = Math.round(qty * costoUnit)

        if (!groups.has(prov)) {
            groups.set(prov, {
                proveedor: prov,
                items: [],
                totalMonto: 0,
                totalUnidades: 0,
                totalSkus: 0,
            })
        }

        const g = groups.get(prov)
        g.items.push({
            nombre: entry.nombre,
            proveedor: prov,
            qty,
            ultimo_costo: costoUnit,
            bulto_efectivo: Number(prod?.bulto_efectivo || 1),
            categoria: prod?.categoria || '',
            subcategoria: prod?.subcategoria || '',
            stock_estimado: prod?.stock_estimado ?? 0,
            estado_urgencia: prod?.estado_urgencia || 'OK',
            subtotal,
        })
        g.totalMonto += subtotal
        g.totalUnidades += qty
        g.totalSkus += 1
    }

    return Array.from(groups.values())
        .map((g) => ({
            ...g,
            items: g.items.sort((a, b) => a.nombre.localeCompare(b.nombre)),
        }))
        .sort((a, b) => {
            if (a.proveedor === 'SIN PROVEEDOR') return 1
            if (b.proveedor === 'SIN PROVEEDOR') return -1
            return a.proveedor.localeCompare(b.proveedor)
        })
}

export function filterPredictiveProducts(
    items = [],
    { search = '', urgencia = 'TODAS', proveedor = 'TODOS', categoria = 'TODAS' } = {}
) {
    const needle = String(search || '').trim().toLowerCase()
    const targetUrg = String(urgencia || 'TODAS').trim().toUpperCase()
    const targetProv = String(proveedor || 'TODOS').trim().toUpperCase()
    const targetCat = String(categoria || 'TODAS').trim().toUpperCase()

    return items.filter((item) => {
        if (targetUrg && targetUrg !== 'TODAS') {
            if (targetUrg === 'REQUIERE_ACCION') {
                if (!['CRITICO', 'REPONER_PRONTO', 'ACELERANDO', 'REVISAR_STOCK'].includes(item.estado_urgencia)) {
                    return false
                }
            } else if (item.estado_urgencia !== targetUrg) {
                return false
            }
        }

        if (targetProv && targetProv !== 'TODOS') {
            const prov = String(item.ultimo_proveedor || 'SIN PROVEEDOR').trim().toUpperCase()
            if (prov !== targetProv) return false
        }

        if (targetCat && targetCat !== 'TODAS') {
            const cat = String(item.categoria || 'SIN CATEGORIA').trim().toUpperCase()
            if (cat !== targetCat) return false
        }

        if (needle) {
            const nameMatch = String(item.nombre || '').toLowerCase().includes(needle)
            const provMatch = String(item.ultimo_proveedor || '').toLowerCase().includes(needle)
            const catMatch = String(item.categoria || '').toLowerCase().includes(needle)
            if (!nameMatch && !provMatch && !catMatch) return false
        }

        return true
    })
}

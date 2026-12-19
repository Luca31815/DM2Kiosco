import { revisarProductos } from './revisarProductos.mjs'
import { supabase } from '../lib/supabase'
import { CATEGORIAS_LIST, SUBCATEGORIAS_BY_CATEGORIA } from '../utils/familiasCatalog'

// Helper para detectar modo demo desde la cookie
export const isDemo = () => {
    if (typeof document === 'undefined') return false;
    const value = `; ${document.cookie}`;
    const parts = value.split(`; dashboard_mode=`);
    if (parts.length === 2) return parts.pop().split(';').shift() === 'demo';
    return false;
};

export const fetchTableData = async (tableName, options = {}) => {
    if (isDemo()) return { data: [], count: 0 }; // Failsafe

    const {
        sortColumn,
        sortOrder,
        filterColumn,
        filterValue,
        filterCategoria,
        filterSubcategoria,
        page,
        pageSize,
        withCount,
        dateRange,
        dateColumn,
        select = '*'
    } = options

    const needCount = withCount !== undefined ? withCount : (page !== undefined)
    let query = needCount
        ? supabase.from(tableName).select(select, { count: 'exact' })
        : supabase.from(tableName).select(select)

    if (filterCategoria) {
        if (filterCategoria === 'SIN_CATEGORIA') {
            query = query.or('categoria.is.null,categoria.eq.,categoria.eq.SIN_CATEGORIA')
        } else {
            query = query.eq('categoria', filterCategoria)
        }
    }

    if (filterSubcategoria) {
        query = query.eq('subcategoria', filterSubcategoria)
    }

    if (filterColumn && filterValue) {
        if (filterColumn === 'tipo_periodo') {
            query = query.eq(filterColumn, String(filterValue).trim().toUpperCase())
        } else if (filterColumn.endsWith('_id') || filterColumn === 'id') {
            // If searching a numeric column with ilike (like IDs), cast to text
            query = query.ilike(`${filterColumn}::text`, `%${filterValue}%`)
        } else {
            query = query.ilike(filterColumn, `%${filterValue}%`)
        }
    }

    if (dateRange && dateColumn && dateRange.start) {
        query = query.gte(dateColumn, dateRange.start)
    }

    if (dateRange && dateColumn && dateRange.end) {
        // Asegurar que incluimos todo el día hasta el final
        const endValue = dateRange.end.length === 10 ? `${dateRange.end} 23:59:59` : dateRange.end
        query = query.lte(dateColumn, endValue)
    }

    if ((tableName === 'productos' || tableName === 'productos_base') && (!sortColumn || sortColumn === 'categoria')) {
        const isAsc = sortOrder ? sortOrder === 'asc' : true
        query = query
            .order('categoria', { ascending: isAsc, nullsFirst: false })
            .order('subcategoria', { ascending: isAsc, nullsFirst: false })
            .order('nombre', { ascending: isAsc })
    } else if (sortColumn && sortOrder) {
        query = query.order(sortColumn, { ascending: sortOrder === 'asc' })
    }

    if (page !== undefined) {
        const size = pageSize ?? 20;
        const from = (page - 1) * size;
        query = query.range(from, from + size - 1);
    } else if (pageSize !== undefined) {
        query = query.range(0, pageSize - 1);
    }

    const { data, error, count } = await query

    if (error) {
        console.error(`Error fetching data from ${tableName}:`, error)
        throw error
    }

    return { data, count: needCount ? count : (data ? data.length : 0) }
}

const fetchDetails = async (tableName, shadowColumn, id) => {
    if (isDemo()) return []
    const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(shadowColumn, id)

    if (error) {
        console.error(`Error fetching details from ${tableName}:`, error)
        throw error
    }
    return data || []
}


export const rollbackLog = async (logId) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase.rpc('fn_rollback_log', { p_log_id: logId })
    if (error) {
        console.error('Error calling fn_rollback_log:', error)
        throw error
    }
    return data
}

export const getAISummaries = async ({ tipo = 'diario', pageSize = 12 } = {}) => {
    if (isDemo()) return { data: [] };

    const { data, error } = await supabase
        .from('resumenes_ia')
        .select('*')
        .eq('tipo', tipo)
        .order('fecha', { ascending: false })
        .limit(pageSize)

    if (error) throw error
    return { data }
}

export const getVentas = (options = {}) => {
    // Si no estamos filtrando por producto, usamos la vista LITE que es mucho más rápida
    const tableName = options.filterColumn === 'lista_productos' ? 'vista_ventas_search' : 'vista_ventas_lite'
    return fetchTableData(tableName, { sortColumn: 'fecha', sortOrder: 'desc', ...options })
}
export const getVentasDetalles = (id) => fetchDetails('ventas_detalles', 'venta_id', id)

export const getCompras = (options) => fetchTableData('vista_compras_search', options)
export const getComprasDetalles = (id) => fetchDetails('compras_detalles', 'compra_id', id)

export const getReservas = (options) => fetchTableData('vista_reservas_search', options)
export const getReservasAbiertas = (options) => fetchTableData('vista_reservas_abiertas', options)
export const getReservasDetalles = (id) => fetchDetails('reservas_detalles', 'reserva_id', id)

export const getProductos = async (options = {}) => {
    if (isDemo()) return { data: [], count: 0 }

    const { filterValue, page = 1, pageSize = 20 } = options
    const hasSearch = Boolean(filterValue && filterValue.trim().length > 0)
    const hasCategoryFilter = Boolean(options.filterCategoria || options.filterSubcategoria)

    if (hasSearch || hasCategoryFilter) {
        try {
            const { data, error } = await supabase.rpc('fn_buscar_productos_catalogo', {
                p_search: hasSearch ? filterValue.trim() : ''
            })

            if (!error && data) {
                let list = data || []
                if (options.filterCategoria) {
                    if (options.filterCategoria === 'SIN_CATEGORIA') {
                        list = list.filter(p => !p.categoria || p.categoria === 'SIN_CATEGORIA' || p.categoria.trim() === '')
                    } else {
                        const targetCat = options.filterCategoria.trim().toUpperCase()
                        list = list.filter(p => (p.categoria || '').trim().toUpperCase() === targetCat)
                    }
                }
                if (options.filterSubcategoria) {
                    const targetSub = options.filterSubcategoria.trim().toUpperCase()
                    list = list.filter(p => (p.subcategoria || '').trim().toUpperCase() === targetSub)
                }

                if (options.sortColumn && options.sortColumn !== 'similitud') {
                    const isAsc = options.sortOrder ? options.sortOrder === 'asc' : true
                    const col = options.sortColumn
                    list.sort((a, b) => {
                        let valA = a[col]
                        let valB = b[col]
                        if (valA === null || valA === undefined) valA = ''
                        if (valB === null || valB === undefined) valB = ''
                        if (typeof valA === 'string' && typeof valB === 'string') {
                            return isAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
                        }
                        valA = Number(valA) || 0
                        valB = Number(valB) || 0
                        return isAsc ? valA - valB : valB - valA
                    })
                }

                const total = list.length
                const from = (page - 1) * pageSize
                const paginatedData = list.slice(from, from + pageSize)

                return { data: paginatedData, count: total }
            } else if (error) {
                console.error('Error calling fn_buscar_productos_catalogo:', error)
            }
        } catch (rpcErr) {
            console.error('Exception in fn_buscar_productos_catalogo:', rpcErr)
        }
    }

    return fetchTableData('productos', options)
}

/** Fetch only the specific products by their IDs — used by duplicate detection to avoid full catalog download */
export const getProductosPorIds = async (ids) => {
    if (!ids || ids.length === 0) return []
    if (isDemo()) return []

    const CHUNK_SIZE = 150
    const uniqueIds = [...new Set(ids)]
    const chunks = []
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        chunks.push(uniqueIds.slice(i, i + CHUNK_SIZE))
    }

    const results = await Promise.all(
        chunks.map(async (chunk) => {
            const { data, error } = await supabase
                .from('productos')
                .select('producto_id, nombre, categoria, subcategoria, stock_actual, ultimo_precio_venta, ultimo_costo_compra')
                .in('producto_id', chunk)
            if (error) {
                console.error('Error fetching productos por IDs:', error)
                return []
            }
            return data || []
        })
    )

    return results.flat()
}

export const getProductosCategoriasPorNombres = async (nombres = []) => {
    if (isDemo() || !Array.isArray(nombres) || nombres.length === 0) return []

    const uniqueNames = []
    const seen = new Set()
    for (const raw of nombres) {
        const name = typeof raw === 'string' ? raw.trim() : ''
        if (name && !seen.has(name)) {
            seen.add(name)
            uniqueNames.push(name)
        }
    }
    if (uniqueNames.length === 0) return []

    const CHUNK_SIZE = 120
    const chunks = []
    for (let i = 0; i < uniqueNames.length; i += CHUNK_SIZE) {
        chunks.push(uniqueNames.slice(i, i + CHUNK_SIZE))
    }

    const results = await Promise.all(
        chunks.map(async (chunk) => {
            const { data, error } = await supabase
                .from('productos_base')
                .select('nombre, categoria, subcategoria')
                .in('nombre', chunk)
            if (error) {
                console.error('Error fetching productos categorias por nombres:', error)
                return []
            }
            return data || []
        })
    )

    return results.flat()
}

export const getRetiros = (options) => fetchTableData('retiros', { sortColumn: 'fecha', sortOrder: 'desc', ...options })

export const getClientes = (options) => fetchTableData('vista_clientes_unicos', options)

export const getReporteDiario = (options) => fetchTableData('vista_reporte_diario', options)
export const getReporteSemanal = (options) => fetchTableData('vista_reporte_semanal', options)
export const getReporteMensual = (options) => fetchTableData('vista_reporte_mensual', options)

export const getHistorialBot = (options) => fetchTableData('historial_bot', { ...options, sortColumn: 'fecha', sortOrder: 'desc' })

export const getRentabilidadProductos = (options) => fetchTableData('vista_rentabilidad_productos', options)

export const getAnalisisHorarioDiario = (options) => fetchTableData('vista_analisis_horario_diario', options)
export const getAnalisisHorarioSemanal = (options) => fetchTableData('vista_analisis_horario_semanal', options)
export const getAnalisisHorarioMensual = (options) => fetchTableData('vista_analisis_horario_mensual', options)

export const getHitosVentas = (options) => fetchTableData('vista_hitos_ventas', { sortColumn: 'dia', sortOrder: 'desc', ...options })

export const getReporteVentasPeriodico = (options = {}) => {
    if (options.tipo_periodo && !options.filterColumn) {
        const { tipo_periodo, ...rest } = options
        return fetchTableData('vista_reporte_ventas_periodico', {
            ...rest,
            filterColumn: 'tipo_periodo',
            filterValue: String(tipo_periodo).trim().toUpperCase()
        })
    }
    return fetchTableData('vista_reporte_ventas_periodico', options)
}

export const getProveedores = (options) => fetchTableData('vista_proveedores_consolidada', options)
export const getResumenProductosProveedor = (options) => fetchTableData('vista_resumen_productos_proveedor', options)
export const getHistorialCompras = (options) => fetchTableData('vista_historial_compras_detallado', options)

export const getMovimientosDinero = (id) => fetchDetails('movimientos_dinero', 'referencia_id', id)
export const getMovimientosStock = (id) => fetchDetails('stock_movimientos', 'referencia_id', id)

// --- MONITOREO Y SISTEMA ---
export const getAuditLogs = (options) => fetchTableData('vista_auditoria_reciente', { sortColumn: 'fecha', sortOrder: 'desc', ...options })

export const corregirOperacion = async (data) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    data = await revisarProductos(data, async nombre => {
        const pattern = nombre.replace(/[\\%_]/g, c => '\\' + c).replace(/\s+/g, '%')
        const [similar, exact] = await Promise.all([
            buscarProductosSimilares(nombre, true),
            supabase.from('productos_base').select('producto_id,nombre').ilike('nombre', pattern)
        ])
        if (exact.error || !Array.isArray(exact.data)) throw new Error('No se pudo verificar el nombre en el catálogo.')
        const normalize = s => s.trim().replace(/\s+/g, ' ').toUpperCase()
        const direct = exact.data.filter(r => normalize(r.nombre) === normalize(nombre))
        return [...direct, ...similar.filter(r => normalize(r.nombre) !== normalize(nombre))]
    })
    const { data: result, error } = await supabase.rpc('corregir_operacion_v20', { p_input: { ...data, solo_operacion: true } })
    if (error) {
        console.error('Error calling corregir_operacion_v20:', error)
        throw error
    }
    return result
}

export const buscarProductosSimilares = async (query, strict = false) => {
    if (isDemo()) return []
    const { data, error } = await supabase.rpc('fn_buscar_productos_similares', { p_search: query })
    if (error) {
        if (strict) throw new Error('No se pudo verificar el catálogo. Volvé a intentar.')
        console.error('Error calling fn_buscar_productos_similares:', error)
        return []
    }
    return data || []
}

// --- INTELIGENCIA Y APRENDIZAJE ---

export const registrarSinonimo = async (variante, canonical) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase.rpc('fn_insertar_sinonimo_transitivo', { 
        p_alias: variante, 
        p_nombre_oficial: canonical 
    })
    if (error) {
        console.error('Error calling fn_insertar_sinonimo_transitivo:', error)
        throw error
    }
    return data
}

export const borrarSinonimo = async (alias) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { error } = await supabase
        .from('productos_sinonimos')
        .delete()
        .eq('alias', alias)
    
    if (error) {
        console.error('Error deleting synonym:', error)
        throw error
    }
    return true
}

export const getProductIntelligence = async (nombre) => {
    if (isDemo()) return null
    const { data, error } = await supabase.rpc('fn_get_product_details', { 
        p_nombre: nombre 
    })
    if (error) {
        console.error('Error calling fn_get_product_details:', error)
        throw error
    }
    return data
}

export const getProductosSinonimos = async () => {
    if (isDemo()) return []
    const { data, error } = await supabase
        .from('productos_sinonimos')
        .select('*')
    
    if (error) {
        console.error('Error fetching productos_sinonimos:', error)
        return []
    }
    return data || []
}

export const getConflictosSinonimos = async () => {
    if (isDemo()) return []
    const { data, error } = await supabase
        .from('v_conflictos_sinonimos')
        .select('*')
    
    if (error) {
        console.error('Error fetching v_conflictos_sinonimos:', error)
        return []
    }
    return data || []
}

export const getDuplicadosTrigram = async () => {
    if (isDemo()) return []
    const { data, error } = await supabase.rpc('fn_buscar_duplicados_trigram')
    if (error) {
        console.error('Error calling fn_buscar_duplicados_trigram:', error)
        return []
    }
    return data || []
}

// actualizarProducto y getCategoriasDisponibles definidos abajo en la sección de productos

export const entregarReserva = async (reservaId) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data: result, error } = await supabase
        .from('reservas')
        .update({ estado_entrega: 'ENTREGADO' })
        .eq('reserva_id', reservaId)
        .select()
    if (error) {
        console.error('Error updating estado_entrega:', error)
        throw error
    }
    
    // Recalcular la reserva para asegurar sincronización de estados y saldos
    const { error: recalError } = await supabase.rpc('recalcular_reserva', { p_reserva_id: reservaId })
    if (recalError) {
        console.error('Error calling recalcular_reserva:', recalError)
        throw recalError
    }
    
    return result
}

export const crearRetiro = async (retiro) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase
        .from('retiros')
        .insert([{
            retiro_id: `RET_${Date.now()}`,
            fecha: new Date().toISOString(),
            ...retiro
        }])
        .select()

    if (error) {
        console.error('Error creating retiro:', error)
        throw error
    }
    return data[0]
}

export const getN8nErrors = (options) => fetchTableData('logs_errores_n8n', { sortColumn: 'fecha', sortOrder: 'desc', ...options })

export const getPredictiveStock = async (options = {}) => {
    if (isDemo()) return { data: [], count: 0 }
    const { data, error } = await supabase.rpc('fn_prediccion_reposicion_v2', {
        p_modo: options.modo || 'auto',
        p_dias_cobertura_default: options.diasCobertura || 7
    })
    if (error) {
        console.error('Error calling fn_prediccion_reposicion:', error)
        throw error
    }
    const rows = data || []
    return { data: rows, count: rows.length }
}

export const getProveedoresConfig = async () => {
    if (isDemo()) return []
    const { data, error } = await supabase
        .from('proveedores_config')
        .select('*')
        .order('proveedor', { ascending: true })
    if (error) {
        console.error('Error fetching proveedores_config:', error)
        throw error
    }
    return data || []
}

export const guardarProveedorConfig = async (config) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_guardar_proveedor_config', { p_config: config })
    if (error) {
        console.error('Error calling fn_guardar_proveedor_config:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'Error guardando configuración')
    return data
}

export const registrarAjusteAlmacen = async ({ producto_id, tipo, cantidad, motivo }) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_registrar_ajuste_almacen', {
        p_producto_id: producto_id,
        p_tipo: tipo,
        p_cantidad: Number(cantidad),
        p_motivo: motivo || null
    })
    if (error) {
        console.error('Error calling fn_registrar_ajuste_almacen:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'Error registrando ajuste de stock')
    return data
}

export const toggleOcultarProductoReposicion = async (producto_id, ocultar) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_toggle_ocultar_reposicion', {
        p_producto_id: producto_id,
        p_ocultar: Boolean(ocultar)
    })
    if (error) {
        console.error('Error calling fn_toggle_ocultar_reposicion:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'No se pudo ocultar/mostrar el producto')
    return data
}

export const asignarProveedorProducto = async (producto_id, proveedor) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_asignar_proveedor_producto', {
        p_producto_id: producto_id,
        p_proveedor: proveedor || null
    })
    if (error) {
        console.error('Error calling fn_asignar_proveedor_producto:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'No se pudo asignar el proveedor')
    return data
}

export const actualizarPrioridadesProveedores = async (ordenes) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_actualizar_prioridades_proveedores', { p_ordenes: ordenes })
    if (error) {
        console.error('Error calling fn_actualizar_prioridades_proveedores:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'No se pudo guardar la prioridad')
    return data
}

export const actualizarMultiploProducto = async (producto_id, multiplo) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo')
    const { data, error } = await supabase.rpc('fn_actualizar_multiplo_producto', {
        p_producto_id: producto_id,
        p_multiplo: multiplo ? Number(multiplo) : null
    })
    if (error) {
        console.error('Error calling fn_actualizar_multiplo_producto:', error)
        throw error
    }
    if (data && data.success === false) throw new Error(data.error || 'Error actualizando bulto de compra')
    return data
}

export const getDescalcesPagos = (options) => fetchTableData('v_descalces_pagos', options)

export const auditarDescalcesPagos = async () => {
    if (isDemo()) return { success: false, error: 'Acción no permitida en modo Demo' };
    try {
        const { data, error } = await supabase.rpc('fn_auditar_descalces_pagos');
        if (error) throw error;
        return data;
    } catch (error) {
        console.error('Error al ejecutar auditoría de descalces:', error);
        throw error;
    }
}

export const actualizarMovimientoDinero = async (movimientoId, updates) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase
        .from('movimientos_dinero')
        .update(updates)
        .eq('movimiento_id', movimientoId)
        .select()
    if (error) {
        console.error('Error al actualizar movimiento_dinero:', error)
        throw error
    }
    return data
}

export const eliminarMovimientoDinero = async (movimientoId) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase
        .from('movimientos_dinero')
        .delete()
        .eq('movimiento_id', movimientoId)
        .select()
    if (error) {
        console.error('Error al eliminar movimiento_dinero:', error)
        throw error
    }
    return data
}

export const crearMovimientoDinero = async (movimiento) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase
        .from('movimientos_dinero')
        .insert([{
            movimiento_id: `MD_${Date.now()}`,
            fecha: new Date().toISOString(),
            ...movimiento
        }])
        .select()

    if (error) {
        console.error('Error al crear movimiento_dinero:', error)
        throw error
    }
    return data[0]
}


export const actualizarCabeceraOperacion = async (tipo, id, total) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const table = tipo === 'VENTA' ? 'ventas' : 'compras';
    const idCol = tipo === 'VENTA' ? 'venta_id' : 'compra_id';
    const totalCol = tipo === 'VENTA' ? 'total_venta' : 'total_compra';
    
    const { data, error } = await supabase
        .from(table)
        .update({ [totalCol]: total })
        .eq(idCol, id)
        .select()
        
    if (error) {
        console.error(`Error al actualizar cabecera ${table}:`, error)
        throw error
    }
    return data
}

export const cleanupOrphanedProducts = async () => {
    if (isDemo()) return { success: false, error: 'Acción no permitida en modo Demo' };
    try {
        const { data, error } = await supabase.rpc('fn_cleanup_orphaned_products');
        if (error) throw error;
        return { success: true, count: data };
    } catch (error) {
        console.error('Error al limpiar productos:', error);
        return { success: false, error: error.message };
    }
}

export const sincronizarProductosFaltantes = async () => {
    if (isDemo()) return { success: false, error: 'Acción no permitida en modo Demo' };
    try {
        const { data, error } = await supabase.rpc('auditar_productos_faltantes');
        if (error) throw error;
        const faltantes = data?.faltantes || [];
        const total = data?.total_faltantes || 0;
        if (total === 0) return { success: true, count: 0 };
        // Deduplicar por nombre_norm
        const seen = new Set();
        const nowIso = new Date().toISOString();
        const uniqueRows = faltantes.reduce((acc, f) => {
            if (!seen.has(f.nombre_norm)) {
                seen.add(f.nombre_norm);
                acc.push({ nombre: f.nombre_norm, ultimo_precio_venta: 0, fecha_actualizacion: nowIso });
            }
            return acc;
        }, []);
        const { error: insertError } = await supabase
            .from('productos_base')
            .upsert(uniqueRows, { onConflict: 'nombre', ignoreDuplicates: true });
        if (insertError) throw insertError;
        return { success: true, count: uniqueRows.length };
    } catch (error) {
        console.error('Error al sincronizar productos faltantes:', error);
        return { success: false, error: error.message };
    }
}

export const sincronizarPrecios = async () => {
    if (isDemo()) return { success: false, error: 'Acción no permitida en modo Demo' };
    try {
        const { error } = await supabase.rpc('sincronizar_precios_productos');
        if (error) throw error;
        return { success: true };
    } catch (error) {
        console.error('Error al sincronizar precios:', error);
        return { success: false, error: error.message };
    }
}

export const fusionarProveedores = async (origen, destino) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    const { data, error } = await supabase.rpc('fn_fusionar_proveedores', { 
        p_nombre_origen: origen, 
        p_nombre_destino: destino 
    })
    if (error) {
        console.error('Error calling fn_fusionar_proveedores:', error)
        throw error
    }
    return data;
}

export const getCarteraActual = async () => {
    if (isDemo()) {
        return [
            { metodo: 'Efectivo', entradas: 100000, salidas: 20000, balance_neto: 80000, cantidad_movimientos: 150 },
            { metodo: 'Mercado Pago', entradas: 50000, salidas: 5000, balance_neto: 45000, cantidad_movimientos: 80 },
            { metodo: 'Transferencia', entradas: 30000, salidas: 0, balance_neto: 30000, cantidad_movimientos: 10 }
        ];
    }
    const { data, error } = await supabase
        .from('v_cartera_actual')
        .select('*')
        .order('balance_neto', { ascending: false });
    if (error) {
        console.error('Error al obtener cartera actual:', error);
        throw error;
    }
    return data;
};

export const getReemplazosMetodosPago = async () => {
    if (isDemo()) {
        return [
            { metodo_origen: 'mp', metodo_destino: 'Mercado Pago', fecha_creacion: new Date().toISOString() },
            { metodo_origen: 'efectivo', metodo_destino: 'Efectivo', fecha_creacion: new Date().toISOString() }
        ];
    }
    const { data, error } = await supabase
        .from('reemplazos_metodos_pago')
        .select('*')
        .order('fecha_creacion', { ascending: false });
    if (error) {
        console.error('Error al obtener reemplazos de métodos de pago:', error);
        throw error;
    }
    return data;
};

export const crearReemplazoMetodoPago = async (origen, destino) => {
    if (isDemo()) return { success: true };
    const { data, error } = await supabase.rpc('fn_crear_reemplazo_y_actualizar_movimientos', {
        p_origen: origen,
        p_destino: destino
    });
    if (error) {
        console.error('Error al crear reemplazo de método de pago:', error);
        throw error;
    }
    return data;
};

export const eliminarReemplazoMetodoPago = async (origen) => {
    if (isDemo()) return { success: true };
    const { data, error } = await supabase
        .from('reemplazos_metodos_pago')
        .delete()
        .eq('metodo_origen', origen)
        .select();
    if (error) {
        console.error('Error al eliminar reemplazo de método de pago:', error);
        throw error;
    }
    return data;
};

export const ejecutarCronReemplazosManual = async () => {
    if (isDemo()) {
        return { ejecutado_en: new Date().toISOString(), movimientos_actualizados: 0, detalles: [] };
    }
    const { data, error } = await supabase.rpc('fn_cron_revisar_reemplazos_metodo_pago');
    if (error) {
        console.error('Error al ejecutar cron de reemplazos:', error);
        throw error;
    }
    return data;
};

// Supabase/PostgREST devuelve como máximo 1000 filas por consulta: se pagina hasta agotar resultados
const fetchAllRows = async (buildQuery, pageSize = 1000) => {
    const all = [];
    let from = 0;
    for (;;) {
        const { data, error } = await buildQuery().range(from, from + pageSize - 1);
        if (error) throw error;
        const rows = data || [];
        all.push(...rows);
        if (rows.length < pageSize) break;
        from += pageSize;
    }
    return all;
};

// Un .in() con cientos de IDs excede el largo de URL permitido: se consulta en tandas con concurrencia acotada
const fetchInBatches = async (table, select, column, ids, batchSize = 150) => {
    const CONCURRENCY = 4;
    const chunks = [];
    for (let i = 0; i < ids.length; i += batchSize) {
        chunks.push(ids.slice(i, i + batchSize));
    }

    const all = [];
    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
        const batch = chunks.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
            batch.map(chunk =>
                fetchAllRows(() => supabase.from(table).select(select).in(column, chunk))
            )
        );
        for (const rows of results) {
            all.push(...rows);
        }
    }
    return all;
};

export const getConteoComprasProductos = async (days = 30) => {
    if (isDemo()) return {};
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    try {
        const comprasData = await fetchAllRows(() => supabase
            .from('compras')
            .select('compra_id')
            .gte('Fecha', startDate.toISOString())
            .order('compra_id', { ascending: true }));

        const compraIds = [];
        for (const c of comprasData) {
            if (c.compra_id) compraIds.push(c.compra_id);
        }
        if (compraIds.length === 0) return {};

        const detallesData = await fetchInBatches('compras_detalles', 'producto, compra_id', 'compra_id', compraIds);

        const counts = {};
        detallesData.forEach(row => {
            const normName = (row.producto || '').toLowerCase().trim();
            if (!counts[normName]) counts[normName] = new Set();
            counts[normName].add(row.compra_id);
        });

        const result = {};
        Object.keys(counts).forEach(normName => {
            result[normName] = counts[normName].size;
        });

        return result;
    } catch (err) {
        console.error('Error en getConteoComprasProductos:', err);
        return {};
    }
};


export const getVentasProductosPeriodo = async (days = 30) => {
    if (isDemo()) return {};
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    try {
        const ventasData = await fetchAllRows(() => supabase
            .from('ventas')
            .select('venta_id')
            .gte('fecha', startDate.toISOString())
            .order('venta_id', { ascending: true }));

        const ventaIds = [];
        for (const v of ventasData) {
            if (v.venta_id) ventaIds.push(v.venta_id);
        }
        if (ventaIds.length === 0) return {};

        const detallesData = await fetchInBatches('ventas_detalles', 'venta_id, producto, cantidad, subtotal', 'venta_id', ventaIds);

        const result = {};
        const countsSet = {};
        detallesData.forEach(row => {
            const normName = (row.producto || '').toLowerCase().trim();
            if (!result[normName]) {
                result[normName] = { unidades: 0, ingresos: 0, ventasCount: 0 };
                countsSet[normName] = new Set();
            }
            result[normName].unidades += Number(row.cantidad || 0);
            result[normName].ingresos += Number(row.subtotal || 0);
            if (row.venta_id) {
                countsSet[normName].add(row.venta_id);
            }
        });

        Object.keys(result).forEach(normName => {
            result[normName].ventasCount = countsSet[normName] ? countsSet[normName].size : 0;
        });

        return result;
    } catch (err) {
        console.error('Error en getVentasProductosPeriodo:', err);
        return {};
    }
};


export const getLotesComprasProductos = async () => {
    if (isDemo()) return {};

    let data;
    try {
        data = await fetchAllRows(() => supabase
            .from('compras_detalles')
            .select('producto, cantidad')
            .order('compra_id', { ascending: true })
            .order('producto', { ascending: true }));
    } catch (error) {
        console.error('Error en getLotesComprasProductos:', error);
        return {};
    }

    const countsMap = {};
    data.forEach(row => {
        const normName = (row.producto || '').toLowerCase().trim();
        const cant = Math.round(Number(row.cantidad || 0));
        if (cant > 0) {
            if (!countsMap[normName]) countsMap[normName] = [];
            countsMap[normName].push(cant);
        }
    });

    const result = {};
    Object.keys(countsMap).forEach(normName => {
        const arr = countsMap[normName];
        const freq = {};
        let maxFreq = 0;
        let modeVal = arr[0];
        arr.forEach(val => {
            freq[val] = (freq[val] || 0) + 1;
            if (freq[val] > maxFreq) {
                maxFreq = freq[val];
                modeVal = val;
            }
        });
        result[normName] = modeVal || 1;
    });

    return result;
};

const isMissingRpcError = (error) => Boolean(
    error && (
        error.code === '42883' ||
        error.code === 'PGRST202' ||
        String(error.message || '').includes('Could not find the function')
    )
);

const normalizeVentasMap = (raw) => {
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    if (Array.isArray(raw)) {
        for (const item of raw) {
            const normName = (item?.producto || item?.nombre || '').toLowerCase().trim();
            if (!normName) continue;
            out[normName] = {
                unidades: Number(item.unidades || 0),
                ingresos: Number(item.ingresos || 0),
                ventasCount: Number(item.ventasCount ?? item.ventas_count ?? 0)
            };
        }
        return out;
    }
    for (const [k, v] of Object.entries(raw)) {
        const normName = k.toLowerCase().trim();
        out[normName] = {
            unidades: Number(v?.unidades || 0),
            ingresos: Number(v?.ingresos || 0),
            ventasCount: Number(v?.ventasCount ?? v?.ventas_count ?? 0)
        };
    }
    return out;
};

const normalizeScalarMap = (raw, fallback = 0) => {
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    if (Array.isArray(raw)) {
        for (const item of raw) {
            const normName = (item?.producto || item?.nombre || '').toLowerCase().trim();
            if (!normName) continue;
            out[normName] = Number(item.count ?? item.lote ?? item.valor ?? fallback);
        }
        return out;
    }
    for (const [k, v] of Object.entries(raw)) {
        out[k.toLowerCase().trim()] = Number(v ?? fallback);
    }
    return out;
};

export const getReporteSeccionesDatos = async (days = 30) => {
    if (isDemo()) {
        return {
            ventasPeriodo: {},
            ventas7d: {},
            ventas30d: {},
            conteoCompras: {},
            lotesCompras: {}
        };
    }

    const { data, error } = await supabase.rpc('fn_reporte_secciones_datos', { p_days: days });
    if (!error && data && typeof data === 'object' && !Array.isArray(data)) {
        return {
            ventasPeriodo: normalizeVentasMap(data.ventas_periodo ?? data.ventasPeriodo),
            ventas7d: normalizeVentasMap(data.ventas_7d ?? data.ventas7d),
            ventas30d: normalizeVentasMap(data.ventas_30d ?? data.ventas30d),
            conteoCompras: normalizeScalarMap(data.conteo_compras ?? data.conteoCompras, 0),
            lotesCompras: normalizeScalarMap(data.lotes_compras ?? data.lotesCompras, 1)
        };
    }

    if (error && !isMissingRpcError(error)) {
        console.error('Error en fn_reporte_secciones_datos:', error);
        throw error;
    }

    // Fallback si la RPC aún no existe en Supabase
    const ventasPeriodoPromise = getVentasProductosPeriodo(days);
    const ventas7dPromise = days === 7 ? ventasPeriodoPromise : getVentasProductosPeriodo(7);
    const ventas30dPromise = days === 30 ? ventasPeriodoPromise : getVentasProductosPeriodo(30);

    const [ventasPeriodo, ventas7d, ventas30d, conteoCompras, lotesCompras] = await Promise.all([
        ventasPeriodoPromise,
        ventas7dPromise,
        ventas30dPromise,
        getConteoComprasProductos(days),
        getLotesComprasProductos()
    ]);

    return {
        ventasPeriodo,
        ventas7d,
        ventas30d,
        conteoCompras,
        lotesCompras
    };
};

// --- BANDEJA DE ENTRADA Y TRIAGE DE PRODUCTOS ---

export const getTriageProducts = async (tab = 'criticos') => {
    if (isDemo()) return { data: [], count: 0 };

    let query = supabase
        .from('productos_base')
        .select('producto_id, nombre, categoria, subcategoria, ultimo_precio_venta, ultimo_costo_compra, fecha_actualizacion');

    if (tab === 'criticos') {
        query = query.or('categoria.is.null,categoria.eq.,categoria.eq.SIN_CATEGORIA')
            .order('fecha_actualizacion', { ascending: false, nullsFirst: false });
    } else if (tab === 'recientes') {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        query = query.gte('fecha_actualizacion', sevenDaysAgo)
            .order('fecha_actualizacion', { ascending: false });
    } else {
        query = query.order('nombre', { ascending: true });
    }

    const { data, error, count } = await query;
    if (error) {
        console.error('Error fetching triage products:', error);
        throw error;
    }
    return { data: data || [], count: count || (data ? data.length : 0) };
};

export const getTriagePendingCount = async () => {
    if (isDemo()) return 0;
    const { count, error } = await supabase
        .from('productos_base')
        .select('*', { count: 'exact', head: true })
        .or('categoria.is.null,categoria.eq.,categoria.eq.SIN_CATEGORIA');

    if (error) {
        console.error('Error fetching triage pending count:', error);
        return 0;
    }
    return count || 0;
};

export const buscarProductosCatalogo = async (query = '', options = {}) => {
    if (isDemo()) return [];

    const {
        limit = 15,
        excludeProductId = null,
        excludeProductName = ''
    } = options;

    const { data, error } = await supabase.rpc('fn_buscar_productos_catalogo', {
        p_search: (query || '').trim()
    });

    if (error) {
        console.error('Error calling fn_buscar_productos_catalogo:', error);
        return [];
    }

    const excludedNameNorm = excludeProductName ? excludeProductName.trim().toUpperCase() : '';
    const hasExcludedId = excludeProductId !== null && excludeProductId !== undefined;

    const filtered = (data || []).filter((item) => {
        if (!item) return false;
        if (hasExcludedId && String(item.producto_id) === String(excludeProductId)) return false;
        if (excludedNameNorm && (item.nombre || '').trim().toUpperCase() === excludedNameNorm) return false;
        return true;
    });

    const hasCategory = (item) => Boolean(item.categoria && item.categoria !== 'SIN_CATEGORIA' && item.categoria.trim() !== '');

    filtered.sort((a, b) => {
        const simDiff = (Number(b.similitud) || 0) - (Number(a.similitud) || 0);
        if (Math.abs(simDiff) > 0.0001) return simDiff;
        const catA = hasCategory(a) ? 1 : 0;
        const catB = hasCategory(b) ? 1 : 0;
        if (catA !== catB) return catB - catA;
        return (a.nombre || '').localeCompare(b.nombre || '');
    });

    return filtered.slice(0, limit).map((item) => ({
        producto_id: item.producto_id,
        nombre: item.nombre,
        categoria: item.categoria || null,
        subcategoria: item.subcategoria || null,
        ultimo_precio_venta: item.ultimo_precio_venta,
        ultimo_costo_compra: item.ultimo_costo_compra,
        stock_actual: item.stock_actual,
        similitud: item.similitud
    }));
};

export const clasificarProducto = async ({ producto_id, categoria, subcategoria, nombre }) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    
    const updatePayload = {
        categoria: categoria || null,
        subcategoria: subcategoria || null,
        fecha_actualizacion: new Date().toISOString()
    };
    if (nombre) {
        updatePayload.nombre = nombre;
    }

    const { data, error } = await supabase
        .from('productos_base')
        .update(updatePayload)
        .eq('producto_id', producto_id)
        .select();

    if (error) {
        console.error('Error al clasificar producto:', error);
        throw error;
    }
    return { success: true, data: data?.[0] };
};

export const actualizarProducto = async (data) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    
    const params = {
        p_id: data.producto_id,
        p_nuevo_nombre: data.nombre,
        p_nuevo_precio_venta: data.ultimo_precio_venta,
        p_nuevo_costo_compra: data.ultimo_costo_compra,
        p_nuevo_stock: data.stock_actual,
        p_guardar_alias: data.p_guardar_alias ?? true
    };

    if (data.categoria !== undefined) {
        params.p_nueva_categoria = data.categoria;
    }
    if (data.subcategoria !== undefined) {
        params.p_nueva_subcategoria = data.subcategoria;
    }

    const { data: result, error } = await supabase.rpc('actualizar_producto_global_v2', params);
    if (error) {
        console.error('Error calling actualizar_producto_global_v2:', error);
        throw error;
    }
    return result;
}

export const actualizarCategoriaLote = async (productoIds, categoria, subcategoria) => {
    if (!productoIds || productoIds.length === 0) {
        return { success: false, error: 'No se indicaron productos' };
    }
    if (isDemo()) {
        return { success: true, count: productoIds.length };
    }
    try {
        const { data, error } = await supabase.rpc('actualizar_categoria_productos_lote', {
            p_producto_ids: productoIds,
            p_nueva_categoria: categoria || null,
            p_nueva_subcategoria: subcategoria || null
        });
        if (error) {
            console.error('Error en actualizar_categoria_productos_lote:', error);
            return { success: false, error: error.message };
        }
        return data || { success: true, count: productoIds.length };
    } catch (err) {
        console.error('Excepción en actualizarCategoriaLote:', err);
        return { success: false, error: err.message };
    }
};

const buildCategoriasResult = (rows = []) => {
    const catsSet = new Set(CATEGORIAS_LIST);
    const subsSetsByCat = {};
    Object.keys(SUBCATEGORIAS_BY_CATEGORIA).forEach(k => {
        subsSetsByCat[k] = new Set(SUBCATEGORIAS_BY_CATEGORIA[k]);
    });

    for (const item of rows) {
        const cat = typeof item?.categoria === 'string' ? item.categoria.trim() : '';
        if (!cat) continue;
        catsSet.add(cat);
        if (!subsSetsByCat[cat]) {
            subsSetsByCat[cat] = new Set();
        }
        if (Array.isArray(item.subcategorias)) {
            for (const rawSub of item.subcategorias) {
                const sub = typeof rawSub === 'string' ? rawSub.trim() : '';
                if (sub) subsSetsByCat[cat].add(sub);
            }
        } else {
            const sub = typeof item?.subcategoria === 'string' ? item.subcategoria.trim() : '';
            if (sub) subsSetsByCat[cat].add(sub);
        }
    }

    const categorias = Array.from(catsSet).sort((a, b) => a.localeCompare(b));
    const subcategoriasPorCategoria = {};
    for (const cat of Object.keys(subsSetsByCat)) {
        subcategoriasPorCategoria[cat] = Array.from(subsSetsByCat[cat]).sort((a, b) => a.localeCompare(b));
    }

    return {
        categorias,
        subcategoriasPorCategoria
    };
};

export const getCategoriasDisponibles = async () => {
    if (isDemo()) {
        return {
            categorias: CATEGORIAS_LIST,
            subcategoriasPorCategoria: SUBCATEGORIAS_BY_CATEGORIA
        };
    }
    try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('fn_get_categorias_disponibles');
        if (!rpcError && Array.isArray(rpcData)) {
            return buildCategoriasResult(rpcData);
        }

        const { data, error } = await supabase
            .from('productos_base')
            .select('categoria, subcategoria')
            .not('categoria', 'is', null);

        if (error) {
            console.error('Error fetching categorias de productos_base:', error);
            return {
                categorias: CATEGORIAS_LIST,
                subcategoriasPorCategoria: SUBCATEGORIAS_BY_CATEGORIA
            };
        }

        return buildCategoriasResult(data || []);
    } catch (err) {
        console.error('Error in getCategoriasDisponibles:', err);
        return {
            categorias: CATEGORIAS_LIST,
            subcategoriasPorCategoria: SUBCATEGORIAS_BY_CATEGORIA
        };
    }
}

export const clasificarProductosBatch = async (items = []) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    if (!items.length) return { success: true, count: 0 };

    const rpcItems = items.map(i => ({
        producto_id: i.producto_id,
        categoria: i.categoria || null,
        subcategoria: i.subcategoria || null
    }));

    const { data: rpcData, error: rpcError } = await supabase.rpc('fn_clasificar_productos_lote', {
        p_items: rpcItems
    });

    if (!rpcError) {
        return rpcData || { success: true, count: items.length };
    }

    if (!isMissingRpcError(rpcError)) {
        console.error('Error en fn_clasificar_productos_lote:', rpcError);
        throw rpcError;
    }

    // Fallback en tandas acotadas si la RPC aún no existe en Supabase
    const BATCH_SIZE = 15;
    const nowIso = new Date().toISOString();
    let totalErrors = 0;

    for (let i = 0; i < items.length; i += BATCH_SIZE) {
        const chunk = items.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
            chunk.map(item =>
                supabase
                    .from('productos_base')
                    .update({
                        categoria: item.categoria || null,
                        subcategoria: item.subcategoria || null,
                        fecha_actualizacion: nowIso
                    })
                    .eq('producto_id', item.producto_id)
            )
        );
        const chunkErrors = results.filter(r => r.error);
        if (chunkErrors.length > 0) {
            console.error('Errores en clasificación por lote:', chunkErrors);
            totalErrors += chunkErrors.length;
        }
    }

    if (totalErrors > 0) {
        throw new Error(`Error en ${totalErrors} productos durante la clasificación por lote`);
    }

    return { success: true, count: items.length };
};

export const getProductBotHistory = async (productName) => {
    if (isDemo()) return [];
    if (!productName || !productName.trim()) return [];

    const cleanName = productName.trim();
    // Remover prefijos comunes si los tiene para mejorar la búsqueda en mensajes
    const termWithoutPrefix = cleanName
        .replace(/^(ALMACEN|BEBIDA GASEOSA|BEBIDA JUGO|BEBIDA AGUA|BEBIDA ALCOHOL|BEBIDA ENERGIZANTE|BEBIDAS|GOLOSINAS ALFAJOR|GOLOSINAS CHOCOLATE|GOLOSINAS|CIGARRILLOS|GALLETITAS|SNACKS|FARMACIA|LIMPIEZA|HELADOS|VARIOS)\s+/i, '')
        .trim();

    const searchTerm = termWithoutPrefix.length >= 3 ? termWithoutPrefix : cleanName;

    const { data, error } = await supabase
        .from('historial_bot')
        .select('log_id, fecha, mensaje_inicial, mensaje_enviado, chat_id, author_id')
        .or(`mensaje_inicial.ilike.%${searchTerm}%,mensaje_enviado.ilike.%${searchTerm}%`)
        .order('fecha', { ascending: false })
        .limit(25);

    if (error) {
        console.error('Error fetching getProductBotHistory:', error);
        return [];
    }
    return data || [];
};

/** Cancela un mensaje u operación del historial del bot de forma segura */
export const cancelarMensajeHistorial = async ({ log_id, operacion_id }) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');

    // Si tiene una operación asociada (VENTA, COMPRA, RESERVA, RETIRO), usamos la RPC para revertir stock y dinero
    if (operacion_id && operacion_id.trim() !== '') {
        const { data, error } = await supabase.rpc('cancelar_operacion_v2', { p_id: operacion_id.trim() });
        if (error) {
            console.error('Error al llamar cancelar_operacion_v2:', error);
            throw error;
        }
        // Si además tenemos log_id y por alguna razón la RPC no lo actualizó directamente (ej. si no coincidía el operacion_id)
        if (log_id) {
            await supabase
                .from('historial_bot')
                .update({ estado: 'CANCELADO' })
                .eq('log_id', log_id);
        }
        return data;
    }

    // Si no tiene operación asociada (mensaje pendiente, consulta, error, etc.)
    if (!log_id) throw new Error('Se requiere log_id u operacion_id para cancelar');

    const { data, error } = await supabase
        .from('historial_bot')
        .update({ estado: 'CANCELADO' })
        .eq('log_id', log_id)
        .select();

    if (error) {
        console.error('Error al actualizar estado en historial_bot:', error);
        throw error;
    }

    return { success: true, data: data?.[0] };
};

/** Actualiza tipo_accion, estado o detalle_error de un registro en historial_bot */
export const actualizarMensajeHistorial = async (log_id, updates = {}) => {
    if (isDemo()) throw new Error('Acción deshabilitada en el modo Demo');
    if (!log_id) throw new Error('Se requiere log_id para actualizar el mensaje');

    const cleanUpdates = {};
    if (updates.tipo_accion !== undefined) cleanUpdates.tipo_accion = updates.tipo_accion ? updates.tipo_accion.trim().toUpperCase() : null;
    if (updates.estado !== undefined) cleanUpdates.estado = updates.estado ? updates.estado.trim().toUpperCase() : null;
    if (updates.detalle_error !== undefined) cleanUpdates.detalle_error = updates.detalle_error;
    if (updates.mensaje_enviado !== undefined) cleanUpdates.mensaje_enviado = updates.mensaje_enviado;

    const { data, error } = await supabase
        .from('historial_bot')
        .update(cleanUpdates)
        .eq('log_id', log_id)
        .select();

    if (error) {
        console.error('Error al actualizar mensaje en historial_bot:', error);
        throw error;
    }

    return { success: true, data: data?.[0] };
};

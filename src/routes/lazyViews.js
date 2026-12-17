import { lazy } from 'react'
import { isChunkLoadError, reloadOnceForChunkError } from '../utils/chunkRecovery'

function lazyWithRetry(loader) {
    return lazy(async () => {
        try {
            return await loader()
        } catch (err) {
            if (isChunkLoadError(err) && reloadOnceForChunkError()) {
                return new Promise(() => {})
            }
            throw err
        }
    })
}

export const ROUTE_LOADERS = {
    '/': () => import('../views/HomeView'),
    '/ventas': () => import('../views/VentasView'),
    '/compras': () => import('../views/ComprasView'),
    '/reservas': () => import('../views/ReservasView'),
    '/triage': () => import('../views/TriageProductosView'),
    '/productos': () => import('../views/ProductosView'),
    '/rentabilidad': () => import('../views/RentabilidadProductosView'),
    '/reportes': () => import('../views/ReportesView'),
    '/reporte-productos': () => import('../views/ReporteProductosView'),
    '/analisis-horarios': () => import('../views/AnalisisHorariosView'),
    '/historial': () => import('../views/HistorialView'),
    '/sistema': () => import('../views/SystemView'),
    '/retiros': () => import('../views/RetirosView'),
    '/proveedores': () => import('../views/ProveedoresView'),
    '/duplicados': () => import('../views/DuplicadosView'),
    '/descalces': () => import('../views/DescalcesView'),
    '/cartera': () => import('../views/CarteraView'),
    '/secciones': () => import('../views/ReporteSeccionesView'),
    '/comparador-ventas': () => import('../views/ComparadorVentasView'),
    '/radar-precios': () => import('../views/RadarPreciosMesView'),
    '/reposicion': () => import('../views/ReposicionView'),
    '/finanzas': () => import('../finanzas/FinanzasApp'),
}

const prefetchedRoutes = new Set()

export function prefetchRoute(pathname) {
    if (!pathname) return
    const normalizedPath = pathname.startsWith('/finanzas') ? '/finanzas' : pathname
    if (prefetchedRoutes.has(normalizedPath)) return

    const loader = ROUTE_LOADERS[normalizedPath]
    if (!loader) return

    prefetchedRoutes.add(normalizedPath)
    loader().catch(() => {
        prefetchedRoutes.delete(normalizedPath)
    })
}

export const HomeView = lazyWithRetry(ROUTE_LOADERS['/'])
export const VentasView = lazyWithRetry(ROUTE_LOADERS['/ventas'])
export const ComprasView = lazyWithRetry(ROUTE_LOADERS['/compras'])
export const ReservasView = lazyWithRetry(ROUTE_LOADERS['/reservas'])
export const TriageProductosView = lazyWithRetry(ROUTE_LOADERS['/triage'])
export const ProductosView = lazyWithRetry(ROUTE_LOADERS['/productos'])
export const RentabilidadProductosView = lazyWithRetry(ROUTE_LOADERS['/rentabilidad'])
export const ReportesView = lazyWithRetry(ROUTE_LOADERS['/reportes'])
export const ReporteProductosView = lazyWithRetry(ROUTE_LOADERS['/reporte-productos'])
export const AnalisisHorariosView = lazyWithRetry(ROUTE_LOADERS['/analisis-horarios'])
export const HistorialView = lazyWithRetry(ROUTE_LOADERS['/historial'])
export const SystemView = lazyWithRetry(ROUTE_LOADERS['/sistema'])
export const RetirosView = lazyWithRetry(ROUTE_LOADERS['/retiros'])
export const ProveedoresView = lazyWithRetry(ROUTE_LOADERS['/proveedores'])
export const DuplicadosView = lazyWithRetry(ROUTE_LOADERS['/duplicados'])
export const DescalcesView = lazyWithRetry(ROUTE_LOADERS['/descalces'])
export const CarteraView = lazyWithRetry(ROUTE_LOADERS['/cartera'])
export const ReporteSeccionesView = lazyWithRetry(ROUTE_LOADERS['/secciones'])
export const ComparadorVentasView = lazyWithRetry(ROUTE_LOADERS['/comparador-ventas'])
export const RadarPreciosMesView = lazyWithRetry(ROUTE_LOADERS['/radar-precios'])
export const ReposicionView = lazyWithRetry(ROUTE_LOADERS['/reposicion'])
export const FinanzasApp = lazyWithRetry(ROUTE_LOADERS['/finanzas'])

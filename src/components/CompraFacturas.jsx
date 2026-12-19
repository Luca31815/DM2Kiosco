import { useState } from 'react'
import useSWR from 'swr'
import { Images, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

async function buscarFotos([, , compraId]) {
    const { data, error } = await supabase.from('facturas_compra')
        .select('id,ruta').eq('compra_id', compraId).order('id')
    if (error) throw error
    return data
}

function Foto({ ruta, numero }) {
    const [fallo, setFallo] = useState(false)
    const { data, error, mutate, isValidating } = useSWR(['foto-compra', ruta], async () => {
        const result = await supabase.storage.from('facturas-compra').createSignedUrl(ruta, 300)
        if (result.error) throw result.error
        return result.data.signedUrl
    }, { revalidateOnMount: true, refreshInterval: 240000, keepPreviousData: false })

    if (fallo || error) return <button type="button" disabled={isValidating}
        onClick={async () => { await mutate().catch(() => {}); setFallo(false) }}
        className="text-sm text-amber-300">Reintentar carga de foto {numero}</button>
    if (!data) return <span role="status">Abriendo foto…</span>
    return <a href={data} target="_blank" rel="noreferrer" className="block rounded-xl bg-black/20 p-3 text-center">
        <img src={data} onError={() => setFallo(true)} alt={`Factura, página ${numero}`}
            className="mx-auto max-h-[560px] w-full object-contain" />
        <span className="text-xs text-amber-300">Abrir foto {numero} en tamaño completo ↗</span>
    </a>
}

export default function CompraFacturas({ compraId }) {
    const { session, isDemoMode } = useAuth()
    const [open, setOpen] = useState(false)
    const key = !isDemoMode && session && compraId ? ['facturas-compra', session.user.id, compraId] : null
    const { data, error, mutate, isValidating } = useSWR(key, buscarFotos, {
        keepPreviousData: false, revalidateOnMount: true
    })
    if (!key) return null
    if (error) return <button type="button" disabled={isValidating} onClick={() => mutate().catch(() => {})}
        className="flex items-center gap-2 text-xs text-amber-300">
        <RefreshCw size={14} /> No se pudieron consultar las facturas. Reintentar
    </button>
    if (!data?.length) return null
    return <section className="space-y-3" aria-label="Facturas de la compra">
        <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-2 text-sm font-bold text-amber-300 hover:bg-amber-400/20">
            <Images size={16} /> {open ? 'Ocultar factura' : 'Ver factura'} {data.length > 1 && `(${data.length} fotos)`}
        </button>
        {open && <div className="grid gap-4">{data.map((item, index) =>
            <Foto key={item.id} ruta={item.ruta} numero={index + 1} />)}</div>}
    </section>
}

const normal = text => String(text ?? '').trim().replace(/\s+/g, ' ').toUpperCase()

export async function revisarProductos(payload, buscar, dialog = window) {
    if (!Array.isArray(payload.items)) return payload
    const items = payload.items.map(row => ({ ...row }))
    for (const row of items) {
        const agregar = normal(row.accion) === 'AGREGAR'
        if (!agregar && (!row.nuevo_nombre || normal(row.nuevo_nombre) === normal(row.producto))) continue
        let term = normal(row.nuevo_nombre || row.producto)
        for (;;) {
            if (!term) throw new Error('Falta el nombre del producto')
            const rows = await buscar(term)
            const options = rows.filter(r => r.nombre && !/\((?:HIST[ÓO]RICO|LEGACY|NO USAR)|\bNO USAR\b/i.test(r.nombre))
            const exact = options.filter(r => normal(r.nombre) === term)
            if (exact.length > 1) throw new Error('Hay varios productos con ese nombre. Revisá el catálogo antes de guardar.')
            if (exact.length === 1) {
                term = exact[0].nombre
                break
            }
            const lines = options.map((r,i) => (i+1)+'. '+r.nombre)
            const input = dialog.prompt(['Revisá “'+term+'”', ...lines, 'Elegí un número o escribí otro nombre para buscar.', 'Para dar de alta escribí CREAR. Cancelar vuelve a la edición.'].join('\n'))
            if (!input?.trim()) throw new Error('Selección cancelada. Se conservan los cambios en edición.')
            const choice = normal(input)
            if (choice === 'CREAR') {
                if (rows.some(r => normal(r.nombre) === term)) throw new Error('Ese nombre ya existe en el catálogo.')
                if (dialog.confirm('¿Confirmás el alta de “'+term+'” en el catálogo?')) {
                    if ((await buscar(term)).some(r => normal(r.nombre) === term)) throw new Error('El catálogo cambió. Revisá el nombre antes de guardar.')
                    break
                }
            } else if (/^\d+$/.test(choice)) {
                const selected = options[Number(choice)-1]
                if (!selected) continue
                const current = (await buscar(selected.nombre)).filter(r => normal(r.nombre) === normal(selected.nombre))
                if (current.length !== 1) throw new Error('El catálogo cambió. Volvé a elegir el producto.')
                term = current[0].nombre
                break
            } else term = choice
        }
        row.nuevo_nombre = term
        if (agregar) row.producto = term
    }
    return { ...payload, items }
}

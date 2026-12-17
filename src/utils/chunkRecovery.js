const RELOAD_STORAGE_KEY = 'dm2_chunk_reload_ts'
const RELOAD_COOLDOWN_MS = 15000

const CHUNK_ERROR_PATTERNS = [
    'Failed to fetch dynamically imported module',
    'Importing a module script failed',
    'error loading dynamically imported module',
    'Failed to load module script',
    'Expected a JavaScript-or-Wasm module script',
    'Unable to preload CSS',
    'ChunkLoadError'
]

export function isChunkLoadError(error) {
    if (!error) return false
    const name = typeof error.name === 'string' ? error.name : ''
    const message = typeof error.message === 'string' ? error.message : String(error)
    return CHUNK_ERROR_PATTERNS.some(
        (pattern) => name.includes(pattern) || message.includes(pattern)
    )
}

export function reloadOnceForChunkError() {
    if (typeof window === 'undefined') return false

    const now = Date.now()
    try {
        const lastReloadRaw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY)
        const lastReloadTs = lastReloadRaw ? Number(lastReloadRaw) : 0
        if (Number.isFinite(lastReloadTs) && now - lastReloadTs < RELOAD_COOLDOWN_MS) {
            return false
        }
        window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now))
    } catch {
        // Si sessionStorage está bloqueado, igualmente intentamos una recarga única
    }

    window.location.reload()
    return true
}

export function registerChunkErrorRecovery() {
    if (typeof window === 'undefined') return

    window.addEventListener('vite:preloadError', (event) => {
        if (reloadOnceForChunkError()) {
            event.preventDefault()
        }
    })
}

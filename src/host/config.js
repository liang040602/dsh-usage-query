/**
 * Usage Query configuration and provider → source resolution.
 *
 * Configuration stores only deviations from auto-detection. Credentials are
 * deliberately absent here: config carries credential *names*, never values.
 */

export const PACKAGE_NAME = 'dsh-usage-query'
export const ROW_ID = 'usage-query'
export const API_PREFIX = '/usage-query'
export const MAGPIE_DEFAULT_BASE_URL = 'http://127.0.0.1:3425'

export const TARGET_OPTIONS = Object.freeze([
  Object.freeze({ value: 'auto' }),
  Object.freeze({ value: 'hidden' }),
  Object.freeze({ value: 'deepseek:api', sourceId: 'deepseek', mode: 'api' }),
  Object.freeze({ value: 'deepseek:account', sourceId: 'deepseek', mode: 'account' }),
  Object.freeze({ value: 'zai:coding-plan', sourceId: 'zai', mode: 'coding-plan' }),
  Object.freeze({ value: 'kimi:api', sourceId: 'kimi', mode: 'api' }),
  Object.freeze({ value: 'kimi:coding-plan', sourceId: 'kimi', mode: 'coding-plan' }),
  Object.freeze({ value: 'opencode:coding-plan', sourceId: 'opencode', mode: 'coding-plan' }),
  Object.freeze({ value: 'magpie:quotas', sourceId: 'magpie', mode: 'quotas' }),
  Object.freeze({ value: 'relay:auto', sourceId: 'relay', mode: 'auto' }),
  Object.freeze({ value: 'openai:admin', sourceId: 'openai', mode: 'admin' }),
])

const EXPLICIT_TARGETS = new Map(
  TARGET_OPTIONS
    .filter(option => option.sourceId !== undefined)
    .map(option => [option.value, Object.freeze({ sourceId: option.sourceId, mode: option.mode })]),
)

export const TARGET_VALUES = Object.freeze(TARGET_OPTIONS.map(option => option.value))

export const DEFAULT_CONFIG = Object.freeze({
  providers: Object.freeze({}),
  refreshSeconds: 60,
  warnPercent: 80,
  criticalPercent: 95,
  showRings: true,
  showProviderLabel: true,
})

/** Origins that may use vendor-default credential names without an explicit mapping. */
export const BUILTIN_ORIGINS = Object.freeze({
  deepseek: Object.freeze(['https://api.deepseek.com']),
  zai: Object.freeze(['https://open.bigmodel.cn', 'https://api.z.ai']),
  kimi: Object.freeze(['https://api.kimi.com', 'https://api.kimi.ai', 'https://api.moonshot.cn', 'https://api.moonshot.ai']),
  opencode: Object.freeze(['https://opencode.ai']),
  openai: Object.freeze(['https://api.openai.com']),
})

const MAX_PROVIDERS = 100
const CREDENTIAL_REF = /^[A-Za-z_][A-Za-z0-9_]*$/

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function own(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined
}

export function isValidCredentialRef(value) {
  return typeof value === 'string' && CREDENTIAL_REF.test(value)
}

export function validProviderId(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= 128 && !/[\u0000-\u001f\u007f]/.test(trimmed)
}

function isLoopbackHostname(hostname) {
  const host = hostname.toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

/** Whether a URL (already validated or a DSH endpoint hint) names this computer. */
export function isLoopbackEndpoint(value) {
  if (typeof value !== 'string' || value.trim() === '') return false
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'http:' || url.protocol === 'https:') && isLoopbackHostname(url.hostname)
  } catch {
    return false
  }
}

/**
 * Validate an optional endpoint override. Only HTTPS is accepted, plus HTTP on
 * loopback for a locally hosted gateway. Credentials, query strings and fragments
 * are refused so the configured URL cannot smuggle or confuse request material.
 */
export function normalizeEndpoint(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return ''
  if (trimmed.length > 500 || /[\u0000-\u001f\u007f\s]/.test(trimmed)) return null
  let url
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopbackHostname(url.hostname))) return null
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') return null
  const path = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${path}`
}

export function originOf(value) {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  try {
    const url = new URL(value.trim())
    return url.origin === 'null' ? undefined : url.origin
  } catch {
    return undefined
  }
}

function numberInRange(value, fallback, min, max, integer = true) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  if (integer && !Number.isInteger(value)) return fallback
  if (value < min || value > max) return fallback
  return value
}

function normalizeProviderSetting(raw) {
  if (!isRecord(raw)) return { target: 'auto' }
  const target = TARGET_VALUES.includes(raw.target) ? raw.target : 'auto'
  const setting = { target }
  if (isValidCredentialRef(raw.credentialRef)) setting.credentialRef = raw.credentialRef
  const endpoint = normalizeEndpoint(raw.baseUrl)
  if (typeof endpoint === 'string' && endpoint !== '') setting.baseUrl = endpoint
  return setting
}

/** Lenient normalizer used when reading a hand-edited document. */
export function normalizeConfig(raw) {
  const root = isRecord(raw) ? raw : {}
  const providers = {}
  if (isRecord(root.providers)) {
    for (const [id, setting] of Object.entries(root.providers).slice(0, MAX_PROVIDERS)) {
      if (!validProviderId(id)) continue
      providers[id.trim()] = normalizeProviderSetting(setting)
    }
  }
  const warnPercent = numberInRange(root.warnPercent, DEFAULT_CONFIG.warnPercent, 50, 99)
  let criticalPercent = numberInRange(root.criticalPercent, DEFAULT_CONFIG.criticalPercent, 50, 100)
  if (criticalPercent <= warnPercent) criticalPercent = Math.min(100, warnPercent + 1)
  return {
    providers,
    refreshSeconds: numberInRange(root.refreshSeconds, DEFAULT_CONFIG.refreshSeconds, 15, 3600),
    warnPercent,
    criticalPercent,
    showRings: typeof root.showRings === 'boolean' ? root.showRings : DEFAULT_CONFIG.showRings,
    showProviderLabel: typeof root.showProviderLabel === 'boolean' ? root.showProviderLabel : DEFAULT_CONFIG.showProviderLabel,
  }
}

/**
 * Strict validator for values arriving through the settings API.
 * @returns {{ ok: true, config: ReturnType<typeof normalizeConfig> } | { ok: false, errors: string[] }}
 */
export function validateConfig(raw) {
  const errors = []
  if (!isRecord(raw)) return { ok: false, errors: ['config must be an object'] }
  if (!isRecord(raw.providers)) errors.push('providers must be an object')
  else {
    const entries = Object.entries(raw.providers)
    if (entries.length > MAX_PROVIDERS) errors.push(`at most ${MAX_PROVIDERS} providers are supported`)
    for (const [id, setting] of entries) {
      const label = `providers.${id}`
      if (!validProviderId(id)) {
        errors.push(`${label}: provider id must be 1–128 characters without control characters`)
        continue
      }
      if (!isRecord(setting)) {
        errors.push(`${label}: setting must be an object`)
        continue
      }
      for (const key of Object.keys(setting)) {
        if (!['target', 'credentialRef', 'baseUrl'].includes(key)) errors.push(`${label}.${key}: unknown field`)
      }
      if (!TARGET_VALUES.includes(setting.target)) {
        errors.push(`${label}.target: unsupported mode`)
        continue
      }
      const credentialRef = setting.credentialRef === undefined ? '' : setting.credentialRef
      if (credentialRef !== '' && !isValidCredentialRef(credentialRef)) {
        errors.push(`${label}.credentialRef: use letters, digits and underscores, starting with a letter or underscore`)
      }
      const endpoint = normalizeEndpoint(setting.baseUrl)
      if (endpoint === null) {
        errors.push(`${label}.baseUrl: use a valid HTTPS URL, or HTTP on localhost without credentials, query or fragment`)
      }
      if (setting.target === 'deepseek:account') {
        if (credentialRef !== '') errors.push(`${label}: account mode uses the DSH sign-in and cannot set a credential name`)
        if (endpoint) errors.push(`${label}: account mode uses the DSH sign-in and cannot set an endpoint`)
      }
      const explicit = EXPLICIT_TARGETS.get(setting.target)
      if (setting.target === 'openai:admin' && credentialRef === '') {
        errors.push(`${label}: OpenAI organization spend requires a dedicated Admin credential name`)
      }
      const customOrigin = explicit && endpoint && !(BUILTIN_ORIGINS[explicit.sourceId] ?? []).includes(originOf(endpoint))
      if (customOrigin && explicit.sourceId === 'magpie') {
        if (!isLoopbackEndpoint(endpoint) && credentialRef === '') {
          errors.push(`${label}: a remote Magpie gateway needs its own credential name`)
        }
      } else if (customOrigin && credentialRef === '') {
        errors.push(`${label}: a custom endpoint needs its own credential name; vendor-default keys are never sent to a custom host`)
      }
      if (setting.target === 'auto' && endpoint && !isLoopbackEndpoint(endpoint) && credentialRef === '') {
        errors.push(`${label}: a custom endpoint needs its own credential name`)
      }
    }
  }
  if (!Number.isInteger(raw.refreshSeconds) || raw.refreshSeconds < 15 || raw.refreshSeconds > 3600) {
    errors.push('refreshSeconds must be an integer from 15 to 3600')
  }
  const warn = numberInRange(raw.warnPercent, NaN, 50, 99)
  const critical = numberInRange(raw.criticalPercent, NaN, 50, 100)
  if (!Number.isFinite(warn)) errors.push('warnPercent must be an integer from 50 to 99')
  if (!Number.isFinite(critical)) errors.push('criticalPercent must be an integer from 50 to 100')
  if (Number.isFinite(warn) && Number.isFinite(critical) && critical <= warn) {
    errors.push('criticalPercent must be greater than warnPercent')
  }
  if (typeof raw.showRings !== 'boolean') errors.push('showRings must be a boolean')
  if (typeof raw.showProviderLabel !== 'boolean') errors.push('showProviderLabel must be a boolean')
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, config: normalizeConfig(raw) }
}

const PROVIDER_HINTS = Object.freeze([
  // A Magpie route can front any vendor, so its gateway name comes before
  // vendor hints. Its model ids carry the upstream provider that owns the quota.
  Object.freeze({ sourceId: 'magpie', pattern: /(?:^|[-_ ])magpie(?:$|[-_ ])/ }),
  Object.freeze({ sourceId: 'relay', pattern: /(?:sub-?2-?api|one-?api|new-?api|anyrouter|openrouter)/ }),
  Object.freeze({ sourceId: 'zai', pattern: /(zai|zhipu|bigmodel|glm)/ }),
  Object.freeze({ sourceId: 'kimi', pattern: /(kimi|moonshot)/ }),
  Object.freeze({ sourceId: 'opencode', pattern: /opencode/ }),
  Object.freeze({ sourceId: 'deepseek', pattern: /deepseek/ }),
])

const HOST_HINTS = Object.freeze([
  Object.freeze({ sourceId: 'deepseek', pattern: /(^|\.)api\.deepseek\.com$/ }),
  Object.freeze({ sourceId: 'zai', pattern: /(^|\.)(api\.z\.ai|open\.bigmodel\.cn|bigmodel\.cn)$/ }),
  Object.freeze({ sourceId: 'kimi', pattern: /(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai)|moonshot\.cn)$/ }),
  Object.freeze({ sourceId: 'opencode', pattern: /(^|\.)opencode\.ai$/ }),
])

/** Exact official OpenAI API host only: third-party compatible relays do not match. */
export function isOfficialOpenAIEndpoint(baseUrl) {
  if (typeof baseUrl !== 'string' || baseUrl.trim() === '') return false
  try {
    const url = new URL(baseUrl.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.toLowerCase() === 'api.openai.com'
  } catch {
    return false
  }
}

export function suggestSourceId(providerId, baseUrl) {
  const normalized = providerId.trim().toLowerCase()
  // Magpie runs on localhost or a private LAN address, so its route id identifies
  // the gateway regardless of host.
  if (PROVIDER_HINTS[0].pattern.test(normalized)) return 'magpie'
  if (isOfficialOpenAIEndpoint(baseUrl)) return 'openai'
  if (typeof baseUrl === 'string' && baseUrl.trim() !== '') {
    try {
      const host = new URL(baseUrl.trim()).hostname.toLowerCase()
      for (const hint of HOST_HINTS) {
        if (hint.pattern.test(host)) return hint.sourceId
      }
      // Any other configured API URL (such as anyrouter.top, New API, One API,
      // Sub2API or OpenRouter) is owned by that relay, even if the provider id
      // mentions a model vendor such as "deepseek" or "claude".
      return 'relay'
    } catch {
      // Invalid endpoint text falls back to provider-id checks below.
    }
  }
  for (const hint of PROVIDER_HINTS) {
    if (hint.pattern.test(normalized)) return hint.sourceId
  }
  return normalized === 'openai' || normalized === 'openai-official' || normalized === 'openai-api' ? 'openai' : null
}

function kimiMode(providerId, endpoint) {
  if (typeof endpoint === 'string' && endpoint.trim() !== '') {
    try {
      const host = new URL(endpoint.trim()).hostname.toLowerCase()
      if (host === 'api.kimi.com' || host === 'api.kimi.ai') return 'coding-plan'
      if (host === 'api.moonshot.cn' || host === 'api.moonshot.ai') return 'api'
    } catch {
      // Fall back to provider-id matching.
    }
  }
  return /(?:^|[^a-z])kimi[-_ ]?(?:for[-_ ]?coding|coding|code)(?:$|[^a-z])/i.test(providerId)
    ? 'coding-plan'
    : 'api'
}

function autoMode(sourceId, providerId, endpoint) {
  if (sourceId === 'magpie') return 'quotas'
  if (sourceId === 'relay') return 'auto'
  if (sourceId === 'deepseek') return providerId === 'deepseek-account' ? 'account' : 'api'
  if (sourceId === 'zai') return 'coding-plan'
  if (sourceId === 'kimi') return kimiMode(providerId, endpoint)
  if (sourceId === 'opencode') return 'coding-plan'
  return null
}

function usesVendorDefaultRefs(sourceId, endpoint) {
  if (!endpoint) return true
  if (sourceId === 'magpie' && isLoopbackEndpoint(endpoint)) return true
  const origin = originOf(endpoint)
  return origin !== undefined && (BUILTIN_ORIGINS[sourceId] ?? []).includes(origin)
}

/**
 * Resolve one DSH provider route into an account-level usage target.
 * Resolution never reads credentials. It decides which credential names may be
 * tried and refuses to pair vendor-default names with a custom endpoint.
 */
export function resolveProvider(provider, config, providerHint) {
  const providerId = typeof provider === 'string' ? provider : ''
  const entry = own(config.providers, providerId) ?? normalizeProviderSetting(undefined)
  const target = TARGET_VALUES.includes(entry.target) ? entry.target : 'auto'
  if (target === 'hidden') {
    return { provider: providerId, target, status: 'hidden', reason: 'hidden' }
  }

  const rawHintBase = typeof providerHint === 'string'
    ? providerHint
    : (isRecord(providerHint) && typeof providerHint.baseUrl === 'string' ? providerHint.baseUrl : undefined)
  const normalizedHintBase = rawHintBase === undefined ? '' : normalizeEndpoint(rawHintBase)
  const hintBaseUrl = typeof normalizedHintBase === 'string' && normalizedHintBase !== '' ? normalizedHintBase : undefined
  const hintApiKeyEnv = isRecord(providerHint) && isValidCredentialRef(providerHint.apiKeyEnv)
    ? providerHint.apiKeyEnv
    : undefined
  const effectiveEndpoint = entry.baseUrl ?? hintBaseUrl

  let sourceId = null
  let mode = null
  let reason = 'auto'
  if (EXPLICIT_TARGETS.has(target)) {
    const explicit = EXPLICIT_TARGETS.get(target)
    sourceId = explicit.sourceId
    mode = explicit.mode
    reason = 'configured'
  } else {
    const hinted = suggestSourceId(providerId, providerId === 'deepseek-account' ? undefined : effectiveEndpoint)
    if (hinted === null) {
      return { provider: providerId, target, status: 'unconfigured', reason: 'unknown-source', sourceId: null, mode: null }
    }
    sourceId = hinted
    mode = autoMode(sourceId, providerId, effectiveEndpoint)
    if (mode === null) {
      return {
        provider: providerId,
        target,
        status: 'unsupported',
        reason: 'capability-unavailable',
        sourceId,
        mode: null,
      }
    }
  }

  if (mode === 'account') {
    return {
      provider: providerId,
      target,
      status: 'ready',
      reason,
      sourceId: 'deepseek',
      mode: 'account',
      baseUrl: undefined,
      baseUrlPinned: false,
      credentialRefs: [],
    }
  }

  let baseUrl = target === 'openai:admin' ? undefined : (entry.baseUrl || undefined)
  if (sourceId === 'magpie') {
    // Magpie's model routes and admin quotas share one origin. DSH already
    // knows that origin as the provider's baseURL (`.../v1` for its OpenAI
    // routes), so follow the live DSH configuration instead of hard-coding a port.
    const configured = baseUrl ?? hintBaseUrl ?? MAGPIE_DEFAULT_BASE_URL
    baseUrl = originOf(configured) ?? originOf(MAGPIE_DEFAULT_BASE_URL)
  } else if (sourceId === 'relay') {
    baseUrl = baseUrl ?? hintBaseUrl
    if (baseUrl === undefined) {
      return {
        provider: providerId,
        target,
        status: 'unconfigured',
        reason: 'needs-endpoint',
        sourceId: 'relay',
        mode: 'auto',
      }
    }
  } else if (baseUrl === undefined && hintBaseUrl !== undefined && isOfficialOpenAIEndpoint(hintBaseUrl) === false) {
    // Follow a DSH provider's declared regional or compatible baseURL when the
    // user has not pinned one in Usage Query settings.
    baseUrl = hintBaseUrl
  }

  // Only reuse a DSH provider's own `apiKeyEnv` when the request still goes to
  // the same origin that DSH already sends that credential to.
  const sameOwnerOrigin = !entry.baseUrl
    || (hintBaseUrl !== undefined && originOf(entry.baseUrl) === originOf(hintBaseUrl))

  let credentialRefs
  if (target === 'openai:admin') {
    credentialRefs = entry.credentialRef ? [entry.credentialRef] : []
  } else if (entry.credentialRef) {
    credentialRefs = [entry.credentialRef]
  } else {
    const refs = []
    if (hintApiKeyEnv !== undefined && sameOwnerOrigin) refs.push(hintApiKeyEnv)
    if (usesVendorDefaultRefs(sourceId, baseUrl)) {
      for (const fallback of SOURCE_DEFAULT_REFS[sourceId]?.[mode] ?? []) {
        if (!refs.includes(fallback)) refs.push(fallback)
      }
    }
    credentialRefs = refs
  }

  return {
    provider: providerId,
    target,
    status: 'ready',
    reason,
    sourceId,
    mode,
    baseUrl,
    baseUrlPinned: Boolean(entry.baseUrl),
    credentialRefs,
  }
}

export const SOURCE_MODES = Object.freeze({
  magpie: Object.freeze(['quotas']),
  relay: Object.freeze(['auto']),
  deepseek: Object.freeze(['api', 'account']),
  zai: Object.freeze(['coding-plan']),
  kimi: Object.freeze(['api', 'coding-plan']),
  opencode: Object.freeze(['coding-plan']),
  openai: Object.freeze(['admin']),
})

export const SOURCE_DEFAULT_REFS = Object.freeze({
  magpie: Object.freeze({ quotas: Object.freeze(['MAGPIE_GATEWAY_KEY']) }),
  relay: Object.freeze({ auto: Object.freeze([]) }),
  deepseek: Object.freeze({ api: Object.freeze(['DEEPSEEK_API_KEY']), account: Object.freeze([]) }),
  zai: Object.freeze({ 'coding-plan': Object.freeze(['ZAI_API_KEY', 'GLM_API_KEY', 'ZHIPU_API_KEY']) }),
  kimi: Object.freeze({
    api: Object.freeze(['MOONSHOT_API_KEY', 'KIMI_API_KEY']),
    'coding-plan': Object.freeze(['KIMI_CODING_API_KEY', 'KIMI_API_KEY', 'MOONSHOT_API_KEY']),
  }),
  opencode: Object.freeze({ 'coding-plan': Object.freeze(['OPENCODE_GO_API_KEY', 'OPENCODE_API_KEY']) }),
  openai: Object.freeze({ admin: Object.freeze([]) }),
})

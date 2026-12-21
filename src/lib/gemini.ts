import { useSyncExternalStore } from 'react'

/* ------------------------------------------------------------- Constants */

/** Non-secret AI preferences live in their own localStorage key (never in backups). */
export const AI_SETTINGS_KEY = 'transport-assistant:ai-settings:v1'
export const GEMINI_PROXY_BASE = '/gemini-api/v1beta'

function resolveDefaultModel(): string {
  const injected =
    typeof __GEMINI_DEFAULT_MODEL__ === 'string'
      ? __GEMINI_DEFAULT_MODEL__.trim()
      : ''
  return injected || 'gemini-3.5-flash-lite'
}

/** Default model offered by the AI Assistant (reads GEMINI_MODEL when set). */
export const DEFAULT_GEMINI_MODEL = resolveDefaultModel()

export interface GeminiModelPreset {
  id: string
  label: string
}

/** Built-in model choices always offered in the selector. */
export const GEMINI_MODEL_PRESETS: readonly GeminiModelPreset[] = [
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (default)' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash' },
]

export interface GeminiModel {
  id: string
  label: string
  description: string
  /** Real limits from GET /v1beta/models (null when not reported). */
  inputTokenLimit: number | null
  outputTokenLimit: number | null
  isPreview: boolean
}

/* -------------------------------------------------------------- Settings */

export interface AiSettings {
  model: string
  enabled: boolean
}

const DEFAULT_SETTINGS: AiSettings = {
  model: DEFAULT_GEMINI_MODEL,
  enabled: true,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readSettings(): AiSettings {
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return { ...DEFAULT_SETTINGS }
    const model =
      typeof parsed.model === 'string' && parsed.model.trim()
        ? parsed.model.trim()
        : DEFAULT_GEMINI_MODEL
    const enabled =
      typeof parsed.enabled === 'boolean' ? parsed.enabled : true
    return { model, enabled }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

let aiSettings: AiSettings =
  typeof window === 'undefined' ? { ...DEFAULT_SETTINGS } : readSettings()
const settingsListeners = new Set<() => void>()

function emitSettings(): void {
  for (const listener of settingsListeners) listener()
}

function subscribeSettings(listener: () => void): () => void {
  settingsListeners.add(listener)
  return () => {
    settingsListeners.delete(listener)
  }
}

function getSettingsSnapshot(): AiSettings {
  return aiSettings
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== AI_SETTINGS_KEY) return
    aiSettings = readSettings()
    emitSettings()
  })
}

/** Saves non-secret AI preferences (model, enabled) in localStorage. */
export function updateAiSettings(patch: Partial<AiSettings>): AiSettings {
  const nextModel =
    patch.model !== undefined ? patch.model.trim() : aiSettings.model
  aiSettings = {
    model: nextModel || DEFAULT_GEMINI_MODEL,
    enabled: patch.enabled ?? aiSettings.enabled,
  }
  try {
    window.localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(aiSettings))
  } catch {
    // Storage can be full or blocked; the in-memory preference still applies.
  }
  emitSettings()
  return aiSettings
}

/** Reactive read of the AI preferences. */
export function useAiSettings(): AiSettings {
  return useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    getSettingsSnapshot,
  )
}

/* --------------------------------------------------- Model status cache */

/** Per-model availability results cached locally (never in backups). */
export const AI_MODEL_STATUS_KEY = 'transport-assistant:ai-model-status:v1'

export type ModelAvailabilityStatus =
  | 'available'
  | 'quota_exceeded'
  | 'unavailable'
  | 'error'

export interface ModelStatusEntry {
  status: ModelAvailabilityStatus
  checkedAt: number
  detail: string
}

export type ModelStatusMap = Record<string, ModelStatusEntry>

const MODEL_STATUS_VALUES: readonly ModelAvailabilityStatus[] = [
  'available',
  'quota_exceeded',
  'unavailable',
  'error',
]

function isModelAvailabilityStatus(
  value: unknown,
): value is ModelAvailabilityStatus {
  return (
    typeof value === 'string' &&
    (MODEL_STATUS_VALUES as readonly string[]).includes(value)
  )
}

function sanitizeDetail(detail: string): string {
  return detail.replace(/\s+/g, ' ').trim().slice(0, 240)
}

function readModelStatuses(): ModelStatusMap {
  try {
    const raw = window.localStorage.getItem(AI_MODEL_STATUS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !isRecord(parsed.statuses)) return {}
    const result: ModelStatusMap = {}
    for (const [modelId, entry] of Object.entries(parsed.statuses)) {
      if (!modelId.trim() || !isRecord(entry)) continue
      if (!isModelAvailabilityStatus(entry.status)) continue
      const checkedAt =
        typeof entry.checkedAt === 'number' && Number.isFinite(entry.checkedAt)
          ? entry.checkedAt
          : 0
      if (checkedAt <= 0) continue
      const detail =
        typeof entry.detail === 'string' ? sanitizeDetail(entry.detail) : ''
      result[modelId] = { status: entry.status, checkedAt, detail }
    }
    return result
  } catch {
    return {}
  }
}

let modelStatuses: ModelStatusMap =
  typeof window === 'undefined' ? {} : readModelStatuses()
const modelStatusListeners = new Set<() => void>()

function emitModelStatuses(): void {
  for (const listener of modelStatusListeners) listener()
}

function subscribeModelStatuses(listener: () => void): () => void {
  modelStatusListeners.add(listener)
  return () => {
    modelStatusListeners.delete(listener)
  }
}

function getModelStatusesSnapshot(): ModelStatusMap {
  return modelStatuses
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== AI_MODEL_STATUS_KEY) return
    modelStatuses = readModelStatuses()
    emitModelStatuses()
  })
}

/** Stores one model availability result with the current timestamp. */
export function setModelStatus(
  model: string,
  status: ModelAvailabilityStatus,
  detail = '',
): void {
  const modelId = model.trim().replace(/^models\//, '')
  if (!modelId) return
  const entry: ModelStatusEntry = {
    status,
    checkedAt: Date.now(),
    detail: sanitizeDetail(detail),
  }
  modelStatuses = { ...modelStatuses, [modelId]: entry }
  try {
    window.localStorage.setItem(
      AI_MODEL_STATUS_KEY,
      JSON.stringify({ version: 1, statuses: modelStatuses }),
    )
  } catch {
    // Storage can be full or blocked; the in-memory cache still applies.
  }
  emitModelStatuses()
}

/** Reactive read of the cached per-model availability results. */
export function useModelStatuses(): ModelStatusMap {
  return useSyncExternalStore(
    subscribeModelStatuses,
    getModelStatusesSnapshot,
    getModelStatusesSnapshot,
  )
}

/* -------------------------------------------------- Model picker helpers */

function trimNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(1)))
}

/** Formats a raw token limit cleanly, e.g. 1048576 -> "1M", 65536 -> "64K". */
export function formatTokenLimit(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return ''
  }
  // Token limits are usually powers of two (65536, 1048576) but the API can
  // also report round decimal values (1000000); pick the cleanest divisor.
  const base = value % 1024 === 0 ? 1024 : 1000
  if (value >= base * base) return `${trimNumber(value / (base * base))}M`
  if (value >= base) return `${trimNumber(value / base)}K`
  return String(value)
}

/** e.g. "1M in · 64K out" for the real limits reported by the API. */
export function formatModelLimits(
  model: Pick<GeminiModel, 'inputTokenLimit' | 'outputTokenLimit'>,
): string {
  const parts: string[] = []
  const input = formatTokenLimit(model.inputTokenLimit)
  const output = formatTokenLimit(model.outputTokenLimit)
  if (input) parts.push(`${input} in`)
  if (output) parts.push(`${output} out`)
  return parts.join(' · ')
}

export function formatModelStatusLabel(
  status: ModelAvailabilityStatus,
): string {
  switch (status) {
    case 'available':
      return 'Available'
    case 'quota_exceeded':
      return 'Rate limited (429)'
    case 'unavailable':
      return 'Unavailable'
    case 'error':
      return 'Check failed'
  }
}

export function formatModelCheckedAt(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return ''
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp))
  } catch {
    return new Date(timestamp).toLocaleString('en-GB')
  }
}

/** Merges API-discovered models with built-in presets, deduplicated by ID. */
export function mergeGeminiModels(
  discovered: readonly GeminiModel[],
): GeminiModel[] {
  const seen = new Set<string>()
  const discoveredById = new Map<string, GeminiModel>()
  for (const model of discovered) {
    const key = model.id.toLowerCase()
    if (!discoveredById.has(key)) discoveredById.set(key, model)
  }
  const result: GeminiModel[] = []
  const add = (model: GeminiModel) => {
    const key = model.id.toLowerCase()
    if (!key || seen.has(key)) return
    seen.add(key)
    result.push(model)
  }
  for (const preset of GEMINI_MODEL_PRESETS) {
    const match = discoveredById.get(preset.id.toLowerCase())
    if (match) {
      add(match)
    } else {
      add({
        id: preset.id,
        label: preset.label,
        description: 'Built-in model preset.',
        inputTokenLimit: null,
        outputTokenLimit: null,
        isPreview: /-preview(?:[-.]|$)/i.test(preset.id),
      })
    }
  }
  for (const model of discovered) add(model)
  return result
}

export interface ModelFilterOptions {
  showPreview: boolean
  hideUnavailable: boolean
  statuses: ModelStatusMap
}

/**
 * Applies picker filters: optional `-preview` hiding (only when a non-preview
 * version exists) and optional hiding of models marked unavailable.
 */
export function filterGeminiModels(
  models: readonly GeminiModel[],
  options: ModelFilterOptions,
): GeminiModel[] {
  const ids = new Set(models.map((model) => model.id.toLowerCase()))
  return models.filter((model) => {
    const key = model.id.toLowerCase()
    if (!options.showPreview && model.isPreview) {
      const base = key.replace(/-preview(?:[-.].*)?$/i, '')
      if (base !== key && ids.has(base)) return false
    }
    if (options.hideUnavailable) {
      const entry = options.statuses[model.id]
      if (entry?.status === 'unavailable') return false
    }
    return true
  })
}

/* ----------------------------------------------------------------- Errors */

export type GeminiErrorKind =
  | 'missing-key'
  | 'rate-limit'
  | 'offline'
  | 'timeout'
  | 'aborted'
  | 'blocked'
  | 'invalid-response'
  | 'http'

export class GeminiError extends Error {
  kind: GeminiErrorKind
  status: number | undefined

  constructor(kind: GeminiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'GeminiError'
    this.kind = kind
    this.status = status
  }
}

/* ------------------------------------------------------------ Fetch helpers */

interface TimeoutHandle {
  signal: AbortSignal
  didTimeout: () => boolean
  cleanup: () => void
}

function withTimeout(timeoutMs: number, external?: AbortSignal): TimeoutHandle {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onExternalAbort = () => controller.abort()
  if (external) {
    if (external.aborted) controller.abort()
    else external.addEventListener('abort', onExternalAbort, { once: true })
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer)
      external?.removeEventListener('abort', onExternalAbort)
    },
  }
}

async function safeErrorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text()
    if (!text) return ''
    try {
      const parsed: unknown = JSON.parse(text)
      if (
        isRecord(parsed) &&
        isRecord(parsed.error) &&
        typeof parsed.error.message === 'string'
      ) {
        return parsed.error.message.trim().slice(0, 300)
      }
    } catch {
      // Not JSON — fall back to the raw text below.
    }
    return text.replace(/\s+/g, ' ').trim().slice(0, 300)
  } catch {
    return ''
  }
}

function httpError(status: number, detail: string): GeminiError {
  const suffix = detail ? ` — ${detail}` : ''
  if (status === 400 || status === 401 || status === 403) {
    return new GeminiError(
      'missing-key',
      `Gemini rejected the request (HTTP ${status})${suffix}. Check that GEMINI_API_KEY is set correctly in .env.local, then restart the dev server (start-app.bat or npm.cmd run dev).`,
      status,
    )
  }
  if (status === 429) {
    return new GeminiError(
      'rate-limit',
      'Gemini rate limit or quota exceeded (HTTP 429). Wait a moment and try again, or check your API quota in Google AI Studio.',
      status,
    )
  }
  if (status >= 500) {
    return new GeminiError(
      'offline',
      `The Gemini proxy is unavailable (HTTP ${status})${suffix}. Make sure the dev/preview server is running and was restarted after adding GEMINI_API_KEY to .env.local.`,
      status,
    )
  }
  return new GeminiError(
    'http',
    `Gemini request failed (HTTP ${status})${suffix}. Please try again.`,
    status,
  )
}

const OFFLINE_MESSAGE =
  'Could not reach the Gemini API. Check your internet connection and make sure the dev/preview server is running with GEMINI_API_KEY set in .env.local.'

/* --------------------------------------------------------- Model discovery */

export type GeminiConnectionState = 'connected' | 'missing-key' | 'offline'

export interface GeminiStatusResult {
  state: GeminiConnectionState
  message: string
  models: GeminiModel[]
}

const MODELS_TIMEOUT_MS = 15_000
const CHAT_TIMEOUT_MS = 60_000
const PING_TIMEOUT_MS = 15_000

/** Non-chat / specialized model ID patterns excluded from the picker. */
const NON_CHAT_MODEL_PATTERN =
  /(?:^|[-_.])(transcribe|tts|image|live|nano-banana|embedding|aqa|imagen|veo|deep-research|antigravity|customtools|robotics|computer-use|audio|learnlm|lyria|gemma-?3n)(?:[-_.]|$)/i

/** Deprecated or retired model IDs that should never be offered. */
const DEPRECATED_MODEL_IDS = new Set(['gemini-2.5-flash', 'gemini-4-argon'])

function isUsableChatModel(id: string): boolean {
  const key = id.toLowerCase()
  if (DEPRECATED_MODEL_IDS.has(key)) return false
  return !NON_CHAT_MODEL_PATTERN.test(key)
}

function parseTokenLimit(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null
  }
  return Math.trunc(value)
}

function extractModels(payload: unknown): GeminiModel[] {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return []
  const seen = new Set<string>()
  const result: GeminiModel[] = []
  for (const item of payload.models) {
    if (!isRecord(item)) continue
    const rawName = typeof item.name === 'string' ? item.name : ''
    const id = rawName.replace(/^models\//, '').trim()
    if (!id) continue
    const key = id.toLowerCase()
    if (seen.has(key)) continue
    const methods = Array.isArray(item.supportedGenerationMethods)
      ? item.supportedGenerationMethods.filter(
          (method): method is string => typeof method === 'string',
        )
      : []
    if (!methods.includes('generateContent')) continue
    if (!isUsableChatModel(id)) continue
    seen.add(key)
    const displayName =
      typeof item.displayName === 'string' ? item.displayName.trim() : ''
    const description =
      typeof item.description === 'string' ? item.description.trim() : ''
    result.push({
      id,
      label:
        displayName && displayName !== id ? `${id} — ${displayName}` : id,
      description:
        description.length > 160
          ? `${description.slice(0, 157).trimEnd()}…`
          : description,
      inputTokenLimit: parseTokenLimit(item.inputTokenLimit),
      outputTokenLimit: parseTokenLimit(item.outputTokenLimit),
      isPreview: /-preview(?:[-.]|$)/i.test(id),
    })
  }
  return result.toSorted((a, b) => a.id.localeCompare(b.id))
}

/**
 * Verifies the proxy/API key and returns compatible text/chat models
 * (`generateContent`) listed by Gemini. Always resolves with a friendly state.
 */
export async function checkGeminiStatus(
  signal?: AbortSignal,
): Promise<GeminiStatusResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      state: 'offline',
      message: 'You appear to be offline. Reconnect to the internet, then refresh models.',
      models: [],
    }
  }
  const handle = withTimeout(MODELS_TIMEOUT_MS, signal)
  try {
    const response = await fetch(`${GEMINI_PROXY_BASE}/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: handle.signal,
    })
    if (!response.ok) {
      const detail = await safeErrorDetail(response)
      const error = httpError(response.status, detail)
      if (error.kind === 'missing-key') {
        return { state: 'missing-key', message: error.message, models: [] }
      }
      if (error.kind === 'rate-limit') {
        return {
          state: 'connected',
          message:
            'API key accepted, but Gemini rate-limited the model list request (HTTP 429). Wait a moment and try Refresh models.',
          models: [],
        }
      }
      return { state: 'offline', message: error.message, models: [] }
    }
    const payload: unknown = await response.json()
    const models = extractModels(payload)
    return {
      state: 'connected',
      message:
        models.length > 0
          ? `Connected — ${models.length} compatible Gemini model${models.length === 1 ? '' : 's'} available.`
          : 'Connected, but no compatible generateContent models were listed. Built-in model presets are still available.',
      models,
    }
  } catch (error) {
    if (error instanceof GeminiError) {
      return {
        state: error.kind === 'missing-key' ? 'missing-key' : 'offline',
        message: error.message,
        models: [],
      }
    }
    if (handle.didTimeout()) {
      return {
        state: 'offline',
        message:
          'Gemini did not respond in time. Check your connection and make sure the dev/preview server is running.',
        models: [],
      }
    }
    if (signal?.aborted) {
      return {
        state: 'offline',
        message: 'Connection check was cancelled.',
        models: [],
      }
    }
    if (error instanceof SyntaxError) {
      return {
        state: 'offline',
        message:
          'The Gemini proxy returned a response that was not valid JSON. Restart the dev/preview server and try again.',
        models: [],
      }
    }
    return { state: 'offline', message: OFFLINE_MESSAGE, models: [] }
  } finally {
    handle.cleanup()
  }
}

/* -------------------------------------------------------------------- Chat */

export interface GeminiChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface GeminiContent {
  role: 'user' | 'model'
  parts: Array<{ text: string }>
}

function buildContents(messages: readonly GeminiChatMessage[]): GeminiContent[] {
  const contents: GeminiContent[] = []
  for (const message of messages) {
    const text = message.content.trim()
    if (!text) continue
    contents.push({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text }],
    })
  }
  // Gemini requires the final turn to be a user turn.
  const last = contents[contents.length - 1]
  if (!last || last.role !== 'user') {
    contents.push({ role: 'user', parts: [{ text: 'Please continue.' }] })
  }
  return contents
}

function normalizeModelId(model: string): string {
  const trimmed = model.trim().replace(/^models\//, '')
  return trimmed || DEFAULT_GEMINI_MODEL
}

/**
 * Calls `generateContent` through the `/gemini-api` proxy with a system
 * instruction and conversation history. Resolves with the plain-text reply.
 */
export async function chatWithGemini(
  model: string,
  systemPrompt: string,
  messages: readonly GeminiChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new GeminiError(
      'offline',
      'You appear to be offline. Reconnect to the internet and try again.',
    )
  }

  const modelId = normalizeModelId(model)
  const handle = withTimeout(CHAT_TIMEOUT_MS, signal)
  try {
    const url = `${GEMINI_PROXY_BASE}/models/${encodeURIComponent(modelId)}:generateContent`
    const body = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: buildContents(messages),
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    }
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: handle.signal,
    })

    if (!response.ok) {
      const detail = await safeErrorDetail(response)
      throw httpError(response.status, detail)
    }

    const payload: unknown = await response.json()
    if (!isRecord(payload)) {
      throw new GeminiError(
        'invalid-response',
        'Gemini returned an unexpected response. Please try again.',
      )
    }

    const promptFeedback = isRecord(payload.promptFeedback)
      ? payload.promptFeedback
      : null
    const blockReason =
      promptFeedback && typeof promptFeedback.blockReason === 'string'
        ? promptFeedback.blockReason
        : ''

    const candidates = Array.isArray(payload.candidates) ? payload.candidates : []
    const candidate = candidates[0]
    if (isRecord(candidate) && isRecord(candidate.content)) {
      const parts = Array.isArray(candidate.content.parts)
        ? candidate.content.parts
        : []
      const firstPart = parts[0]
      if (isRecord(firstPart) && typeof firstPart.text === 'string') {
        const text = firstPart.text.trim()
        if (text) {
          setModelStatus(modelId, 'available', 'Last chat request succeeded.')
          return text
        }
      }
    }

    if (blockReason) {
      throw new GeminiError(
        'blocked',
        `Gemini blocked this prompt (${blockReason}). Rephrase it and try again.`,
      )
    }
    throw new GeminiError(
      'invalid-response',
      'Gemini returned an empty response. Try rephrasing the request.',
    )
  } catch (error) {
    if (error instanceof GeminiError) {
      // Real chat calls also keep the cached model status honest.
      if (error.status === 429) {
        setModelStatus(
          modelId,
          'quota_exceeded',
          'Last chat request was rate-limited (HTTP 429).',
        )
      } else if (error.status === 403 || error.status === 404) {
        setModelStatus(
          modelId,
          'unavailable',
          `Last chat request failed (HTTP ${error.status}).`,
        )
      }
      throw error
    }
    if (handle.didTimeout()) {
      throw new GeminiError(
        'timeout',
        'Gemini did not respond in time. Check your connection and try again.',
      )
    }
    if (signal?.aborted) {
      throw new GeminiError('aborted', 'Request cancelled.')
    }
    if (error instanceof SyntaxError) {
      throw new GeminiError(
        'invalid-response',
        'Gemini returned a response that was not valid JSON. Please try again.',
      )
    }
    throw new GeminiError('offline', OFFLINE_MESSAGE)
  } finally {
    handle.cleanup()
  }
}

/* --------------------------------------------------- Availability ping */

export interface ModelPingResult {
  status: ModelAvailabilityStatus
  detail: string
}

function classifyPingFailure(status: number, detail: string): ModelPingResult {
  const detailText = detail.trim()
  if (status === 429) {
    return {
      status: 'quota_exceeded',
      detail: detailText || 'Rate limit or quota exceeded (HTTP 429).',
    }
  }
  const lower = detailText.toLowerCase()
  const paidOnly =
    /paid|billing|upgrade|subscription|not available in your (?:country|region)|free tier/.test(
      lower,
    )
  if (status === 403 || status === 404 || paidOnly) {
    return {
      status: 'unavailable',
      detail:
        detailText ||
        (paidOnly
          ? 'This model is not available on the current plan (paid-only).'
          : `Model unavailable (HTTP ${status}).`),
    }
  }
  return {
    status: 'error',
    detail: detailText
      ? `HTTP ${status}: ${detailText}`
      : `Model test failed (HTTP ${status}).`,
  }
}

/**
 * Sends a tiny `generateContent` ping ("hi", 1 output token) to verify a model
 * is usable right now. Only called on demand from the "Test availability"
 * button; throws `GeminiError('aborted')` when the caller cancels.
 */
export async function pingGeminiModel(
  model: string,
  signal?: AbortSignal,
): Promise<ModelPingResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'error',
      detail: 'You appear to be offline. Reconnect and try again.',
    }
  }
  const modelId = normalizeModelId(model)
  const handle = withTimeout(PING_TIMEOUT_MS, signal)
  try {
    const url = `${GEMINI_PROXY_BASE}/models/${encodeURIComponent(modelId)}:generateContent`
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
        generationConfig: { maxOutputTokens: 1, temperature: 0 },
      }),
      cache: 'no-store',
      signal: handle.signal,
    })
    if (!response.ok) {
      const detail = await safeErrorDetail(response)
      return classifyPingFailure(response.status, detail)
    }
    // Consume the body so the connection is released cleanly.
    await response.text().catch(() => '')
    return {
      status: 'available',
      detail: 'Replied to a one-token test prompt.',
    }
  } catch {
    if (signal?.aborted) {
      throw new GeminiError('aborted', 'Availability test cancelled.')
    }
    if (handle.didTimeout()) {
      return {
        status: 'error',
        detail: 'Model did not respond in time to the test prompt.',
      }
    }
    return { status: 'error', detail: OFFLINE_MESSAGE }
  } finally {
    handle.cleanup()
  }
}

/* ----------------------------------------------------------- JSON helper */

/**
 * Safely parses a JSON object from a model reply, stripping markdown code
 * fences and any surrounding prose. Returns null when no object can be parsed.
 */
export function parseJsonObjectFromText(
  text: string,
): Record<string, unknown> | null {
  let cleaned = text.trim()
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(cleaned)
  if (fenceMatch?.[1]) cleaned = fenceMatch[1].trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1))
    return isRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

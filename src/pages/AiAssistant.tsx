import {
  Activity,
  Bot,
  CircleAlert,
  ClipboardCopy,
  Copy,
  KeyRound,
  LoaderCircle,
  Plus,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  WandSparkles,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Field, Textarea } from '../components/Form'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from '../components/ui'
import {
  buildAiSystemPrompt,
  buildTripExtractionPrompt,
} from '../lib/aiContext'
import { copyTextToClipboard } from '../lib/clipboard'
import { cx } from '../lib/cx'
import {
  DEFAULT_GEMINI_MODEL,
  GeminiError,
  chatWithGemini,
  checkGeminiStatus,
  filterGeminiModels,
  formatModelCheckedAt,
  formatModelLimits,
  formatModelStatusLabel,
  mergeGeminiModels,
  parseJsonObjectFromText,
  pingGeminiModel,
  setModelStatus,
  updateAiSettings,
  useAiSettings,
  useModelStatuses,
  type GeminiConnectionState,
  type GeminiModel,
  type ModelAvailabilityStatus,
  type ModelStatusEntry,
} from '../lib/gemini'
import { useAppData } from '../lib/store'
import type { Tone } from '../types'
import type { TripPrefill } from '../components/TripFormModal'

type ConnectionState = 'checking' | GeminiConnectionState

const CONNECTION_META: Record<
  ConnectionState,
  { label: string; tone: Tone; icon: LucideIcon }
> = {
  checking: { label: 'Checking…', tone: 'blue', icon: LoaderCircle },
  connected: { label: 'Connected', tone: 'green', icon: Wifi },
  'missing-key': { label: 'Missing API key', tone: 'amber', icon: KeyRound },
  offline: { label: 'Offline', tone: 'red', icon: WifiOff },
}

const QUICK_ACTIONS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: 'Daily ops briefing',
    prompt:
      "Give me a concise daily operations briefing for today using only the snapshot: today's trip status counts, overdue trips, open incidents, and the most urgent document or maintenance alerts. End with the top three priorities for the dispatcher.",
  },
  {
    label: 'Overdue & risk check',
    prompt:
      'List every overdue trip, overdue or due-soon maintenance item, expiring or expired document, and unresolved incident in the snapshot. Rank them by urgency and suggest a practical next action for each.',
  },
  {
    label: 'Polish handover summary',
    prompt:
      'Rewrite the recent handover notes into a clean, concise shift handover summary for the next dispatcher. Keep every fact, trip ID, plate, name, time and amount exactly as it appears in the snapshot, and do not add anything that is not in the snapshot.',
  },
  {
    label: 'Cost & fuel insights',
    prompt:
      "Summarise this month's fuel and expense costs per vehicle from the snapshot, highlight the highest-cost vehicles and any notable fuel consumption figures, and suggest practical cost checks the team can do.",
  },
]

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

interface ExtractedTrip {
  from: string
  to: string
  date: string
  time: string
  endTime: string
  driverName: string
  vehiclePlate: string
  notes: string
  confidence: string
  matchedDriverId: string
  matchedVehicleId: string
  matchedSiteId: string
}

let messageCounter = 0

function nextMessageId(): string {
  messageCounter += 1
  return `ai-msg-${Date.now().toString(36)}-${messageCounter}`
}

const MODEL_STATUS_TONE: Record<ModelAvailabilityStatus, Tone> = {
  available: 'green',
  quota_exceeded: 'amber',
  unavailable: 'red',
  error: 'slate',
}

const GEMINI_RATE_LIMIT_URL = 'https://aistudio.google.com/rate-limit'

function buildModelOptionLabel(
  model: GeminiModel,
  status: ModelStatusEntry | undefined,
): string {
  const parts = [model.label]
  const limits = formatModelLimits(model)
  if (limits) parts.push(limits)
  if (status) parts.push(formatModelStatusLabel(status.status))
  return parts.join(' · ')
}

/** Resolves after `ms`, or immediately when the signal is aborted. */
function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    let timer = 0
    const onAbort = () => {
      window.clearTimeout(timer)
      resolve()
    }
    timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export function AiAssistant({
  onOpenNewTrip,
}: {
  onOpenNewTrip: (prefill: TripPrefill) => void
}) {
  const data = useAppData()
  const settings = useAiSettings()
  const statuses = useModelStatuses()

  const [connection, setConnection] = useState<{
    state: ConnectionState
    message: string
  }>({
    state: 'checking',
    message: 'Checking Gemini connection…',
  })
  const [models, setModels] = useState<GeminiModel[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [copyNotice, setCopyNotice] = useState<string | null>(null)
  const [extractInput, setExtractInput] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)
  const [extracted, setExtracted] = useState<ExtractedTrip | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [hideUnavailable, setHideUnavailable] = useState(true)
  const [testingModels, setTestingModels] = useState(false)
  const [testProgress, setTestProgress] = useState<string | null>(null)
  const [testError, setTestError] = useState<string | null>(null)

  const statusAbortRef = useRef<AbortController | null>(null)
  const chatAbortRef = useRef<AbortController | null>(null)
  const extractAbortRef = useRef<AbortController | null>(null)
  const testAbortRef = useRef<AbortController | null>(null)

  const checkConnection = useCallback(async () => {
    statusAbortRef.current?.abort()
    const controller = new AbortController()
    statusAbortRef.current = controller
    // Defer state updates to a microtask so the mount effect only starts the
    // request and never triggers synchronous cascading renders.
    await Promise.resolve()
    if (controller.signal.aborted) return
    setRefreshing(true)
    setConnection({
      state: 'checking',
      message: 'Checking Gemini connection…',
    })
    try {
      const result = await checkGeminiStatus(controller.signal)
      if (controller.signal.aborted) return
      setConnection({ state: result.state, message: result.message })
      setModels(result.models)
    } catch (error) {
      if (controller.signal.aborted) return
      setConnection({
        state: 'offline',
        message:
          error instanceof Error
            ? error.message
            : 'Could not reach the Gemini proxy.',
      })
      setModels([])
    } finally {
      if (statusAbortRef.current === controller) {
        statusAbortRef.current = null
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    // Kick off the first connection check from a timer so the effect itself
    // does not trigger a synchronous render cascade on mount.
    const timer = window.setTimeout(() => {
      void checkConnection()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      statusAbortRef.current?.abort()
      chatAbortRef.current?.abort()
      extractAbortRef.current?.abort()
      testAbortRef.current?.abort()
    }
  }, [checkConnection])

  useEffect(() => {
    const handleOffline = () => {
      setConnection({
        state: 'offline',
        message: 'You are offline. Reconnect to the internet to use the AI assistant.',
      })
    }
    const handleOnline = () => {
      void checkConnection()
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [checkConnection])

  useEffect(() => {
    if (!copyNotice) return
    const timer = window.setTimeout(() => setCopyNotice(null), 2600)
    return () => window.clearTimeout(timer)
  }, [copyNotice])

  const mergedModels = useMemo(() => mergeGeminiModels(models), [models])
  const testableModels = useMemo(
    () =>
      filterGeminiModels(mergedModels, {
        showPreview,
        hideUnavailable: false,
        statuses,
      }),
    [mergedModels, showPreview, statuses],
  )
  const visibleModels = useMemo(
    () =>
      filterGeminiModels(mergedModels, {
        showPreview,
        hideUnavailable,
        statuses,
      }),
    [mergedModels, showPreview, hideUnavailable, statuses],
  )
  const selectedModel = useMemo(
    () =>
      mergedModels.find((model) => model.id === settings.model) ?? null,
    [mergedModels, settings.model],
  )
  const optionModels = useMemo(() => {
    if (
      !selectedModel ||
      visibleModels.some((model) => model.id === selectedModel.id)
    ) {
      return visibleModels
    }
    // Keep the currently selected model visible even if a filter would hide
    // it, so the selector never shows a stale value.
    return [selectedModel, ...visibleModels]
  }, [visibleModels, selectedModel])
  const selectedStatus = statuses[settings.model]
  const hasTestResults = Object.keys(statuses).length > 0

  const applyGeminiError = (
    error: unknown,
    setError: (message: string) => void,
  ) => {
    if (error instanceof GeminiError) {
      if (error.kind === 'aborted') return
      setError(error.message)
      if (error.kind === 'missing-key') {
        setConnection({ state: 'missing-key', message: error.message })
      } else if (error.kind === 'offline') {
        setConnection((previous) =>
          previous.state === 'missing-key'
            ? previous
            : { state: 'offline', message: error.message },
        )
      }
      return
    }
    setError(
      error instanceof Error
        ? error.message
        : 'The Gemini request failed. Please try again.',
    )
  }

  const cancelAvailabilityTest = () => {
    testAbortRef.current?.abort()
    testAbortRef.current = null
    setTestingModels(false)
    setTestProgress(null)
  }

  const runAvailabilityTest = async () => {
    if (testingModels) return
    if (connection.state !== 'connected') {
      setTestError(
        'Connect to Gemini first (Refresh models), then test model availability.',
      )
      return
    }
    const targets = testableModels
    if (targets.length === 0) return
    const controller = new AbortController()
    testAbortRef.current = controller
    setTestingModels(true)
    setTestError(null)
    setTestProgress(`Testing 0/${targets.length}…`)
    try {
      for (let index = 0; index < targets.length; index += 1) {
        if (controller.signal.aborted) break
        const target = targets[index]
        if (!target) continue
        setTestProgress(`Testing ${index + 1}/${targets.length}: ${target.id}…`)
        try {
          const result = await pingGeminiModel(target.id, controller.signal)
          if (controller.signal.aborted) break
          setModelStatus(target.id, result.status, result.detail)
        } catch (error) {
          if (controller.signal.aborted) break
          setModelStatus(
            target.id,
            'error',
            error instanceof Error
              ? error.message
              : 'Availability test failed.',
          )
        }
        // Respectful pause between pings so one click never bursts quota.
        if (index < targets.length - 1) {
          await waitFor(300, controller.signal)
        }
      }
    } finally {
      if (testAbortRef.current === controller) {
        testAbortRef.current = null
        setTestingModels(false)
        setTestProgress(null)
      }
    }
  }

  const sendMessage = async (rawText: string, clearInput = false) => {
    const text = rawText.trim()
    if (!text || sending) return
    if (!settings.enabled) {
      setChatError(
        'The AI assistant is turned off. Enable it above to send prompts to Gemini.',
      )
      return
    }
    const userMessage: ChatMessage = {
      id: nextMessageId(),
      role: 'user',
      content: text,
    }
    const history = [...messages, userMessage]
    setMessages(history)
    if (clearInput) setInput('')
    setChatError(null)
    setSending(true)
    const controller = new AbortController()
    chatAbortRef.current = controller
    try {
      const systemPrompt = buildAiSystemPrompt(data)
      const reply = await chatWithGemini(
        settings.model,
        systemPrompt,
        history.map((message) => ({
          role: message.role,
          content: message.content,
        })),
        controller.signal,
      )
      if (controller.signal.aborted) return
      setMessages((previous) => [
        ...previous,
        { id: nextMessageId(), role: 'assistant', content: reply },
      ])
    } catch (error) {
      if (controller.signal.aborted) return
      applyGeminiError(error, setChatError)
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null
        setSending(false)
      }
    }
  }

  const stopGeneration = () => {
    chatAbortRef.current?.abort()
    chatAbortRef.current = null
    setSending(false)
  }

  const clearChat = () => {
    chatAbortRef.current?.abort()
    chatAbortRef.current = null
    setSending(false)
    setMessages([])
    setChatError(null)
    setCopyNotice(null)
  }

  const latestAssistant = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index]
      if (message?.role === 'assistant') return message
    }
    return null
  }, [messages])

  const copyResponse = async (content: string) => {
    if (!content.trim()) return
    const copied = await copyTextToClipboard(content)
    setCopyNotice(
      copied
        ? 'Response copied to clipboard.'
        : 'Could not copy automatically — select the response text and copy it manually.',
    )
  }

  const cancelExtract = () => {
    extractAbortRef.current?.abort()
    extractAbortRef.current = null
    setExtracting(false)
  }

  const handleExtract = async () => {
    const message = extractInput.trim()
    if (!message || extracting) return
    if (!settings.enabled) {
      setExtractError(
        'The AI assistant is turned off. Enable it above to extract trip details.',
      )
      return
    }
    setExtracting(true)
    setExtractError(null)
    setExtracted(null)
    const controller = new AbortController()
    extractAbortRef.current = controller
    try {
      const systemPrompt = buildTripExtractionPrompt(data)
      const reply = await chatWithGemini(
        settings.model,
        systemPrompt,
        [{ role: 'user', content: message }],
        controller.signal,
      )
      if (controller.signal.aborted) return
      const parsed = parseJsonObjectFromText(reply)
      if (!parsed) {
        setExtractError(
          'Gemini did not return a valid JSON object. Try again or rephrase the message.',
        )
        return
      }
      const read = (key: string): string => {
        const value = parsed[key]
        return typeof value === 'string' ? value.trim() : ''
      }
      const driverName = read('driverName')
      const vehiclePlate = read('vehiclePlate')
      const to = read('to')
      const matchedDriver = driverName
        ? data.drivers.find(
            (driver) =>
              driver.name.toLowerCase() === driverName.toLowerCase(),
          )
        : undefined
      const matchedVehicle = vehiclePlate
        ? data.vehicles.find(
            (vehicle) =>
              vehicle.plate.toLowerCase() === vehiclePlate.toLowerCase(),
          )
        : undefined
      const matchedSite = to
        ? data.sites.find(
            (site) => site.name.toLowerCase() === to.toLowerCase(),
          )
        : undefined
      setExtracted({
        from: read('from'),
        to,
        date: read('date'),
        time: read('time'),
        endTime: read('endTime'),
        driverName,
        vehiclePlate,
        notes: read('notes'),
        confidence: read('confidence'),
        matchedDriverId: matchedDriver?.id ?? '',
        matchedVehicleId: matchedVehicle?.id ?? '',
        matchedSiteId: matchedSite?.id ?? '',
      })
    } catch (error) {
      if (controller.signal.aborted) return
      applyGeminiError(error, setExtractError)
    } finally {
      if (extractAbortRef.current === controller) {
        extractAbortRef.current = null
        setExtracting(false)
      }
    }
  }

  const handleOpenExtracted = () => {
    if (!extracted) return
    const extras: string[] = []
    if (extracted.driverName && !extracted.matchedDriverId) {
      extras.push(`Driver mentioned: ${extracted.driverName}`)
    }
    if (extracted.vehiclePlate && !extracted.matchedVehicleId) {
      extras.push(`Vehicle mentioned: ${extracted.vehiclePlate}`)
    }
    const notes =
      extras.length > 0
        ? [extracted.notes.trim(), extras.join('\n')]
            .filter(Boolean)
            .join('\n')
        : extracted.notes.trim()
    onOpenNewTrip({
      date: extracted.date,
      time: extracted.time,
      endTime: extracted.endTime,
      from: extracted.from,
      to: extracted.to,
      driverId: extracted.matchedDriverId || undefined,
      vehicleId: extracted.matchedVehicleId || undefined,
      siteId: extracted.matchedSiteId || undefined,
      notes,
    })
  }

  const statusMeta = CONNECTION_META[connection.state]
  const StatusIcon = statusMeta.icon
  const canSend = settings.enabled && !sending && input.trim().length > 0

  return (
    <>
      <PageHeader
        title="AI Assistant"
        description="Optional Google Gemini helper grounded in live Transport Assistant data — briefings, risk checks, handover polish and trip extraction."
      />

      <div
        role="note"
        className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900"
      >
        <ShieldAlert
          className="mt-0.5 size-4 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <p>
          Uses Google Gemini API — prompts are sent to Google&apos;s servers. Do
          not paste confidential secrets.
        </p>
      </div>

      {/* ------------------------------------------------ Connection & model */}
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <Field
                label="Model"
                htmlFor="ai-model"
                className="min-w-0 sm:w-80"
              >
                <select
                  id="ai-model"
                  value={settings.model}
                  onChange={(event) =>
                    updateAiSettings({ model: event.target.value })
                  }
                  disabled={sending || extracting || testingModels}
                  className="h-10 w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs transition-colors hover:border-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {optionModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {buildModelOptionLabel(model, statuses[model.id])}
                    </option>
                  ))}
                </select>
              </Field>
              <label className="flex h-10 cursor-pointer items-center gap-2 text-sm font-medium whitespace-nowrap text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(event) =>
                    updateAiSettings({ enabled: event.target.checked })
                  }
                  className="size-4 rounded accent-brand-600"
                />
                Enable AI assistant
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {selectedModel && formatModelLimits(selectedModel) && (
                <Badge tone="slate">{formatModelLimits(selectedModel)}</Badge>
              )}
              {selectedStatus && (
                <Badge tone={MODEL_STATUS_TONE[selectedStatus.status]}>
                  {formatModelStatusLabel(selectedStatus.status)}
                </Badge>
              )}
              {selectedStatus && (
                <span className="text-[11px] text-slate-400">
                  Checked {formatModelCheckedAt(selectedStatus.checkedAt)}
                </span>
              )}
              <a
                href={GEMINI_RATE_LIMIT_URL}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-brand-600 underline decoration-brand-300 underline-offset-2 transition-colors hover:text-brand-700"
              >
                View live RPM/RPD limits
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showPreview}
                  disabled={testingModels}
                  onChange={(event) => setShowPreview(event.target.checked)}
                  className="size-3.5 rounded accent-brand-600"
                />
                Show preview models
              </label>
              <label
                className={cx(
                  'inline-flex items-center gap-1.5',
                  hasTestResults && !testingModels
                    ? 'cursor-pointer'
                    : 'cursor-default text-slate-400',
                )}
              >
                <input
                  type="checkbox"
                  checked={hideUnavailable}
                  disabled={!hasTestResults || testingModels}
                  onChange={(event) =>
                    setHideUnavailable(event.target.checked)
                  }
                  className="size-3.5 rounded accent-brand-600"
                />
                Hide unavailable
              </label>
            </div>

            {selectedStatus?.detail && (
              <p className="text-[11px] leading-relaxed text-slate-500">
                {selectedStatus.detail}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Badge tone={statusMeta.tone} dot>
              <StatusIcon
                className={cx(
                  'size-3.5',
                  connection.state === 'checking' && 'animate-spin',
                )}
                aria-hidden="true"
              />
              {statusMeta.label}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void checkConnection()}
              disabled={refreshing || testingModels}
            >
              <RefreshCw
                className={cx('size-4', refreshing && 'animate-spin')}
                aria-hidden="true"
              />
              Refresh models
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void runAvailabilityTest()}
              disabled={
                testingModels ||
                refreshing ||
                connection.state !== 'connected' ||
                testableModels.length === 0
              }
              title={
                connection.state !== 'connected'
                  ? 'Connect to Gemini first (Refresh models)'
                  : 'Sends one tiny test prompt per listed model (sequential)'
              }
            >
              {testingModels ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Activity className="size-4" aria-hidden="true" />
              )}
              {testingModels ? 'Testing…' : 'Test availability'}
            </Button>
            {testingModels && (
              <Button variant="ghost" size="sm" onClick={cancelAvailabilityTest}>
                <Square className="size-3.5" aria-hidden="true" />
                Stop
              </Button>
            )}
          </div>
        </div>
        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-xs leading-relaxed text-slate-500"
        >
          {connection.message}
          {settings.model !== DEFAULT_GEMINI_MODEL && settings.enabled && (
            <span className="ml-1 text-slate-400">
              Using {settings.model}.
            </span>
          )}
        </p>
        {testProgress && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"
          >
            <LoaderCircle
              className="size-3.5 animate-spin"
              aria-hidden="true"
            />
            {testProgress}
          </p>
        )}
        {testError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-red-800"
          >
            <CircleAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="min-w-0 text-xs leading-relaxed break-words">
              {testError}
            </p>
          </div>
        )}
      </Card>

      {/* ------------------------------------------------------ Quick actions */}
      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <WandSparkles className="size-4 text-brand-600" aria-hidden="true" />
            Quick actions
          </h2>
          {QUICK_ACTIONS.map((action) => (
            <Button
              key={action.label}
              variant="soft"
              size="sm"
              title={action.prompt}
              disabled={!settings.enabled || sending}
              onClick={() => void sendMessage(action.prompt)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </Card>

      {/* --------------------------------------------------------------- Chat */}
      <Card className="mb-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-base font-bold tracking-tight text-slate-900">
              <Bot className="size-4 text-brand-600" aria-hidden="true" />
              AI chat
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Answers are grounded in a live snapshot of your app data.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!latestAssistant}
              onClick={() =>
                void copyResponse(latestAssistant?.content ?? '')
              }
            >
              <ClipboardCopy className="size-4" aria-hidden="true" />
              Copy response
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={messages.length === 0 && !chatError && !sending}
              onClick={clearChat}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Clear chat
            </Button>
          </div>
        </div>

        <div className="px-4 py-4 sm:px-5">
          {messages.length === 0 && !sending ? (
            <EmptyState
              icon={<Sparkles className="size-5" aria-hidden="true" />}
              title="Ask about today's operations"
              description="Pick a quick action or type a question about trips, incidents, documents, maintenance, fuel or costs. Each reply is generated from the live snapshot."
            />
          ) : (
            <ol aria-label="Chat history" className="space-y-3">
              {messages.map((message) =>
                message.role === 'user' ? (
                  <li key={message.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-white">
                      {message.content}
                    </div>
                  </li>
                ) : (
                  <li key={message.id} className="flex justify-start">
                    <div className="min-w-0 max-w-[94%] rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          <Sparkles
                            className="size-3.5 text-brand-600"
                            aria-hidden="true"
                          />
                          Gemini
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyResponse(message.content)}
                          aria-label="Copy this response"
                          title="Copy this response"
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-white hover:text-slate-900"
                        >
                          <Copy className="size-3" aria-hidden="true" />
                          Copy
                        </button>
                      </div>
                      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-800">
                        {message.content}
                      </p>
                    </div>
                  </li>
                ),
              )}
              {sending && (
                <li className="flex justify-start">
                  <div
                    role="status"
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-500"
                  >
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Gemini is thinking…
                  </div>
                </li>
              )}
            </ol>
          )}

          {chatError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-red-800"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="min-w-0 text-xs leading-relaxed break-words">
                {chatError}
              </p>
            </div>
          )}

          {copyNotice && (
            <p
              role="status"
              className="mt-3 text-xs font-medium text-slate-600"
            >
              {copyNotice}
            </p>
          )}
        </div>

        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void sendMessage(input, true)
          }}
          className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Message</span>
              <Textarea
                id="ai-chat-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault()
                    void sendMessage(input, true)
                  }
                }}
                rows={2}
                disabled={sending || !settings.enabled}
                placeholder={
                  settings.enabled
                    ? "Ask about today's trips, risks, costs… (Enter to send, Shift+Enter for a new line)"
                    : 'Enable the AI assistant to send messages.'
                }
              />
            </label>
            <div className="flex shrink-0 items-center justify-end gap-2">
              {sending ? (
                <Button variant="secondary" onClick={stopGeneration}>
                  <Square className="size-4" aria-hidden="true" />
                  Stop
                </Button>
              ) : (
                <Button type="submit" disabled={!canSend}>
                  <Send className="size-4" aria-hidden="true" />
                  Send
                </Button>
              )}
            </div>
          </div>
        </form>
      </Card>

      {/* --------------------------------------------------- Trip extraction */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ReceiptText className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Extract trip from message
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Paste a messy WhatsApp or email dispatch message, extract the trip
              details, review the preview and open them in the New Trip form.
              Nothing is saved automatically.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <Field
            label="Dispatch message"
            htmlFor="ai-extract-input"
            hint="Example: “Pickup tomorrow 7:30 from Central Station to Airport Terminal 2, driver Maya Chen, bus NL-101, 12 passengers.”"
          >
            <Textarea
              id="ai-extract-input"
              value={extractInput}
              onChange={(event) => {
                setExtractInput(event.target.value)
                setExtracted(null)
                setExtractError(null)
              }}
              rows={4}
              disabled={extracting || !settings.enabled}
              placeholder="Paste the dispatch message here…"
            />
          </Field>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => void handleExtract()}
              disabled={!extractInput.trim() || extracting || !settings.enabled}
            >
              {extracting ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <WandSparkles className="size-4" aria-hidden="true" />
              )}
              {extracting ? 'Extracting…' : 'Extract trip details'}
            </Button>
            {extracting && (
              <Button variant="ghost" size="sm" onClick={cancelExtract}>
                <Square className="size-3.5" aria-hidden="true" />
                Cancel
              </Button>
            )}
            {extracted && (
              <Button onClick={handleOpenExtracted}>
                <Plus className="size-4" aria-hidden="true" />
                Open in New Trip
              </Button>
            )}
          </div>

          {extractError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-red-800"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="min-w-0 text-xs leading-relaxed break-words">
                {extractError}
              </p>
            </div>
          )}

          {extracted && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Preview — review before opening
                </p>
                {extracted.confidence && (
                  <Badge tone="slate">
                    Confidence: {extracted.confidence}
                  </Badge>
                )}
              </div>
              <dl className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <PreviewRow label="Date" value={extracted.date} />
                <PreviewRow
                  label="Time"
                  value={
                    extracted.time
                      ? `${extracted.time}${extracted.endTime ? `–${extracted.endTime}` : ''}`
                      : ''
                  }
                />
                <PreviewRow label="From" value={extracted.from} />
                <PreviewRow label="To" value={extracted.to} />
                <PreviewRow
                  label="Driver"
                  value={extracted.driverName}
                  hint={
                    extracted.driverName
                      ? extracted.matchedDriverId
                        ? 'Matched an existing driver.'
                        : 'No matching driver in the roster — kept in notes; select one manually.'
                      : undefined
                  }
                />
                <PreviewRow
                  label="Vehicle"
                  value={extracted.vehiclePlate}
                  hint={
                    extracted.vehiclePlate
                      ? extracted.matchedVehicleId
                        ? 'Matched an existing vehicle.'
                        : 'No matching plate in the fleet — kept in notes; select one manually.'
                      : undefined
                  }
                />
                {extracted.matchedSiteId && (
                  <PreviewRow
                    label="Saved site"
                    value={extracted.to}
                    hint="Matched a saved site/customer."
                  />
                )}
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Notes
                  </dt>
                  <dd className="mt-0.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-900">
                    {extracted.notes || 'Not specified'}
                  </dd>
                </div>
              </dl>
              {(!extracted.from || !extracted.to) && (
                <p className="mt-3 text-xs font-medium text-amber-700">
                  Some route fields are missing — you can complete them in the
                  New Trip form.
                </p>
              )}
              <p className="mt-3 text-xs text-slate-500">
                Opening in New Trip only pre-fills the form; you still review
                and save it yourself.
              </p>
            </div>
          )}
        </div>
      </Card>
    </>
  )
}

function PreviewRow({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm break-words whitespace-pre-wrap text-slate-900">
        {value || 'Not specified'}
      </dd>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}

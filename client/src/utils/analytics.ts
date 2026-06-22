const SESSION_KEY = "analytics_session_id";
const QUEUE_KEY = "analytics_queue";

let flushTimer: number | null = null;
let cachedUserId: string | null = null;

function randomId(): string {
  return crypto.randomUUID();
}

export function getAnalyticsSessionId(): string {
  let sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = randomId();
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }
  return sessionId;
}

export function setAnalyticsUserId(userId: string | null): void {
  cachedUserId = userId;
}

interface QueuedEvent {
  user_id?: string | null;
  session_id: string;
  event_name: string;
  properties?: Record<string, unknown>;
  path?: string | null;
}

function readQueue(): QueuedEvent[] {
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedEvent[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(events: QueuedEvent[]): void {
  if (events.length === 0) {
    sessionStorage.removeItem(QUEUE_KEY);
    return;
  }
  sessionStorage.setItem(QUEUE_KEY, JSON.stringify(events.slice(-100)));
}

async function flushQueue(): Promise<void> {
  const queue = readQueue();
  if (queue.length === 0) {
    return;
  }

  writeQueue([]);

  try {
    await fetch("/api/v1/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: queue }),
      keepalive: true,
    });
  } catch {
    writeQueue([...queue, ...readQueue()]);
  }
}

function scheduleFlush(): void {
  if (flushTimer) {
    window.clearTimeout(flushTimer);
  }
  flushTimer = window.setTimeout(() => {
    void flushQueue();
  }, 800);
}

export function trackEvent(
  eventName: string,
  properties?: Record<string, unknown>,
  path?: string
): void {
  const event: QueuedEvent = {
    user_id: cachedUserId,
    session_id: getAnalyticsSessionId(),
    event_name: eventName,
    properties,
    path: path ?? window.location.pathname,
  };

  writeQueue([...readQueue(), event]);
  scheduleFlush();
}

export function trackPageView(path: string, properties?: Record<string, unknown>): void {
  trackEvent("page_view", { ...properties, path }, path);
}

export function initAnalyticsLifecycle(): () => void {
  const onUnload = () => {
    void flushQueue();
  };
  window.addEventListener("pagehide", onUnload);
  return () => window.removeEventListener("pagehide", onUnload);
}

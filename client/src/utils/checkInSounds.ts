/** 签到/领钱 Web Audio 音效（无需外部文件） */
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      return null;
    }
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function tone(freq: number, start: number, duration: number, gain = 0.08, type: OscillatorType = "sine") {
  const ctx = getCtx();
  if (!ctx) {
    return;
  }
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export function playCheckInSuccess() {
  const ctx = getCtx();
  if (!ctx) {
    return;
  }
  const t = ctx.currentTime;
  tone(523.25, t, 0.12, 0.1);
  tone(659.25, t + 0.08, 0.12, 0.1);
  tone(783.99, t + 0.16, 0.2, 0.12);
}

export function playCoinRain() {
  const ctx = getCtx();
  if (!ctx) {
    return;
  }
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i += 1) {
    tone(880 + i * 40, t + i * 0.04, 0.08, 0.04, "triangle");
  }
}

export function playTaskClaim() {
  const ctx = getCtx();
  if (!ctx) {
    return;
  }
  const t = ctx.currentTime;
  tone(440, t, 0.1, 0.07);
  tone(554.37, t + 0.06, 0.15, 0.08);
}

export function playWithdrawSuccess() {
  const ctx = getCtx();
  if (!ctx) {
    return;
  }
  const t = ctx.currentTime;
  tone(392, t, 0.15, 0.09);
  tone(523.25, t + 0.1, 0.15, 0.1);
  tone(659.25, t + 0.2, 0.25, 0.11);
  tone(783.99, t + 0.32, 0.35, 0.12);
}

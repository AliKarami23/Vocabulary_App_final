import type { AccentPreference, InterfaceLanguage } from '../core/types';

export type SpeechEnginePreference = 'auto' | 'offline' | 'device';
export type SpeechEngineUsed = 'speech-synthesis' | 'offline-mespeak' | 'unavailable';

export interface PronunciationStatus {
  supported: boolean;
  usedFallbackVoice: boolean;
  engine: SpeechEngineUsed;
  loading?: boolean;
  message?: string;
}

export interface SpeechPlaybackEvent {
  phase: 'loading' | 'playing' | 'ended' | 'failed';
  engine: SpeechEngineUsed;
  transport?: 'webaudio' | 'html-audio' | 'speech-synthesis';
}

export type SpeechEventListener = (event: SpeechPlaybackEvent) => void;

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  voiceURI?: string;
}

export interface ParsedPcmWav {
  channels: number;
  sampleRate: number;
  frameCount: number;
  channelData: Float32Array[];
}

type OfflineTtsEngine = {
  synthAmericanWav: (text: string, speedWpm?: number) => number[] | Uint8Array | null;
};

const ENGINE_PREF_STORAGE_KEY = 'luminalex_speech_engine';
const NATURAL_VOICE_RE =
  /samantha|nicky|aaron|ava|allison|alex|zoe|siri|natural|neural|aria|jenny|guy|enhanced|premium|google us/i;
const NETWORK_VOICE_RE = /\b(network|remote|online)\b|-(network|remote|online)\b/i;
const MAX_WAV_CACHE_ENTRIES = 20;
const MAX_BLOB_URL_CACHE_ENTRIES = 10;
const BLOB_REVOKE_DELAY_MS = 30_000;
const OFFLINE_ENGINE_LOAD_TIMEOUT_MS = 8_000;

/**
 * Valid 0.287s 44.1 kHz mono 32 kbps MPEG-1 Layer III silent audio (1,149 bytes).
 * Playing this via an unmuted <audio loop playsinline> element while Web Audio
 * speaks switches iOS AVAudioSession to the playback category so pronunciation
 * bypasses the physical Ring/Silent switch on all iOS versions (including iOS
 * Chrome/WKWebView and iOS < 16.4 where navigator.audioSession is absent).
 */
export const SILENT_MP3_DATA_URI =
  'data:audio/mpeg;base64,//sQxAADwAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLEKYPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDEU4PAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsR9A8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMSnA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNCDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let gestureUnlockAttached = false;
let visibilityListenerAttached = false;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let webAudioCheckTimer: ReturnType<typeof setTimeout> | null = null;
let unmuteStopTimer: ReturnType<typeof setTimeout> | null = null;
let speechAudioEl: HTMLAudioElement | null = null;
let iosUnmuteEl: HTMLAudioElement | null = null;
let speechAudioElUnlocked = false;
let speechAudioElPriming = false;
let sharedAudioCtx: AudioContext | null = null;
let audioCtxUnlocked = false;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeHtmlAudioSeq = 0;
let meSpeakReadyPromise: Promise<OfflineTtsEngine | null> | null = null;
let speechPlaybackSeq = 0;
let nativeSpeechFailed = false;
let consecutiveSilentTimeouts = 0;
let cachedEnginePref: SpeechEnginePreference | null = null;
const failedVoiceIds = new Set<string>();
const wavCache = new Map<string, Uint8Array>();
const blobUrlCache = new Map<string, string>();

function normalizeLangTag(lang: string | undefined): string {
  return (lang ?? '').trim().toLowerCase().replace(/_/g, '-');
}

function getVoiceId(voice: VoiceLike): string {
  return voice.voiceURI || `${voice.name}::${voice.lang}`;
}

function isLocalVoice(voice: VoiceLike): boolean {
  if (voice.localService === false) return false;
  if (NETWORK_VOICE_RE.test(voice.name) || NETWORK_VOICE_RE.test(voice.voiceURI ?? '')) {
    return false;
  }
  return true;
}

function isUsEnglishLang(lang: string): boolean {
  const norm = normalizeLangTag(lang);
  return norm === 'en-us' || norm.startsWith('en-us-');
}

function isNonGbEnglishLang(lang: string): boolean {
  const norm = normalizeLangTag(lang);
  return (norm === 'en' || norm.startsWith('en-')) && norm !== 'en-gb' && !norm.startsWith('en-gb-');
}

function clampRate(rate: number): number {
  return Math.min(1.4, Math.max(0.65, Number.isFinite(rate) ? rate : 1.0));
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function isIOSBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  );
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isIOSBrowser()) return true;
  const ua = navigator.userAgent || '';
  if (/Android|Mobile|SamsungBrowser|Instagram|FBAN|FBAV|Telegram/i.test(ua)) {
    return true;
  }
  if (
    (navigator.maxTouchPoints ?? 0) > 0 &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return true;
  }
  return false;
}

/**
 * Pure engine resolver.
 * - 'offline' always selects the bundled deterministic meSpeak engine.
 * - 'device' prefers native speechSynthesis when available.
 * - 'auto' selects the bundled offline engine on mobile (where native
 *   speechSynthesis frequently emits onstart/onend silently due to missing
 *   voice packs, OEM TTS engines, or the iPhone hardware mute switch), and
 *   prefers the natural native voice on desktop.
 */
export function resolveSpeechEngine(
  preference: SpeechEnginePreference,
  mobile: boolean,
  hasNativeSpeech: boolean,
  nativeFailed: boolean
): 'speech-synthesis' | 'offline-mespeak' {
  if (preference === 'offline') return 'offline-mespeak';
  if (preference === 'device') {
    return hasNativeSpeech ? 'speech-synthesis' : 'offline-mespeak';
  }
  if (mobile) return 'offline-mespeak';
  return hasNativeSpeech && !nativeFailed ? 'speech-synthesis' : 'offline-mespeak';
}

export function getSpeechEnginePreference(): SpeechEnginePreference {
  if (cachedEnginePref) return cachedEnginePref;
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(ENGINE_PREF_STORAGE_KEY);
    if (raw === 'auto' || raw === 'offline' || raw === 'device') {
      cachedEnginePref = raw;
      return raw;
    }
  } catch {
    // ignore storage errors in restricted browsing modes
  }
  return 'auto';
}

export function setSpeechEnginePreference(pref: SpeechEnginePreference): void {
  cachedEnginePref = pref;
  if (pref === 'device') {
    nativeSpeechFailed = false;
    consecutiveSilentTimeouts = 0;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ENGINE_PREF_STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
}

/**
 * Encodes raw bytes to base64 in fixed chunks so large buffers never overflow
 * the JS argument stack.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const end = Math.min(bytes.length, i + chunkSize);
    let chunk = '';
    for (let j = i; j < end; j += 1) {
      chunk += String.fromCharCode(bytes[j]);
    }
    parts.push(chunk);
  }
  return btoa(parts.join(''));
}

/**
 * Parses an uncompressed 16-bit signed little-endian PCM RIFF/WAVE buffer into
 * normalized Float32 channel arrays so Web Audio can play it synchronously
 * without relying on asynchronous decodeAudioData on mobile WebKit/WebView.
 */
export function parsePcm16Wav(bytes: Uint8Array): ParsedPcmWav | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  const wave =
    bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
  if (!riff || !wave) return null;

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= bytes.byteLength) {
    const id =
      String.fromCharCode(bytes[offset]) +
      String.fromCharCode(bytes[offset + 1]) +
      String.fromCharCode(bytes[offset + 2]) +
      String.fromCharCode(bytes[offset + 3]);
    const size = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (id === 'fmt ' && size >= 16 && bodyStart + 16 <= bytes.byteLength) {
      audioFormat = view.getUint16(bodyStart, true);
      channels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (id === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(size, bytes.byteLength - bodyStart);
      break;
    }
    offset = bodyStart + size + (size % 2);
  }

  if (
    audioFormat !== 1 ||
    bitsPerSample !== 16 ||
    channels < 1 ||
    channels > 2 ||
    sampleRate < 8000 ||
    sampleRate > 96000 ||
    dataOffset < 0
  ) {
    return null;
  }

  const bytesPerFrame = channels * 2;
  const frameCount = Math.floor(dataSize / bytesPerFrame);
  if (frameCount <= 0) return null;

  const channelData: Float32Array[] = [];
  for (let c = 0; c < channels; c += 1) {
    channelData.push(new Float32Array(frameCount));
  }
  for (let i = 0; i < frameCount; i += 1) {
    const framePos = dataOffset + i * bytesPerFrame;
    for (let c = 0; c < channels; c += 1) {
      channelData[c][i] = view.getInt16(framePos + c * 2, true) / 32768;
    }
  }

  return { channels, sampleRate, frameCount, channelData };
}

/**
 * Linearly resamples a mono PCM Float32Array to a target sample rate (used as
 * a safe fallback if a mobile AudioContext rejects 22050 Hz buffers).
 */
export function resamplePcmChannel(
  samples: Float32Array,
  srcRate: number,
  dstRate: number
): Float32Array {
  if (samples.length === 0 || srcRate <= 0 || dstRate <= 0 || srcRate === dstRate) {
    return new Float32Array(samples);
  }
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLen);
  const lastIdx = samples.length - 1;
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * ratio;
    const lo = Math.floor(srcPos);
    const hi = Math.min(lastIdx, lo + 1);
    const frac = srcPos - lo;
    out[i] = samples[lo] + (samples[hi] - samples[lo]) * frac;
  }
  return out;
}

/**
 * Pure voice selector preferring offline/local American English voices over
 * remote/network voices (which can hang silently on mobile or restricted networks).
 */
export function selectAmericanEnglishVoice<T extends VoiceLike>(
  voices: readonly T[],
  isOnline = true,
  excludedIds: ReadonlySet<string> = failedVoiceIds
): T | null {
  if (voices.length === 0) return null;

  const usable = voices.filter((v) => !excludedIds.has(getVoiceId(v)));
  const usVoices = usable.filter((v) => isUsEnglishLang(v.lang));
  const localUs = usVoices.filter(isLocalVoice);
  const remoteUs = isOnline ? usVoices.filter((v) => !isLocalVoice(v)) : [];

  if (localUs.length > 0) {
    return localUs.find((v) => NATURAL_VOICE_RE.test(v.name)) ?? localUs[0];
  }
  if (remoteUs.length > 0) {
    return remoteUs.find((v) => NATURAL_VOICE_RE.test(v.name)) ?? remoteUs[0];
  }

  const nonGbEn = usable.filter((v) => isNonGbEnglishLang(v.lang));
  const localEn = nonGbEn.filter(isLocalVoice);
  if (localEn.length > 0) {
    return localEn.find((v) => NATURAL_VOICE_RE.test(v.name)) ?? localEn[0];
  }
  if (isOnline && nonGbEn.length > 0) {
    return nonGbEn[0];
  }
  return null;
}

function setAudioSessionPlayback(): void {
  if (typeof navigator === 'undefined') return;
  try {
    const nav = navigator as Navigator & { audioSession?: { type?: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore browsers without AudioSession API
  }
}

function attachVoicesListener(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || voicesListenerAttached) return;
  voicesListenerAttached = true;
  const refresh = () => {
    try {
      const next = window.speechSynthesis.getVoices();
      if (next.length > 0) {
        cachedVoices = next;
        nativeSpeechFailed = false;
        consecutiveSilentTimeouts = 0;
      }
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
}

function attachVisibilityListener(): void {
  if (typeof document === 'undefined' || visibilityListenerAttached) return;
  visibilityListenerAttached = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopIosUnmuteChannelNow();
    } else if (sharedAudioCtx && (sharedAudioCtx.state as string) !== 'running') {
      audioCtxUnlocked = false;
    }
  });
}

function getAmericanEnglishVoice(): { voice: SpeechSynthesisVoice | null; totalVoices: number } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, totalVoices: 0 };
  }
  attachVoicesListener();
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      if (cachedVoices.length === 0) {
        nativeSpeechFailed = false;
        consecutiveSilentTimeouts = 0;
      }
      cachedVoices = voices;
    }
  } catch {
    // ignore
  }
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  return {
    voice: selectAmericanEnglishVoice(cachedVoices, online, failedVoiceIds),
    totalVoices: cachedVoices.length,
  };
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getSharedAudioContext(): AudioContext | null {
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    return sharedAudioCtx;
  }
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;
  try {
    const ctx = new AudioCtx();
    audioCtxUnlocked = (ctx.state as string) === 'running';
    ctx.onstatechange = () => {
      if ((ctx.state as string) !== 'running') {
        audioCtxUnlocked = false;
      }
    };
    sharedAudioCtx = ctx;
    return ctx;
  } catch {
    sharedAudioCtx = null;
    return null;
  }
}

function discardSharedAudioContext(): void {
  const ctx = sharedAudioCtx;
  sharedAudioCtx = null;
  audioCtxUnlocked = false;
  if (ctx && ctx.state !== 'closed') {
    try {
      void ctx.close().catch(() => {});
    } catch {
      // ignore
    }
  }
}

function createInlineAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  el.setAttribute('x-webkit-airplay', 'deny');
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  el.muted = false;
  el.volume = 1.0;
  return el;
}

function getSpeechAudioElement(): HTMLAudioElement | null {
  if (!speechAudioEl) {
    speechAudioEl = createInlineAudioElement();
  }
  return speechAudioEl;
}

function getIosUnmuteElement(): HTMLAudioElement | null {
  if (!iosUnmuteEl) {
    const el = createInlineAudioElement();
    if (!el) return null;
    el.loop = true;
    el.src = SILENT_MP3_DATA_URI;
    iosUnmuteEl = el;
  }
  return iosUnmuteEl;
}

function clearUnmuteStopTimer(): void {
  if (unmuteStopTimer) {
    clearTimeout(unmuteStopTimer);
    unmuteStopTimer = null;
  }
}

function startIosUnmuteChannel(maxHoldMs = 4_000): void {
  if (!isIOSBrowser()) return;
  const el = getIosUnmuteElement();
  if (!el) return;
  clearUnmuteStopTimer();
  try {
    if (el.paused) {
      el.muted = false;
      el.volume = 1.0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    }
  } catch {
    // ignore outside user gesture
  }
  scheduleStopIosUnmuteChannel(maxHoldMs);
}

function stopIosUnmuteChannelNow(): void {
  clearUnmuteStopTimer();
  if (iosUnmuteEl && !iosUnmuteEl.paused) {
    try {
      iosUnmuteEl.pause();
    } catch {
      // ignore
    }
  }
}

function scheduleStopIosUnmuteChannel(delayMs = 350): void {
  clearUnmuteStopTimer();
  if (!iosUnmuteEl) return;
  unmuteStopTimer = setTimeout(() => {
    unmuteStopTimer = null;
    if (!activeBufferSource && activeHtmlAudioSeq === 0) {
      stopIosUnmuteChannelNow();
    }
  }, delayMs);
}

function primeSpeechAudioElementOnGesture(): void {
  if (!isMobileBrowser() || speechAudioElUnlocked || speechAudioElPriming) return;
  if (activeHtmlAudioSeq !== 0) return;
  if (getSpeechEnginePreference() === 'device') return;

  const el = getSpeechAudioElement();
  if (!el) return;
  speechAudioElPriming = true;
  const seqAtStart = speechPlaybackSeq;
  try {
    el.src = SILENT_MP3_DATA_URI;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        speechAudioElPriming = false;
        speechAudioElUnlocked = true;
        if (speechPlaybackSeq === seqAtStart && activeHtmlAudioSeq === 0) {
          el.pause();
        }
      }).catch(() => {
        speechAudioElPriming = false;
      });
    } else {
      speechAudioElPriming = false;
      speechAudioElUnlocked = true;
    }
  } catch {
    speechAudioElPriming = false;
  }
}

/**
 * Unlocks Web Audio synchronously inside a user tap. Handles both 'suspended'
 * and iOS 'interrupted' AudioContext states after switching apps or locking.
 */
function unlockSharedAudioContext(emitSilentBuffer: boolean): AudioContext | null {
  setAudioSessionPlayback();
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  try {
    const state = ctx.state as string;
    if (state !== 'running') {
      void ctx.resume().catch(() => {});
    }
    if (emitSilentBuffer && (!audioCtxUnlocked || state !== 'running')) {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      audioCtxUnlocked = true;
    }
  } catch {
    // Ignore autoplay errors outside a user gesture
  }
  return ctx;
}

function attachGestureUnlockListeners(): void {
  if (typeof document === 'undefined' || gestureUnlockAttached) return;
  gestureUnlockAttached = true;
  attachVisibilityListener();
  const onGesture = (event: Event) => {
    const ctxNeedsUnlock = !sharedAudioCtx || (sharedAudioCtx.state as string) !== 'running';
    if (ctxNeedsUnlock) {
      unlockSharedAudioContext(getSpeechEnginePreference() !== 'device');
    }
    // Prime the fallback <audio> element on touchend/click (accepted by iOS Safari).
    if (
      (event.type === 'touchend' || event.type === 'click') &&
      isMobileBrowser() &&
      !speechAudioElUnlocked
    ) {
      primeSpeechAudioElementOnGesture();
    }
  };
  document.addEventListener('touchstart', onGesture, { capture: true, passive: true });
  document.addEventListener('touchend', onGesture, { capture: true, passive: true });
  document.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  document.addEventListener('click', onGesture, { capture: true, passive: true });
  document.addEventListener('keydown', onGesture, { capture: true, passive: true });
}

function getLoadedOfflineTts(): OfflineTtsEngine | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __luminaOfflineTts?: OfflineTtsEngine }).__luminaOfflineTts ?? null;
}

function getBaseUrl(): string {
  // Read import.meta.env.BASE_URL directly so Vite statically replaces it with the subpath (e.g. /Vocabulary_App_final/).
  let raw = '/';
  try {
    raw = import.meta.env.BASE_URL || '/';
  } catch {
    raw = '/';
  }
  return raw.endsWith('/') ? raw : `${raw}/`;
}

function ensureOfflineMeSpeak(): Promise<OfflineTtsEngine | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const loaded = getLoadedOfflineTts();
  if (loaded) return Promise.resolve(loaded);

  if (!meSpeakReadyPromise) {
    meSpeakReadyPromise = new Promise<OfflineTtsEngine | null>((resolve) => {
      const ready = getLoadedOfflineTts();
      if (ready) {
        resolve(ready);
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>('script[data-lumina-tts="en-us"]');
      if (existing) {
        if (existing.dataset.loaded === 'true') {
          resolve(getLoadedOfflineTts());
          return;
        }
        existing.addEventListener('load', () => resolve(getLoadedOfflineTts()), { once: true });
        existing.addEventListener(
          'error',
          () => {
            meSpeakReadyPromise = null;
            resolve(null);
          },
          { once: true }
        );
        return;
      }

      const script = document.createElement('script');
      script.src = `${getBaseUrl()}offline-tts/mespeak-en-us.js`;
      script.async = true;
      script.dataset.luminaTts = 'en-us';
      script.onload = () => {
        script.dataset.loaded = 'true';
        resolve(getLoadedOfflineTts());
      };
      script.onerror = () => {
        meSpeakReadyPromise = null;
        script.remove();
        resolve(null);
      };
      document.head.appendChild(script);
    });
  }
  return meSpeakReadyPromise;
}

function clearWebAudioCheckTimer(): void {
  if (webAudioCheckTimer) {
    clearTimeout(webAudioCheckTimer);
    webAudioCheckTimer = null;
  }
}

function clearWatchdogTimer(): void {
  if (watchdogTimer) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

function stopBufferSourceOnly(): void {
  clearWebAudioCheckTimer();
  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop(0);
      activeBufferSource.disconnect();
    } catch {
      // ignore if already stopped
    }
    activeBufferSource = null;
  }
}

function stopOfflineAudio(keepIosUnmuteAlive = false): void {
  stopBufferSourceOnly();
  if (speechAudioEl && activeHtmlAudioSeq !== 0) {
    activeHtmlAudioSeq = 0;
    try {
      speechAudioEl.onended = null;
      speechAudioEl.onerror = null;
      speechAudioEl.pause();
    } catch {
      // ignore
    }
  }
  if (!keepIosUnmuteAlive) {
    scheduleStopIosUnmuteChannel(150);
  }
}

function pcmWavToAudioBuffer(ctx: AudioContext, bytes: Uint8Array): AudioBuffer | null {
  const parsed = parsePcm16Wav(bytes);
  if (!parsed) return null;

  // Compute gentle peak normalization toward 0.90 (capped at 1.8x) for clear phone speaker volume.
  let peak = 0;
  for (let c = 0; c < parsed.channels; c += 1) {
    const ch = parsed.channelData[c];
    for (let i = 0; i < ch.length; i += 1) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  const gain = peak > 0.02 ? Math.min(1.8, 0.9 / peak) : 1.0;

  const fillBuffer = (targetRate: number, resample: boolean): AudioBuffer | null => {
    try {
      const channelsOut = resample
        ? parsed.channelData.map((ch) => resamplePcmChannel(ch, parsed.sampleRate, targetRate))
        : parsed.channelData;
      const frameCount = channelsOut[0]?.length ?? 0;
      if (frameCount <= 0) return null;
      const audioBuf = ctx.createBuffer(parsed.channels, frameCount, targetRate);
      for (let c = 0; c < parsed.channels; c += 1) {
        const src = channelsOut[c];
        const dst = audioBuf.getChannelData(c);
        if (gain === 1.0) {
          dst.set(src);
        } else {
          for (let i = 0; i < frameCount; i += 1) {
            const v = src[i] * gain;
            dst[i] = v > 1 ? 1 : v < -1 ? -1 : v;
          }
        }
      }
      return audioBuf;
    } catch {
      return null;
    }
  };

  return (
    fillBuffer(parsed.sampleRate, false) ||
    (ctx.sampleRate && ctx.sampleRate !== parsed.sampleRate
      ? fillBuffer(ctx.sampleRate, true)
      : null)
  );
}

function getOrCreateCachedBlobUrl(cacheKey: string, bytes: Uint8Array): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof Blob === 'undefined') {
    return null;
  }
  const existing = blobUrlCache.get(cacheKey);
  if (existing) return existing;
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const url = URL.createObjectURL(new Blob([copy], { type: 'audio/wav' }));
    if (blobUrlCache.size >= MAX_BLOB_URL_CACHE_ENTRIES) {
      const oldestKey = blobUrlCache.keys().next().value;
      if (oldestKey !== undefined) {
        const evictedUrl = blobUrlCache.get(oldestKey);
        blobUrlCache.delete(oldestKey);
        if (evictedUrl) {
          // Delay revocation so an active/pending HTMLAudioElement fetch never hits ERR_FILE_NOT_FOUND.
          setTimeout(() => {
            try {
              URL.revokeObjectURL(evictedUrl);
            } catch {
              // ignore
            }
          }, BLOB_REVOKE_DELAY_MS);
        }
      }
    }
    blobUrlCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

function tryPlayAudioSrc(
  audio: HTMLAudioElement,
  src: string,
  seq: number,
  onEvent?: SpeechEventListener
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    try {
      activeHtmlAudioSeq = seq;
      audio.muted = false;
      audio.volume = 1.0;
      audio.onended = () => {
        if (activeHtmlAudioSeq === seq) {
          activeHtmlAudioSeq = 0;
          scheduleStopIosUnmuteChannel(250);
          onEvent?.({ phase: 'ended', engine: 'offline-mespeak', transport: 'html-audio' });
        }
      };
      audio.onerror = () => {
        if (activeHtmlAudioSeq === seq) {
          activeHtmlAudioSeq = 0;
        }
        finish(false);
      };
      audio.src = src;
      const playPromise = audio.play();
      if (!playPromise || typeof playPromise.then !== 'function') {
        speechAudioElUnlocked = true;
        finish(seq === speechPlaybackSeq);
        return;
      }
      playPromise
        .then(() => {
          speechAudioElUnlocked = true;
          finish(seq === speechPlaybackSeq);
        })
        .catch(() => {
          if (activeHtmlAudioSeq === seq) {
            activeHtmlAudioSeq = 0;
          }
          finish(false);
        });
    } catch {
      if (activeHtmlAudioSeq === seq) {
        activeHtmlAudioSeq = 0;
      }
      finish(false);
    }
  });
}

async function playViaHtmlAudio(
  bytes: Uint8Array,
  seq: number,
  cacheKey: string,
  onEvent?: SpeechEventListener
): Promise<boolean> {
  const audio = getSpeechAudioElement();
  if (!audio || seq !== speechPlaybackSeq) return false;

  // Prefer a cached Blob URL (avoids iOS Safari's data: URI size limit for WAV > ~50 KB).
  const blobUrl = getOrCreateCachedBlobUrl(cacheKey, bytes);
  if (blobUrl) {
    const ok = await tryPlayAudioSrc(audio, blobUrl, seq, onEvent);
    if (ok || seq !== speechPlaybackSeq) return ok;
  }

  // Fallback to inline data: URI in environments restricting blob: media URLs.
  const dataUri = `data:audio/wav;base64,${bytesToBase64(bytes)}`;
  return tryPlayAudioSrc(audio, dataUri, seq, onEvent);
}

function synthesizeWav(
  engine: OfflineTtsEngine,
  cleanText: string,
  rate: number
): { bytes: Uint8Array; cacheKey: string } | null {
  const speedWpm = Math.round(160 * clampRate(rate));
  const cacheKey = `${cleanText.toLowerCase()}|${speedWpm}`;
  const cached = wavCache.get(cacheKey);
  if (cached) return { bytes: cached, cacheKey };

  const raw = engine.synthAmericanWav(cleanText, speedWpm);
  if (!raw) return null;
  const bytes = raw instanceof Uint8Array ? new Uint8Array(raw) : Uint8Array.from(raw);
  if (bytes.byteLength < 44) return null;

  if (wavCache.size >= MAX_WAV_CACHE_ENTRIES) {
    const oldest = wavCache.keys().next().value;
    if (oldest !== undefined) wavCache.delete(oldest);
  }
  wavCache.set(cacheKey, bytes);
  return { bytes, cacheKey };
}

function playWithOfflineEngine(
  engine: OfflineTtsEngine,
  cleanText: string,
  rate: number,
  seq: number,
  fallbackToNativeOnFail: boolean,
  onEvent?: SpeechEventListener
): void {
  if (seq !== speechPlaybackSeq) return;
  try {
    const synthResult = synthesizeWav(engine, cleanText, rate);
    if (!synthResult) {
      if (fallbackToNativeOnFail) {
        speakWithNativeSynthesis(cleanText, rate, seq, false, onEvent);
      } else {
        onEvent?.({ phase: 'failed', engine: 'unavailable' });
      }
      return;
    }
    const { bytes, cacheKey } = synthResult;
    stopOfflineAudio(true);
    setAudioSessionPlayback();

    const triggerHtmlFallback = () => {
      if (seq !== speechPlaybackSeq) return;
      void playViaHtmlAudio(bytes, seq, cacheKey, onEvent).then((ok) => {
        if (seq !== speechPlaybackSeq) return;
        if (ok) {
          onEvent?.({ phase: 'playing', engine: 'offline-mespeak', transport: 'html-audio' });
        } else if (fallbackToNativeOnFail) {
          scheduleStopIosUnmuteChannel(100);
          speakWithNativeSynthesis(cleanText, rate, seq, false, onEvent);
        } else {
          scheduleStopIosUnmuteChannel(100);
          onEvent?.({ phase: 'failed', engine: 'unavailable' });
        }
      });
    };

    const ctx = getSharedAudioContext();
    if (!ctx) {
      triggerHtmlFallback();
      return;
    }

    if ((ctx.state as string) !== 'running') {
      void ctx.resume().catch(() => {});
    }

    const audioBuf = pcmWavToAudioBuffer(ctx, bytes);
    if (!audioBuf) {
      triggerHtmlFallback();
      return;
    }

    const durationMs = Math.max(250, Math.round(audioBuf.duration * 1000));
    startIosUnmuteChannel(durationMs + 1_200);

    try {
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ctx.destination);
      activeBufferSource = src;
      const startClock = ctx.currentTime;
      let ended = false;
      let reportedPlaying = false;

      const reportPlayingOnce = () => {
        if (reportedPlaying || seq !== speechPlaybackSeq) return;
        reportedPlaying = true;
        onEvent?.({ phase: 'playing', engine: 'offline-mespeak', transport: 'webaudio' });
      };

      src.onended = () => {
        ended = true;
        clearWebAudioCheckTimer();
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        if (activeBufferSource === src) {
          activeBufferSource = null;
        }
        if (seq === speechPlaybackSeq) {
          reportPlayingOnce();
          scheduleStopIosUnmuteChannel(350);
          onEvent?.({ phase: 'ended', engine: 'offline-mespeak', transport: 'webaudio' });
        }
      };

      // Start synchronously inside the tap stack for maximum iOS/Android reliability.
      src.start(0);

      // Verify after a short window that AudioContext is running AND its clock advances
      // (catches blocked resume AND the iOS WebKit post-call frozen-currentTime bug).
      const checkDelayMs = Math.min(280, Math.max(120, Math.round(durationMs * 0.6)));
      webAudioCheckTimer = setTimeout(() => {
        webAudioCheckTimer = null;
        if (ended || seq !== speechPlaybackSeq) return;
        const state = ctx.state as string;
        const clockAdvanced = ctx.currentTime > startClock + 0.005;
        if (state === 'running' && clockAdvanced) {
          reportPlayingOnce();
          return;
        }
        stopBufferSourceOnly();
        if (state === 'running' && !clockAdvanced) {
          discardSharedAudioContext();
        }
        triggerHtmlFallback();
      }, checkDelayMs);
    } catch {
      stopBufferSourceOnly();
      triggerHtmlFallback();
    }
  } catch {
    if (fallbackToNativeOnFail) {
      speakWithNativeSynthesis(cleanText, rate, seq, false, onEvent);
    } else {
      onEvent?.({ phase: 'failed', engine: 'unavailable' });
    }
  }
}

function playWithOfflineMeSpeak(
  cleanText: string,
  rate: number,
  seq: number,
  fallbackToNativeOnFail: boolean,
  onEvent?: SpeechEventListener
): boolean {
  const syncEngine = getLoadedOfflineTts();
  if (syncEngine) {
    playWithOfflineEngine(syncEngine, cleanText, rate, seq, fallbackToNativeOnFail, onEvent);
    return false;
  }

  // Unlock audio channels synchronously during the tap while the 1.89 MB engine loads.
  unlockSharedAudioContext(true);
  startIosUnmuteChannel(OFFLINE_ENGINE_LOAD_TIMEOUT_MS + 1_500);
  onEvent?.({ phase: 'loading', engine: 'offline-mespeak' });

  void Promise.race<OfflineTtsEngine | null>([
    ensureOfflineMeSpeak(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), OFFLINE_ENGINE_LOAD_TIMEOUT_MS)),
  ]).then((engine) => {
    if (seq !== speechPlaybackSeq) return;
    if (engine) {
      playWithOfflineEngine(engine, cleanText, rate, seq, fallbackToNativeOnFail, onEvent);
    } else if (fallbackToNativeOnFail) {
      scheduleStopIosUnmuteChannel(100);
      speakWithNativeSynthesis(cleanText, rate, seq, false, onEvent);
    } else {
      scheduleStopIosUnmuteChannel(100);
      onEvent?.({ phase: 'failed', engine: 'unavailable' });
    }
  });
  return true;
}

function speakWithNativeSynthesis(
  cleanText: string,
  rate: number,
  currentSeq: number,
  allowOfflineFallback: boolean,
  onEvent?: SpeechEventListener
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    if (allowOfflineFallback) {
      playWithOfflineMeSpeak(cleanText, rate, currentSeq, false, onEvent);
    } else {
      onEvent?.({ phase: 'failed', engine: 'unavailable' });
    }
    return false;
  }

  const { voice: usVoice, totalVoices } = getAmericanEnglishVoice();

  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    activeUtterance = utterance;
    utterance.lang = 'en-US';
    if (usVoice) {
      utterance.voice = usVoice;
    }
    utterance.rate = clampRate(rate);
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    let started = false;
    let fallbackTriggered = false;
    let startedAt = 0;
    const spokenAt = nowMs();

    const triggerFallback = (markNativeBroken: boolean, excludeVoice = false) => {
      if (fallbackTriggered || currentSeq !== speechPlaybackSeq) return;
      fallbackTriggered = true;
      clearWatchdogTimer();
      if (activeUtterance === utterance) activeUtterance = null;
      if (usVoice && (excludeVoice || !isLocalVoice(usVoice))) {
        failedVoiceIds.add(getVoiceId(usVoice));
      }
      if (markNativeBroken) {
        nativeSpeechFailed = true;
      }
      try {
        synth.cancel();
      } catch {
        // ignore
      }
      if (allowOfflineFallback) {
        playWithOfflineMeSpeak(cleanText, rate, currentSeq, false, onEvent);
      } else {
        onEvent?.({ phase: 'failed', engine: 'unavailable' });
      }
    };

    utterance.onstart = () => {
      if (currentSeq !== speechPlaybackSeq) return;
      started = true;
      startedAt = nowMs();
      nativeSpeechFailed = false;
      consecutiveSilentTimeouts = 0;
      clearWatchdogTimer();
      onEvent?.({ phase: 'playing', engine: 'speech-synthesis', transport: 'speech-synthesis' });
    };
    utterance.onend = () => {
      if (activeUtterance === utterance) activeUtterance = null;
      clearWatchdogTimer();
      if (currentSeq !== speechPlaybackSeq || fallbackTriggered) return;
      const elapsed = started ? nowMs() - startedAt : nowMs() - spokenAt;
      // Detect WebKit/mobile instant silent drops (finishing a real word in < 40 ms).
      if (cleanText.length >= 3 && elapsed < 40) {
        consecutiveSilentTimeouts += 1;
        const disableNative =
          (consecutiveSilentTimeouts >= 2 && totalVoices === 0) ||
          consecutiveSilentTimeouts >= 3;
        triggerFallback(disableNative, consecutiveSilentTimeouts >= 2);
        return;
      }
      started = true;
      consecutiveSilentTimeouts = 0;
      onEvent?.({ phase: 'ended', engine: 'speech-synthesis', transport: 'speech-synthesis' });
    };
    utterance.onerror = (event) => {
      const code = event?.error;
      if (code === 'canceled' || code === 'interrupted') {
        if (activeUtterance === utterance) activeUtterance = null;
        clearWatchdogTimer();
        return;
      }
      if (started) return;
      const voiceBroken =
        code === 'synthesis-unavailable' ||
        code === 'synthesis-failed' ||
        code === 'language-unavailable' ||
        code === 'voice-unavailable' ||
        code === 'network';
      const permanentlyUnavailable =
        !usVoice &&
        (code === 'synthesis-unavailable' ||
          code === 'language-unavailable' ||
          code === 'voice-unavailable');
      triggerFallback(permanentlyUnavailable, voiceBroken);
    };

    // Call speak() synchronously inside the tap handler to preserve user activation.
    synth.speak(utterance);

    const mobile = isMobileBrowser();
    const ios = isIOSBrowser();
    const initialTimeoutMs = usVoice ? (isLocalVoice(usVoice) ? 1100 : 1200) : mobile ? 850 : 600;

    const checkStarted = (allowIosGrace: boolean) => {
      if (started || fallbackTriggered || currentSeq !== speechPlaybackSeq) return;
      if (ios && allowIosGrace && synth.speaking && !synth.paused) {
        watchdogTimer = setTimeout(() => checkStarted(false), 600);
        return;
      }
      const noVoicesNow = totalVoices === 0 && (synth.getVoices?.().length ?? 0) === 0;
      consecutiveSilentTimeouts += 1;
      const shouldDisableNative =
        (noVoicesNow && (!mobile || consecutiveSilentTimeouts >= 2)) ||
        (mobile && consecutiveSilentTimeouts >= 3);
      triggerFallback(shouldDisableNative, consecutiveSilentTimeouts >= 2);
    };

    watchdogTimer = setTimeout(() => checkStarted(true), initialTimeoutMs);
    return true;
  } catch {
    if (allowOfflineFallback) {
      playWithOfflineMeSpeak(cleanText, rate, currentSeq, false, onEvent);
    } else {
      onEvent?.({ phase: 'failed', engine: 'unavailable' });
    }
    return false;
  }
}

export function preloadOfflinePronunciation(): void {
  if (typeof window === 'undefined') return;
  attachVoicesListener();
  attachGestureUnlockListeners();
  void ensureOfflineMeSpeak();
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    (('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') ||
      typeof Audio !== 'undefined' ||
      getAudioContextConstructor() !== null)
  );
}

/**
 * Pronounces an English word or phrase in American English (en-US).
 * On mobile (in 'auto' mode), plays synchronously via the bundled offline
 * meSpeak engine over Web Audio API + an iOS silent-switch MP3 unmute channel
 * (with frozen-clock detection and cached Blob/data <audio> fallback) so broken
 * OEM TTS engines and the iPhone mute switch cannot silence pronunciation.
 * On desktop (or when 'device' is selected), uses native speechSynthesis first
 * with automatic offline fallback.
 */
export function speakEnglishWord(
  text: string,
  _accent: AccentPreference = 'us',
  rate = 1.0,
  lang: InterfaceLanguage = 'fa',
  onEvent?: SpeechEventListener
): PronunciationStatus {
  const cleanText = text.trim();
  if (!cleanText || typeof window === 'undefined') {
    return { supported: false, usedFallbackVoice: false, engine: 'unavailable' };
  }

  speechPlaybackSeq += 1;
  const currentSeq = speechPlaybackSeq;

  clearWatchdogTimer();
  clearWebAudioCheckTimer();
  attachGestureUnlockListeners();
  setAudioSessionPlayback();

  const hasNativeSpeech =
    'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  if (hasNativeSpeech) {
    getAmericanEnglishVoice();
  }

  const pref = getSpeechEnginePreference();
  const mobile = isMobileBrowser();
  const targetEngine = resolveSpeechEngine(pref, mobile, hasNativeSpeech, nativeSpeechFailed);

  if (targetEngine === 'offline-mespeak') {
    if (hasNativeSpeech) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    }
    const isLoading = playWithOfflineMeSpeak(cleanText, rate, currentSeq, hasNativeSpeech, onEvent);
    return {
      supported: true,
      usedFallbackVoice: pref === 'auto' && !mobile,
      engine: 'offline-mespeak',
      loading: isLoading,
      message: isLoading
        ? lang === 'fa'
          ? 'در حال آماده‌سازی صدای آفلاین...'
          : 'Preparing offline audio...'
        : undefined,
    };
  }

  stopOfflineAudio(false);
  // Keep AudioContext awake without emitting a silent <audio> clip that might steal OS TTS focus.
  unlockSharedAudioContext(false);
  const startedNative = speakWithNativeSynthesis(cleanText, rate, currentSeq, true, onEvent);
  if (startedNative) {
    return {
      supported: true,
      usedFallbackVoice: false,
      engine: 'speech-synthesis',
    };
  }
  return {
    supported: true,
    usedFallbackVoice: true,
    engine: 'offline-mespeak',
    message:
      lang === 'fa'
        ? 'تلفظ با موتور آفلاین آمریکایی پخش شد.'
        : 'Played using built-in offline American English engine.',
  };
}

export function playFeedbackTone(kind: 'success' | 'error' | 'flip', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    setAudioSessionPlayback();
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if ((ctx.state as string) !== 'running') {
      void ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'success') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === 'flip') {
      osc.frequency.setValueAtTime(320, now);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    }
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

import type { AccentPreference, InterfaceLanguage } from '../core/types';

export interface PronunciationStatus {
  supported: boolean;
  usedFallbackVoice: boolean;
  engine: 'speech-synthesis' | 'offline-mespeak' | 'unavailable';
  message?: string;
}

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  voiceURI?: string;
}

type OfflineTtsEngine = {
  synthAmericanWav: (text: string, speedWpm?: number) => number[] | Uint8Array | null;
};

const NATURAL_VOICE_RE =
  /samantha|nicky|aaron|ava|allison|alex|zoe|siri|natural|neural|aria|jenny|guy|enhanced|premium|google us/i;
const NETWORK_VOICE_RE = /\b(network|remote|online)\b|-(network|remote|online)\b/i;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let audioCtxUnlocked = false;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeBlobUrl: string | null = null;
let meSpeakReadyPromise: Promise<OfflineTtsEngine | null> | null = null;
let speechPlaybackSeq = 0;
let nativeSpeechFailed = false;
const failedVoiceIds = new Set<string>();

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

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  );
}

function isIOSBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  );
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

function attachVoicesListener(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || voicesListenerAttached) return;
  voicesListenerAttached = true;
  const refresh = () => {
    try {
      const next = window.speechSynthesis.getVoices();
      if (next.length > 0) {
        cachedVoices = next;
        nativeSpeechFailed = false;
      }
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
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
    sharedAudioCtx = new AudioCtx();
    audioCtxUnlocked = sharedAudioCtx.state === 'running';
    return sharedAudioCtx;
  } catch {
    sharedAudioCtx = null;
    return null;
  }
}

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    el.volume = 1.0;
    sharedAudioEl = el;
  }
  return sharedAudioEl;
}

/**
 * Unlocks Web Audio synchronously inside a user tap so delayed fallback playback
 * (after script load or a speechSynthesis watchdog) is audible on iOS/Android.
 */
function unlockAudioForMobile(): void {
  if (typeof window === 'undefined') return;
  try {
    const nav = navigator as Navigator & { audioSession?: { type?: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore browsers without AudioSession API
  }

  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!audioCtxUnlocked) {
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
}

function getLoadedOfflineTts(): OfflineTtsEngine | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __luminaOfflineTts?: OfflineTtsEngine }).__luminaOfflineTts ?? null;
}

function getBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const raw = meta.env?.BASE_URL || '/';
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

function stopOfflineAudio(): void {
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
  if (sharedAudioEl) {
    try {
      sharedAudioEl.pause();
      sharedAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore
    }
    activeBlobUrl = null;
  }
}

function decodeAudioCompat(ctx: AudioContext, buffer: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    let done = false;
    const onOk = (decoded: AudioBuffer) => {
      if (done) return;
      done = true;
      resolve(decoded);
    };
    const onErr = (err: unknown) => {
      if (done) return;
      done = true;
      reject(err);
    };
    try {
      const maybePromise = ctx.decodeAudioData(buffer.slice(0), onOk, onErr);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(onOk, onErr);
      }
    } catch (err) {
      onErr(err);
    }
  });
}

async function playViaWebAudio(wavBuffer: ArrayBuffer, seq: number): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (seq !== speechPlaybackSeq) return false;
    const decoded = await decodeAudioCompat(ctx, wavBuffer);
    if (seq !== speechPlaybackSeq) return false;

    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(ctx.destination);
    activeBufferSource = src;
    src.onended = () => {
      try {
        src.disconnect();
      } catch {
        // ignore
      }
      if (activeBufferSource === src) {
        activeBufferSource = null;
      }
    };
    src.start(0);
    return true;
  } catch {
    return false;
  }
}

function playViaHtmlAudio(wavBuffer: ArrayBuffer, seq: number): Promise<boolean> {
  const audio = getSharedAudioElement();
  if (!audio) return Promise.resolve(false);
  try {
    const blob = new Blob([wavBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    if (activeBlobUrl) {
      try {
        URL.revokeObjectURL(activeBlobUrl);
      } catch {
        // ignore
      }
    }
    activeBlobUrl = url;
    audio.onended = () => {
      if (activeBlobUrl === url) {
        URL.revokeObjectURL(url);
        activeBlobUrl = null;
      }
    };
    audio.src = url;
    const playPromise = audio.play();
    if (!playPromise || typeof playPromise.then !== 'function') {
      return Promise.resolve(true);
    }
    return playPromise
      .then(() => seq === speechPlaybackSeq)
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

function playWithOfflineEngine(
  engine: OfflineTtsEngine,
  cleanText: string,
  rate: number,
  seq: number,
  fromGesture: boolean
): void {
  if (seq !== speechPlaybackSeq) return;
  try {
    const speedWpm = Math.round(160 * clampRate(rate));
    const raw = engine.synthAmericanWav(cleanText, speedWpm);
    if (!raw) return;

    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    if (bytes.length < 44) return;

    stopOfflineAudio();
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const wavBuffer = copy.buffer;

    if (fromGesture) {
      // Inside a live user tap, HTMLAudioElement plays aloud even when iOS silent switch is on.
      void playViaHtmlAudio(wavBuffer, seq).then((ok) => {
        if (!ok && seq === speechPlaybackSeq) {
          void playViaWebAudio(wavBuffer, seq);
        }
      });
    } else {
      // After an async hop/watchdog, the unlocked shared AudioContext stays allowed on mobile.
      void playViaWebAudio(wavBuffer, seq).then((ok) => {
        if (!ok && seq === speechPlaybackSeq) {
          void playViaHtmlAudio(wavBuffer, seq);
        }
      });
    }
  } catch {
    // ignore synthesis failure
  }
}

function playWithOfflineMeSpeak(
  cleanText: string,
  rate: number,
  seq: number,
  fromGesture: boolean
): void {
  const syncEngine = getLoadedOfflineTts();
  if (syncEngine) {
    playWithOfflineEngine(syncEngine, cleanText, rate, seq, fromGesture);
    return;
  }
  void ensureOfflineMeSpeak().then((engine) => {
    if (engine && seq === speechPlaybackSeq) {
      playWithOfflineEngine(engine, cleanText, rate, seq, false);
    }
  });
}

export function preloadOfflinePronunciation(): void {
  if (typeof window === 'undefined') return;
  attachVoicesListener();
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
 * Unlocks mobile audio synchronously during the user tap, invokes native
 * speechSynthesis directly (even before getVoices() finishes populating on iOS/Android),
 * and falls back cleanly to bundled offline meSpeak WAV synthesis when needed.
 */
export function speakEnglishWord(
  text: string,
  _accent: AccentPreference = 'us',
  rate = 1.0,
  lang: InterfaceLanguage = 'fa'
): PronunciationStatus {
  const cleanText = text.trim();
  if (!cleanText || typeof window === 'undefined') {
    return { supported: false, usedFallbackVoice: false, engine: 'unavailable' };
  }

  speechPlaybackSeq += 1;
  const currentSeq = speechPlaybackSeq;

  if (watchdogTimer) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
  stopOfflineAudio();
  unlockAudioForMobile();

  const hasNativeSpeech =
    'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const { voice: usVoice, totalVoices } = hasNativeSpeech
    ? getAmericanEnglishVoice()
    : { voice: null, totalVoices: 0 };

  if (!hasNativeSpeech || nativeSpeechFailed) {
    playWithOfflineMeSpeak(cleanText, rate, currentSeq, true);
    return {
      supported: true,
      usedFallbackVoice: true,
      engine: 'offline-mespeak',
    };
  }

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

    let settled = false;
    const clearWatchdog = () => {
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const triggerFallback = (markNativeBroken: boolean) => {
      if (settled || currentSeq !== speechPlaybackSeq) return;
      settled = true;
      clearWatchdog();
      if (activeUtterance === utterance) activeUtterance = null;
      if (usVoice && !isLocalVoice(usVoice)) {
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
      playWithOfflineMeSpeak(cleanText, rate, currentSeq, false);
    };

    utterance.onstart = () => {
      settled = true;
      nativeSpeechFailed = false;
      clearWatchdog();
    };
    utterance.onend = () => {
      settled = true;
      if (activeUtterance === utterance) activeUtterance = null;
      clearWatchdog();
    };
    utterance.onerror = (event) => {
      const code = event?.error;
      if (code === 'canceled' || code === 'interrupted') {
        if (activeUtterance === utterance) activeUtterance = null;
        clearWatchdog();
        return;
      }
      const permanentlyUnavailable =
        !usVoice &&
        (code === 'synthesis-unavailable' ||
          code === 'language-unavailable' ||
          code === 'voice-unavailable');
      triggerFallback(permanentlyUnavailable);
    };

    // Call speak() synchronously inside the tap handler to preserve iOS/Android user activation.
    synth.speak(utterance);

    const mobile = isMobileBrowser();
    const ios = isIOSBrowser();
    const initialTimeoutMs = usVoice || mobile ? 1400 : 700;

    const checkStarted = (allowIosGrace: boolean) => {
      if (settled || currentSeq !== speechPlaybackSeq) return;
      // Some iOS Safari builds speak cleanly while delaying or omitting onstart.
      if (ios && allowIosGrace && synth.speaking && !synth.paused) {
        watchdogTimer = setTimeout(() => checkStarted(false), 1200);
        return;
      }
      const noVoicesNow = totalVoices === 0 && (synth.getVoices?.().length ?? 0) === 0;
      triggerFallback(!mobile && noVoicesNow);
    };

    watchdogTimer = setTimeout(() => checkStarted(true), initialTimeoutMs);

    return {
      supported: true,
      usedFallbackVoice: false,
      engine: 'speech-synthesis',
    };
  } catch {
    playWithOfflineMeSpeak(cleanText, rate, currentSeq, true);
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
}

export function playFeedbackTone(kind: 'success' | 'error' | 'flip', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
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

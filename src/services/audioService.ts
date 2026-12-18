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

export interface ParsedPcmWav {
  channels: number;
  sampleRate: number;
  frameCount: number;
  channelData: Float32Array[];
}

type OfflineTtsEngine = {
  synthAmericanWav: (text: string, speedWpm?: number) => number[] | Uint8Array | null;
};

const NATURAL_VOICE_RE =
  /samantha|nicky|aaron|ava|allison|alex|zoe|siri|natural|neural|aria|jenny|guy|enhanced|premium|google us/i;
const NETWORK_VOICE_RE = /\b(network|remote|online)\b|-(network|remote|online)\b/i;
const MAX_WAV_CACHE_ENTRIES = 20;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let gestureUnlockAttached = false;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let audioCtxUnlocked = false;
let audioElUnlocked = false;
let audioElPriming = false;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeHtmlAudioSeq = 0;
let meSpeakReadyPromise: Promise<OfflineTtsEngine | null> | null = null;
let speechPlaybackSeq = 0;
let nativeSpeechFailed = false;
let consecutiveSilentTimeouts = 0;
let cachedSilentWavDataUri: string | null = null;
const failedVoiceIds = new Set<string>();
const wavCache = new Map<string, Uint8Array>();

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
 * Encodes raw bytes to base64 in fixed chunks so large buffers never overflow
 * the JS argument stack (replaces blob: URLs to avoid ERR_FILE_NOT_FOUND and
 * iOS PWA blob media fetch failures).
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

function getSilentWavDataUri(): string {
  if (cachedSilentWavDataUri) return cachedSilentWavDataUri;
  const b = new Uint8Array(46);
  const v = new DataView(b.buffer);
  b.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  v.setUint32(4, 38, true);
  b.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
  b.set([0x66, 0x6d, 0x74, 0x20], 12); // fmt
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 22050, true);
  v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  b.set([0x64, 0x61, 0x74, 0x61], 36); // data
  v.setUint32(40, 2, true);
  cachedSilentWavDataUri = `data:audio/wav;base64,${bytesToBase64(b)}`;
  return cachedSilentWavDataUri;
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
        consecutiveSilentTimeouts = 0;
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

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    el.muted = false;
    el.volume = 1.0;
    sharedAudioEl = el;
  }
  return sharedAudioEl;
}

function primeSharedAudioElementOnGesture(): void {
  if (!isMobileBrowser() || audioElUnlocked || audioElPriming) return;
  if (activeHtmlAudioSeq !== 0) return;
  if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) return;

  const el = getSharedAudioElement();
  if (!el) return;
  audioElPriming = true;
  const seqAtStart = speechPlaybackSeq;
  try {
    el.src = getSilentWavDataUri();
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        audioElPriming = false;
        audioElUnlocked = true;
        if (speechPlaybackSeq === seqAtStart && activeHtmlAudioSeq === 0) {
          el.pause();
        }
      }).catch(() => {
        audioElPriming = false;
      });
    } else {
      audioElPriming = false;
      audioElUnlocked = true;
    }
  } catch {
    audioElPriming = false;
  }
}

/**
 * Unlocks Web Audio (and on passive mobile gestures, the shared <audio> element)
 * synchronously inside a user tap. Handles both 'suspended' and iOS 'interrupted'
 * AudioContext states after switching apps or locking the screen.
 */
function unlockAudioForMobile(allowHtmlPrime = false): void {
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
  if (ctx) {
    try {
      const state = ctx.state as string;
      if (state !== 'running') {
        void ctx.resume().catch(() => {});
      }
      if (!audioCtxUnlocked || state !== 'running') {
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

  if (allowHtmlPrime) {
    primeSharedAudioElementOnGesture();
  }
}

function attachGestureUnlockListeners(): void {
  if (typeof document === 'undefined' || gestureUnlockAttached) return;
  gestureUnlockAttached = true;
  const onGesture = () => {
    const ctxNeedsUnlock = !sharedAudioCtx || (sharedAudioCtx.state as string) !== 'running';
    const elNeedsPrime = isMobileBrowser() && !audioElUnlocked;
    if (ctxNeedsUnlock || elNeedsPrime) {
      unlockAudioForMobile(elNeedsPrime);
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
  if (sharedAudioEl && activeHtmlAudioSeq !== 0) {
    activeHtmlAudioSeq = 0;
    try {
      sharedAudioEl.onended = null;
      sharedAudioEl.pause();
    } catch {
      // ignore
    }
  }
}

function startAudioBuffer(ctx: AudioContext, decoded: AudioBuffer): boolean {
  try {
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

function pcmWavToAudioBuffer(ctx: AudioContext, bytes: Uint8Array): AudioBuffer | null {
  const parsed = parsePcm16Wav(bytes);
  if (!parsed) return null;
  try {
    const audioBuf = ctx.createBuffer(parsed.channels, parsed.frameCount, parsed.sampleRate);
    for (let c = 0; c < parsed.channels; c += 1) {
      if (typeof audioBuf.getChannelData === 'function') {
        audioBuf.getChannelData(c).set(parsed.channelData[c]);
      } else {
        return null;
      }
    }
    return audioBuf;
  } catch {
    return null;
  }
}

async function playViaWebAudio(bytes: Uint8Array, seq: number): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;
  try {
    if ((ctx.state as string) !== 'running') {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 250)),
      ]);
    }
    if (seq !== speechPlaybackSeq || (ctx.state as string) !== 'running') return false;

    const syncBuf = pcmWavToAudioBuffer(ctx, bytes);
    if (syncBuf) {
      return startAudioBuffer(ctx, syncBuf);
    }

    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const decoded = await decodeAudioCompat(ctx, copy.buffer);
    if (seq !== speechPlaybackSeq) return false;
    return startAudioBuffer(ctx, decoded);
  } catch {
    return false;
  }
}

function playViaHtmlAudio(bytes: Uint8Array, seq: number): Promise<boolean> {
  const audio = getSharedAudioElement();
  if (!audio) return Promise.resolve(false);
  try {
    const dataUri = `data:audio/wav;base64,${bytesToBase64(bytes)}`;
    activeHtmlAudioSeq = seq;
    audio.muted = false;
    audio.volume = 1.0;
    audio.onended = () => {
      if (activeHtmlAudioSeq === seq) {
        activeHtmlAudioSeq = 0;
      }
    };
    audio.src = dataUri;
    const playPromise = audio.play();
    if (!playPromise || typeof playPromise.then !== 'function') {
      audioElUnlocked = true;
      return Promise.resolve(seq === speechPlaybackSeq);
    }
    return playPromise
      .then(() => {
        audioElUnlocked = true;
        return seq === speechPlaybackSeq;
      })
      .catch(() => {
        if (activeHtmlAudioSeq === seq) {
          activeHtmlAudioSeq = 0;
        }
        return false;
      });
  } catch {
    if (activeHtmlAudioSeq === seq) {
      activeHtmlAudioSeq = 0;
    }
    return Promise.resolve(false);
  }
}

function synthesizeWavBytes(engine: OfflineTtsEngine, cleanText: string, rate: number): Uint8Array | null {
  const speedWpm = Math.round(160 * clampRate(rate));
  const key = `${cleanText.toLowerCase()}|${speedWpm}`;
  const cached = wavCache.get(key);
  if (cached) return cached;

  const raw = engine.synthAmericanWav(cleanText, speedWpm);
  if (!raw) return null;
  const bytes = raw instanceof Uint8Array ? new Uint8Array(raw) : Uint8Array.from(raw);
  if (bytes.byteLength < 44) return null;

  if (wavCache.size >= MAX_WAV_CACHE_ENTRIES) {
    const oldest = wavCache.keys().next().value;
    if (oldest !== undefined) wavCache.delete(oldest);
  }
  wavCache.set(key, bytes);
  return bytes;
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
    const bytes = synthesizeWavBytes(engine, cleanText, rate);
    if (!bytes) return;

    stopOfflineAudio();

    const preferHtmlAudio = fromGesture || (isIOSBrowser() && audioElUnlocked);
    if (preferHtmlAudio) {
      // HTMLAudioElement with inline data: WAV bypasses iOS hardware mute switch across iOS versions.
      void playViaHtmlAudio(bytes, seq).then((ok) => {
        if (!ok && seq === speechPlaybackSeq) {
          void playViaWebAudio(bytes, seq);
        }
      });
    } else {
      // After an async hop/watchdog, the unlocked shared AudioContext + sync PCM buffer stays allowed.
      void playViaWebAudio(bytes, seq).then((ok) => {
        if (!ok && seq === speechPlaybackSeq) {
          void playViaHtmlAudio(bytes, seq);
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
 * Unlocks mobile audio synchronously during the user tap, invokes native
 * speechSynthesis directly (even before getVoices() finishes populating),
 * and falls back cleanly to bundled offline meSpeak WAV playback using
 * inline data: URIs and synchronous PCM Web Audio (never blob: URLs).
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
  attachGestureUnlockListeners();
  unlockAudioForMobile(false);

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

    let started = false;
    let fallbackTriggered = false;
    let startedAt = 0;
    const spokenAt = nowMs();

    const clearWatchdog = () => {
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const triggerFallback = (markNativeBroken: boolean, excludeVoice = false) => {
      if (fallbackTriggered || currentSeq !== speechPlaybackSeq) return;
      fallbackTriggered = true;
      clearWatchdog();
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
      playWithOfflineMeSpeak(cleanText, rate, currentSeq, false);
    };

    utterance.onstart = () => {
      if (currentSeq !== speechPlaybackSeq) return;
      started = true;
      startedAt = nowMs();
      nativeSpeechFailed = false;
      consecutiveSilentTimeouts = 0;
      clearWatchdog();
    };
    utterance.onend = () => {
      if (activeUtterance === utterance) activeUtterance = null;
      clearWatchdog();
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
    };
    utterance.onerror = (event) => {
      const code = event?.error;
      if (code === 'canceled' || code === 'interrupted') {
        if (activeUtterance === utterance) activeUtterance = null;
        clearWatchdog();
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

    // Call speak() synchronously inside the tap handler to preserve iOS/Android user activation.
    synth.speak(utterance);

    const mobile = isMobileBrowser();
    const ios = isIOSBrowser();
    const initialTimeoutMs = usVoice ? (isLocalVoice(usVoice) ? 1100 : 1200) : mobile ? 850 : 600;

    const checkStarted = (allowIosGrace: boolean) => {
      if (started || fallbackTriggered || currentSeq !== speechPlaybackSeq) return;
      // Some iOS Safari builds speak cleanly while delaying or omitting onstart.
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

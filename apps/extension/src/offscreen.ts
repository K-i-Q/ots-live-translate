import {
  MockRealtimeAudioClient,
  OpenAIRealtimeAudioClient,
  type RealtimeAudioClient,
  type RealtimeClientStatus,
  type TranscriptEvent
} from "@ots-live-translate/realtime-client";
import {
  BackgroundToOffscreenMessage,
  ExtensionState,
  OffscreenToBackgroundMessage,
  OTS_EXTENSION_SOURCE,
  TranslationSettings,
  TranslationStatus
} from "./contracts";

const DEFAULT_API_BASE_URL = "http://localhost:8787";
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;

interface AudioSession {
  client: RealtimeAudioClient | null;
  chunkTranslator: ChunkTranslator | null;
  inputStream: MediaStream;
  originalAudio: AudioOutput;
  translatedAudio: AudioOutput;
  captions: CaptionFormatter;
  settings: TranslationSettings;
}

interface AudioOutput {
  setStream(stream: MediaStream | null): void;
  setVolume(volumePercent: number): void;
  playBlob(blob: Blob): Promise<void>;
  play(): Promise<void>;
  dispose(): void;
}

interface ChunkTranslationResponse {
  sourceText: string;
  translatedText: string;
  audioBase64?: string;
  mimeType?: string;
}

const sessions = new Map<number, AudioSession>();

chrome.runtime.onMessage.addListener((message: unknown) => {
  if (!isOffscreenCommand(message)) {
    return false;
  }

  void handleCommand(message).catch((error: unknown) => {
    const messageText = error instanceof Error ? error.message : "Unexpected offscreen audio error.";
    cleanupSession(message.tabId);
    reportState(message.tabId, {
      active: false,
      error: messageText,
      mockMode: message.type === "OTS_OFFSCREEN_START" && message.settings.realtimeMode === "mock",
      status: "error"
    });
  });

  return false;
});

async function handleCommand(message: BackgroundToOffscreenMessage): Promise<void> {
  switch (message.type) {
    case "OTS_OFFSCREEN_START":
      await startAudioSession(message.tabId, message.streamId, message.settings);
      break;
    case "OTS_OFFSCREEN_STOP":
      cleanupSession(message.tabId);
      reportState(message.tabId, {
        active: false,
        error: undefined,
        mockMode: false,
        status: "disconnected"
      });
      break;
    case "OTS_OFFSCREEN_UPDATE_SETTINGS":
      updateAudioSettings(message.tabId, message.settings);
      break;
  }
}

async function startAudioSession(tabId: number, streamId: string, settings: TranslationSettings): Promise<void> {
  cleanupSession(tabId);
  reportState(tabId, {
    active: true,
    captionText: undefined,
    error: undefined,
    mockMode: settings.realtimeMode === "mock",
    status: "capturing-tab"
  });

  const inputStream = await getTabAudioStream(streamId);
  const originalAudio = createAudioElement(inputStream, settings.originalVolume);
  const translatedAudio = createAudioElement(null, translatedOutputVolume(settings), () => {
    const current = sessions.get(tabId);
    if (!current || current.client?.status === "error" || current.client?.status === "disconnected") {
      return;
    }

    reportState(tabId, {
      active: true,
      error: undefined,
      mockMode: current.client?.mode === "mock",
      status: "translating"
    });
  });
  const client = createClient(settings);
  const chunkTranslator = null;

  const session: AudioSession = {
    client,
    chunkTranslator,
    captions: new CaptionFormatter(),
    inputStream,
    originalAudio,
    translatedAudio,
    settings
  };
  sessions.set(tabId, session);

  if (client) {
    client.on("status", ({ status }) => {
      reportState(tabId, {
        active: status !== "disconnected" && status !== "error",
        error: undefined,
        mockMode: client.mode === "mock",
        status: mapRealtimeStatus(status)
      });
    });

    client.on("error", ({ error }) => {
      reportState(tabId, {
        active: false,
        error: error.message,
        mockMode: client.mode === "mock",
        status: "error"
      });
    });

    client.on("remote-stream", ({ stream }) => {
      translatedAudio.setStream(stream);
      if (session.settings.audioEnabled) {
        void translatedAudio.play().catch(() => undefined);
      }
    });

    client.on("transcript", (event) => {
      const current = sessions.get(tabId);
      if (!current) {
        return;
      }

      const captionText = current.captions.update(event);
      reportState(tabId, {
        active: true,
        captionText: current.settings.captionsEnabled ? captionText : undefined,
        error: undefined,
        mockMode: client.mode === "mock",
        status: "translating"
      });
    });
  }

  void originalAudio.play().catch(() => undefined);
  if (client) {
    await client.connect({ inputStream });
  }
}

function updateAudioSettings(tabId: number, settings: TranslationSettings): void {
  const session = sessions.get(tabId);
  if (!session) {
    return;
  }

  session.settings = settings;
  session.originalAudio.setVolume(settings.originalVolume);
  session.translatedAudio.setVolume(translatedOutputVolume(settings));
  if (settings.audioEnabled) {
    void session.translatedAudio.play().catch(() => undefined);
  }
  if (!settings.captionsEnabled) {
    reportState(tabId, {
      active: true,
      captionText: undefined,
      error: undefined,
      mockMode: session.client?.mode === "mock",
      status: session.client ? mapRealtimeStatus(session.client.status) : "connected"
    });
  }
  session.chunkTranslator?.updateSettings(settings);
}

function createClient(settings: TranslationSettings): RealtimeAudioClient {
  if (settings.realtimeMode === "mock") {
    return new MockRealtimeAudioClient();
  }

  return new OpenAIRealtimeAudioClient({
    apiBaseUrl,
    instructions: buildRealtimeInstructions(settings),
    sourceLanguage: settings.sourceLanguage,
    targetLanguage: settings.targetLanguage,
    voice: "marin",
    stopInputTracksOnDisconnect: true
  });
}

function buildRealtimeInstructions(settings: TranslationSettings): string {
  return [
    `Translate the incoming ${settings.sourceLanguage} audio into ${settings.targetLanguage} in real time.`,
    "Keep the spoken output natural and do not say punctuation names.",
    "For text transcript/caption output, keep each caption concise.",
    "When you detect that a different human voice starts speaking, begin the new translated caption with '— '.",
    "If you are not certain who is speaking, still start each new speaker turn with '— ' and continue only the translated content."
  ].join(" ");
}

async function getTabAudioStream(streamId: string): Promise<MediaStream> {
  const constraints = {
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId
      }
    },
    video: false
  } as MediaStreamConstraints;

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  if (stream.getAudioTracks().length === 0) {
    throw new Error("Captured tab stream did not include an audio track.");
  }

  return stream;
}

function createAudioElement(stream: MediaStream | null, volumePercent: number, onAudioSignal?: () => void): AudioOutput {
  return new WebAudioOutput(stream, volumePercent, onAudioSignal);
}

function translatedOutputVolume(settings: TranslationSettings): number {
  return settings.audioEnabled ? settings.translatedVolume : 0;
}

class CaptionFormatter {
  static readonly maxLines = 3;
  static readonly maxLineCharacters = 48;
  static readonly fullBlockHoldMs = 1800;

  private holdUntil = 0;
  private pendingText = "";
  private speakerLabel = "";
  private startFreshOnNextDelta = false;
  private text = "";

  update(event: TranscriptEvent): string {
    const nextSpeakerLabel = extractSpeakerLabel(event.raw);
    if (nextSpeakerLabel && nextSpeakerLabel !== this.speakerLabel) {
      this.speakerLabel = nextSpeakerLabel;
      this.holdUntil = 0;
      this.pendingText = "";
      this.text = "";
      this.startFreshOnNextDelta = false;
    }

    if (event.final) {
      this.startFreshOnNextDelta = true;
      return this.render();
    }

    const delta = normalizeCaptionText(event.delta);
    if (!delta) {
      return this.render();
    }

    if (this.isHoldingFullBlock()) {
      this.pendingText = joinCaptionText(this.pendingText, delta);
      return this.render();
    }

    if (this.pendingText) {
      const nextBlock = splitCaptionBlock(joinCaptionText(this.pendingText, delta));
      this.text = nextBlock.visible;
      this.pendingText = nextBlock.remainder;
      this.holdUntil = this.pendingText ? Date.now() + CaptionFormatter.fullBlockHoldMs : 0;
      this.startFreshOnNextDelta = false;
      return this.render();
    }

    if (this.startFreshOnNextDelta) {
      this.text = shouldCarryTrailingWord(this.text, delta) ? trailingCaptionWord(this.text) : "";
      this.startFreshOnNextDelta = false;
    }

    const candidate = joinCaptionText(this.text, delta);
    if (wrapCaptionLines(candidate).length > CaptionFormatter.maxLines && this.text) {
      this.pendingText = shouldCarryTrailingWord(this.text, delta) ? joinCaptionText(trailingCaptionWord(this.text), delta) : delta;
      this.holdUntil = Date.now() + CaptionFormatter.fullBlockHoldMs;
      this.startFreshOnNextDelta = false;
      return this.render();
    }

    this.text = fitCaptionBlock(candidate);
    this.startFreshOnNextDelta = wrapCaptionLines(candidate).length >= CaptionFormatter.maxLines;
    return this.render();
  }

  private isHoldingFullBlock(): boolean {
    if (!this.holdUntil) {
      return false;
    }

    if (Date.now() < this.holdUntil) {
      return true;
    }

    this.holdUntil = 0;
    return false;
  }

  private render(): string {
    if (!this.text) {
      return "";
    }

    const prefix = this.speakerLabel ? "— " : "— ";
    return `${prefix}${wrapCaptionLines(this.text).join("\n")}`;
  }
}

function joinCaptionText(current: string, delta: string): string {
  const normalizedDelta = normalizeCaptionText(delta);
  if (!normalizedDelta) {
    return normalizeCaptionText(current);
  }

  if (!current) {
    return normalizedDelta;
  }

  const separator = shouldJoinWithoutSpace(current, normalizedDelta) ? "" : " ";
  return normalizeCaptionText(`${current}${separator}${normalizedDelta}`);
}

function shouldJoinWithoutSpace(current: string, delta: string): boolean {
  return /[\s([{/"'`—-]$/.test(current) || /^[\s.,!?;:%)\]}/"'`—-]/.test(delta);
}

function fitCaptionBlock(text: string): string {
  return wrapCaptionLines(text).slice(0, CaptionFormatter.maxLines).join(" ");
}

function splitCaptionBlock(text: string): { visible: string; remainder: string } {
  const lines = wrapCaptionLines(text);
  return {
    visible: lines.slice(0, CaptionFormatter.maxLines).join(" "),
    remainder: lines.slice(CaptionFormatter.maxLines).join(" ")
  };
}

function shouldCarryTrailingWord(current: string, delta: string): boolean {
  const trailingWord = trailingCaptionWord(current);
  return trailingWord.length > 0 && /^[\p{Ll}\p{M}.,!?;:%)\]}/"'`—-]/u.test(delta);
}

function trailingCaptionWord(text: string): string {
  return normalizeCaptionText(text).match(/[\p{L}\p{M}\p{N}'’]+$/u)?.[0] ?? "";
}

function wrapCaptionLines(text: string): string[] {
  const words = normalizeCaptionText(text)
    .replace(/^[-—]\s*/, "")
    .split(" ")
    .filter(Boolean);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const pendingWords = splitLongWord(word, CaptionFormatter.maxLineCharacters);
    for (const pendingWord of pendingWords) {
      const candidate = currentLine ? `${currentLine} ${pendingWord}` : pendingWord;
      if (candidate.length <= CaptionFormatter.maxLineCharacters) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = pendingWord;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

function splitLongWord(word: string, maxLength: number): string[] {
  if (word.length <= maxLength) {
    return [word];
  }

  const parts: string[] = [];
  for (let index = 0; index < word.length; index += maxLength) {
    parts.push(word.slice(index, index + maxLength));
  }
  return parts;
}

function normalizeCaptionText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function extractSpeakerLabel(raw: unknown): string {
  const record = asRecord(raw);
  if (!record) {
    return "";
  }

  return (
    firstCaptionString(record.speaker, record.speaker_id, record.speakerId, record.speaker_label, record.speakerLabel) ||
    speakerFromObject(record.speaker) ||
    speakerFromObject(record.participant) ||
    speakerFromObject(record.item) ||
    speakerFromObject(record.response)
  );
}

function speakerFromObject(value: unknown): string {
  const record = asRecord(value);
  if (!record) {
    return "";
  }

  return (
    firstCaptionString(record.speaker, record.speaker_id, record.speakerId, record.speaker_label, record.speakerLabel, record.name, record.id) ||
    speakerFromObject(record.participant)
  );
}

function firstCaptionString(...values: unknown[]): string {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim() ?? "";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function cleanupSession(tabId: number): void {
  const session = sessions.get(tabId);
  if (!session) {
    return;
  }

  session.client?.disconnect();
  session.chunkTranslator?.stop();
  session.inputStream.getTracks().forEach((track) => track.stop());
  session.originalAudio.dispose();
  session.translatedAudio.dispose();
  sessions.delete(tabId);
}

class WebAudioOutput implements AudioOutput {
  private static context: AudioContext | null = null;

  private readonly fallbackAudio = document.createElement("audio");
  private readonly gain: GainNode;
  private analyser: AnalyserNode | null = null;
  private signalTimer: number | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;

  constructor(
    stream: MediaStream | null,
    volumePercent: number,
    private readonly onAudioSignal?: () => void
  ) {
    this.gain = WebAudioOutput.getContext().createGain();
    this.gain.connect(WebAudioOutput.getContext().destination);

    this.fallbackAudio.autoplay = true;
    this.fallbackAudio.muted = false;
    this.fallbackAudio.setAttribute("playsinline", "true");
    document.body.appendChild(this.fallbackAudio);

    this.setVolume(volumePercent);
    this.setStream(stream);
  }

  setStream(stream: MediaStream | null): void {
    this.stopSignalMonitor();
    this.source?.disconnect();
    this.source = null;
    this.analyser = null;
    this.stream = stream;
    this.fallbackAudio.srcObject = stream;

    if (stream) {
      this.source = WebAudioOutput.getContext().createMediaStreamSource(stream);
      if (this.onAudioSignal) {
        this.analyser = WebAudioOutput.getContext().createAnalyser();
        this.analyser.fftSize = 512;
        this.source.connect(this.analyser);
        this.analyser.connect(this.gain);
        this.startSignalMonitor();
      } else {
        this.source.connect(this.gain);
      }
    }
  }

  setVolume(volumePercent: number): void {
    const volume = toVolume(volumePercent);
    this.gain.gain.value = volume;
    this.fallbackAudio.volume = volume;
  }

  async play(): Promise<void> {
    const context = WebAudioOutput.getContext();
    try {
      if (context.state === "suspended") {
        await context.resume();
      }

      if (context.state === "running") {
        this.fallbackAudio.pause();
        return;
      }
    } catch {
      // Fall through to the audio element fallback below.
    }

    await this.fallbackAudio.play().catch(() => undefined);
  }

  async playBlob(blob: Blob): Promise<void> {
    this.source?.disconnect();
    this.source = null;
    this.stopSignalMonitor();

    const previousUrl = this.fallbackAudio.src;
    const url = URL.createObjectURL(blob);
    this.fallbackAudio.srcObject = null;
    this.fallbackAudio.src = url;

    await new Promise<void>((resolve) => {
      const finish = (): void => {
        this.fallbackAudio.removeEventListener("ended", finish);
        this.fallbackAudio.removeEventListener("error", finish);
        URL.revokeObjectURL(url);
        resolve();
      };

      this.fallbackAudio.addEventListener("ended", finish, { once: true });
      this.fallbackAudio.addEventListener("error", finish, { once: true });
      void this.fallbackAudio.play().catch(finish);
    });

    if (previousUrl && previousUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previousUrl);
    }
  }

  dispose(): void {
    this.stopSignalMonitor();
    this.source?.disconnect();
    this.gain.disconnect();
    this.fallbackAudio.pause();
    this.fallbackAudio.srcObject = null;
    this.fallbackAudio.remove();
    this.stream = null;
  }

  private static getContext(): AudioContext {
    WebAudioOutput.context ??= new AudioContext();
    return WebAudioOutput.context;
  }

  private startSignalMonitor(): void {
    if (!this.analyser || !this.onAudioSignal) {
      return;
    }

    const samples = new Uint8Array(this.analyser.fftSize);
    this.signalTimer = window.setInterval(() => {
      if (!this.analyser || !this.onAudioSignal) {
        return;
      }

      this.analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value - 128)), 0);
      if (peak > 3) {
        this.onAudioSignal();
      }
    }, 250);
  }

  private stopSignalMonitor(): void {
    if (this.signalTimer) {
      window.clearInterval(this.signalTimer);
      this.signalTimer = null;
    }

    this.analyser?.disconnect();
  }
}

class ChunkTranslator {
  private readonly queue: Blob[] = [];
  private consecutiveErrors = 0;
  private mediaRecorder: MediaRecorder | null = null;
  private processing = false;
  private stopped = false;
  private previousText = "";
  private settings: TranslationSettings;

  constructor(
    private readonly tabId: number,
    private readonly inputStream: MediaStream,
    private readonly translatedAudio: AudioOutput,
    settings: TranslationSettings
  ) {
    this.settings = settings;
  }

  async start(): Promise<void> {
    reportState(this.tabId, {
      active: true,
      error: undefined,
      mockMode: false,
      status: "connected"
    });

    const mimeType = pickMediaRecorderMimeType();
    this.mediaRecorder = new MediaRecorder(this.inputStream, mimeType ? { mimeType } : undefined);
    this.mediaRecorder.addEventListener("dataavailable", (event) => {
      if (event.data.size < 2_000 || this.stopped) {
        return;
      }

      this.queue.push(event.data);
      void this.processQueue();
    });
    this.mediaRecorder.start(3200);
  }

  updateSettings(settings: TranslationSettings): void {
    this.settings = settings;
  }

  stop(): void {
    this.stopped = true;
    this.mediaRecorder?.stop();
    this.queue.length = 0;
  }

  private async processQueue(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;
    while (!this.stopped && this.queue.length > 0) {
      const chunk = this.queue.shift();
      if (!chunk) {
        continue;
      }

      try {
        const result = await this.translateChunk(chunk);
        if (!result.audioBase64 || !result.mimeType) {
          this.consecutiveErrors = 0;
          continue;
        }

        this.consecutiveErrors = 0;
        this.previousText = [this.previousText, result.sourceText].join(" ").slice(-1500);
        reportState(this.tabId, {
          active: true,
          error: undefined,
          mockMode: false,
          status: "translating"
        });
        await this.translatedAudio.playBlob(base64ToBlob(result.audioBase64, result.mimeType));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Chunk translation failed.";
        this.consecutiveErrors += 1;
        console.warn("Skipping failed translation chunk.", error);

        if (this.consecutiveErrors < 5) {
          reportState(this.tabId, {
            active: true,
            error: undefined,
            mockMode: false,
            status: "connected"
          });
          continue;
        }

        reportState(this.tabId, {
          active: true,
          error: message,
          mockMode: false,
          status: "error"
        });
      }
    }
    this.processing = false;
  }

  private async translateChunk(chunk: Blob): Promise<ChunkTranslationResponse> {
    const response = await fetch(`${apiBaseUrl}/api/chunk/translate-speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        sourceLanguage: this.settings.sourceLanguage,
        targetLanguage: this.settings.targetLanguage,
        audioBase64: await blobToBase64(chunk),
        mimeType: chunk.type || this.mediaRecorder?.mimeType || "audio/webm",
        previousText: this.previousText
      })
    });

    const data = (await response.json()) as ChunkTranslationResponse | { error?: { message?: string } };
    if (!response.ok) {
      throw new Error("error" in data ? data.error?.message ?? "Chunk translation request failed." : "Chunk translation request failed.");
    }

    return data as ChunkTranslationResponse;
  }
}

function pickMediaRecorderMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
}

async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

  return dataUrl.split(",", 2)[1] ?? "";
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

function reportState(
  tabId: number,
  state: Pick<ExtensionState, "active" | "error" | "mockMode" | "status"> & Pick<Partial<ExtensionState>, "captionText">
): void {
  const message: OffscreenToBackgroundMessage = {
    source: OTS_EXTENSION_SOURCE,
    type: "OTS_OFFSCREEN_STATE",
    tabId,
    state
  };

  void chrome.runtime.sendMessage(message).catch(() => undefined);
}

function mapRealtimeStatus(status: RealtimeClientStatus): TranslationStatus {
  switch (status) {
    case "idle":
    case "requesting-session":
    case "connecting":
    case "connected":
    case "translating":
    case "disconnected":
    case "error":
      return status;
  }
}

function toVolume(value: number): number {
  return Math.max(0, Math.min(1, value / 100));
}

function isOffscreenCommand(message: unknown): message is BackgroundToOffscreenMessage {
  return Boolean(
    message &&
      typeof message === "object" &&
      "source" in message &&
      message.source === OTS_EXTENSION_SOURCE &&
      "type" in message &&
      typeof message.type === "string" &&
      message.type.startsWith("OTS_OFFSCREEN_") &&
      message.type !== "OTS_OFFSCREEN_STATE"
  );
}

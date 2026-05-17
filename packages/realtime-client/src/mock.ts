import { RealtimeEventEmitter } from "./events";
import type {
  ConnectOptions,
  RealtimeAudioClient,
  RealtimeClientMode,
  RealtimeClientStatus,
} from "./types";

export interface MockRealtimeAudioClientOptions {
  connectDelayMs?: number;
  translatingDelayMs?: number;
  failConnect?: boolean;
}

export class MockRealtimeAudioClient extends RealtimeEventEmitter implements RealtimeAudioClient {
  readonly mode: RealtimeClientMode = "mock";

  private currentStatus: RealtimeClientStatus = "idle";
  private outputStream: MediaStream | null = null;
  private readonly connectDelayMs: number;
  private readonly translatingDelayMs: number;
  private readonly failConnect: boolean;

  constructor(options: MockRealtimeAudioClientOptions = {}) {
    super();
    this.connectDelayMs = options.connectDelayMs ?? 150;
    this.translatingDelayMs = options.translatingDelayMs ?? 250;
    this.failConnect = options.failConnect ?? false;
  }

  get status(): RealtimeClientStatus {
    return this.currentStatus;
  }

  get remoteStream(): MediaStream | null {
    return this.outputStream;
  }

  async connect({ inputStream }: ConnectOptions): Promise<MediaStream | null> {
    this.setStatus("requesting-session");
    await wait(this.connectDelayMs);

    if (this.failConnect) {
      const error = new Error("Mock realtime connection failed");
      this.setStatus("error");
      this.emit("error", { error, status: this.currentStatus });
      throw error;
    }

    this.setStatus("connecting");
    await wait(this.connectDelayMs);
    this.outputStream = cloneAudioOnlyStream(inputStream);
    this.setStatus("connected");

    await wait(this.translatingDelayMs);
    if (this.outputStream) {
      this.emit("remote-stream", { stream: this.outputStream });
    }
    this.emit("transcript", {
      text: "Legenda traduzida de exemplo em tempo real.",
      delta: "Legenda traduzida de exemplo em tempo real.",
      final: false,
      raw: { type: "mock.transcript.delta" },
    });
    this.setStatus("translating");

    return this.outputStream;
  }

  disconnect(): void {
    this.outputStream = null;
    this.setStatus("disconnected");
  }

  private setStatus(status: RealtimeClientStatus): void {
    if (this.currentStatus === status) {
      return;
    }

    const previousStatus = this.currentStatus;
    this.currentStatus = status;
    this.emit("status", { status, previousStatus });
  }
}

function cloneAudioOnlyStream(inputStream: MediaStream): MediaStream {
  return new MediaStream(inputStream.getAudioTracks());
}

function wait(delayMs: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, delayMs));
}

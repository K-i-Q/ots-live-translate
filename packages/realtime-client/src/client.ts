import { RealtimeEventEmitter } from "./events";
import { requestRealtimeSession } from "./session";
import {
  DEFAULT_REALTIME_API_URL,
  DEFAULT_REALTIME_MODEL,
  type ConnectOptions,
  type RealtimeAudioClient,
  type RealtimeClientConfig,
  type RealtimeClientMode,
  type RealtimeClientStatus,
} from "./types";

const DEFAULT_API_BASE_URL = "http://localhost:8787";

export class OpenAIRealtimeAudioClient
  extends RealtimeEventEmitter
  implements RealtimeAudioClient
{
  readonly mode: RealtimeClientMode = "live";

  private currentStatus: RealtimeClientStatus = "idle";
  private dataChannel: RTCDataChannel | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private inputStream: MediaStream | null = null;
  private outputStream: MediaStream | null = null;
  private transcriptText = "";

  constructor(private readonly config: RealtimeClientConfig) {
    super();
  }

  get status(): RealtimeClientStatus {
    return this.currentStatus;
  }

  get remoteStream(): MediaStream | null {
    return this.outputStream;
  }

  async connect({ inputStream }: ConnectOptions): Promise<MediaStream | null> {
    if (this.peerConnection) {
      this.disconnect();
    }

    try {
      this.inputStream = inputStream;
      this.setStatus("requesting-session");

      const session = await requestRealtimeSession(
        this.config.apiBaseUrl ?? DEFAULT_API_BASE_URL,
        {
          sourceLanguage: this.config.sourceLanguage,
          targetLanguage: this.config.targetLanguage,
          model: this.config.model ?? DEFAULT_REALTIME_MODEL,
          ...(this.config.instructions ? { instructions: this.config.instructions } : {}),
          ...(this.config.voice ? { voice: this.config.voice } : {}),
        },
        this.config.fetch,
      );
      this.emit("session", { session });

      this.setStatus("connecting");
      const peerConnection = this.createPeerConnection();
      this.peerConnection = peerConnection;
      this.outputStream = new MediaStream();
      this.transcriptText = "";
      this.dataChannel = peerConnection.createDataChannel("oai-events");
      this.dataChannel.addEventListener("open", () => {
        this.sendSessionInstructions();
      });
      this.dataChannel.addEventListener("message", (event) => {
        this.handleRealtimeEvent(event.data);
      });

      peerConnection.addEventListener("track", (event) => {
        if (event.track.kind !== "audio") {
          return;
        }

        event.streams[0]?.getTracks().forEach((track) => this.outputStream?.addTrack(track));
        if (event.track && !this.outputStream?.getTracks().includes(event.track)) {
          this.outputStream?.addTrack(event.track);
        }
        if (this.outputStream) {
          this.emit("remote-stream", { stream: this.outputStream });
        }
      });

      inputStream.getAudioTracks().forEach((track) => {
        peerConnection.addTrack(track, inputStream);
      });

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      if (!offer.sdp) {
        throw new Error("WebRTC offer did not include SDP");
      }

      const answerSdp = await this.exchangeSdp(session.clientSecret, offer.sdp, session.model);
      this.setStatus("connected");
      await peerConnection.setRemoteDescription({ type: "answer", sdp: answerSdp });

      return this.outputStream;
    } catch (error) {
      this.handleError(error);
      this.disconnectAfterFailure();
      throw error;
    }
  }

  disconnect(): void {
    this.dataChannel?.close();
    this.dataChannel = null;
    this.peerConnection?.close();
    this.peerConnection = null;

    if (this.config.stopInputTracksOnDisconnect) {
      this.inputStream?.getTracks().forEach((track) => track.stop());
    }

    this.inputStream = null;
    this.outputStream = null;
    this.setStatus("disconnected");
  }

  private createPeerConnection(): RTCPeerConnection {
    const factory = this.config.peerConnectionFactory ?? (() => new RTCPeerConnection());
    return factory();
  }

  private async exchangeSdp(
    clientSecret: string,
    offerSdp: string,
    sessionModel?: string,
  ): Promise<string> {
    const fetchImpl = this.config.fetch ?? fetch;
    const response = await fetchImpl(this.buildRealtimeSdpUrl(sessionModel), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${clientSecret}`,
        "Content-Type": "application/sdp",
      },
      body: offerSdp,
    });

    if (!response.ok) {
      throw new Error(`Realtime SDP exchange failed with ${response.status}`);
    }

    return response.text();
  }

  private buildRealtimeSdpUrl(sessionModel?: string): string {
    const url = this.config.realtimeApiUrl ?? DEFAULT_REALTIME_API_URL;
    if (url.includes("/realtime/calls") || url.includes("/realtime/translations/calls")) {
      return url;
    }

    const separator = url.includes("?") ? "&" : "?";
    const model = encodeURIComponent(sessionModel ?? this.config.model ?? DEFAULT_REALTIME_MODEL);
    return `${url}${separator}model=${model}`;
  }

  private disconnectAfterFailure(): void {
    this.dataChannel?.close();
    this.dataChannel = null;
    this.peerConnection?.close();
    this.peerConnection = null;
    this.outputStream = null;
  }

  private sendSessionInstructions(): void {
    if (!this.config.instructions || this.dataChannel?.readyState !== "open") {
      return;
    }

    this.dataChannel.send(
      JSON.stringify({
        type: "session.update",
        session: {
          instructions: this.config.instructions,
        },
      }),
    );
  }

  private handleRealtimeEvent(data: unknown): void {
    if (typeof data !== "string") {
      return;
    }

    const event = parseRealtimeEvent(data);
    if (!event) {
      return;
    }

    const delta = extractTranscriptDelta(event);
    if (delta) {
      this.transcriptText = compactTranscript(`${this.transcriptText}${delta}`);
      this.emit("transcript", {
        text: this.transcriptText,
        delta,
        final: false,
        raw: event,
      });
      return;
    }

    const completedText = extractCompletedTranscript(event);
    if (completedText) {
      this.transcriptText = compactTranscript(completedText);
      this.emit("transcript", {
        text: this.transcriptText,
        delta: "",
        final: true,
        raw: event,
      });
    }
  }

  private handleError(error: unknown): void {
    const normalized = error instanceof Error ? error : new Error(String(error));
    this.setStatus("error");
    this.emit("error", { error: normalized, status: this.currentStatus });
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

function parseRealtimeEvent(data: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(data) as unknown;
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function extractTranscriptDelta(event: Record<string, unknown>): string {
  const type = typeof event.type === "string" ? event.type : "";
  if (!type.endsWith(".delta")) {
    return "";
  }

  if (type.includes("transcript") || type.includes("output_text")) {
    return firstString(event.delta, event.text);
  }

  return "";
}

function extractCompletedTranscript(event: Record<string, unknown>): string {
  const type = typeof event.type === "string" ? event.type : "";
  if (!(type.endsWith(".done") || type.endsWith(".completed"))) {
    return "";
  }

  const direct = firstString(event.transcript, event.text);
  if (direct) {
    return direct;
  }

  const part = event.part;
  if (part && typeof part === "object") {
    return firstString((part as Record<string, unknown>).transcript, (part as Record<string, unknown>).text);
  }

  return "";
}

function firstString(...values: unknown[]): string {
  return values.find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
}

function compactTranscript(text: string): string {
  return text.replace(/\s+/g, " ").trimStart().slice(-600);
}

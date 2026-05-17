export const DEFAULT_REALTIME_MODEL = "gpt-realtime-translate";
export const DEFAULT_REALTIME_API_URL = "https://api.openai.com/v1/realtime/translations/calls";

export type RealtimeClientStatus =
  | "idle"
  | "requesting-session"
  | "connecting"
  | "connected"
  | "translating"
  | "disconnected"
  | "error";

export type RealtimeClientMode = "live" | "mock";

export interface RealtimeSessionRequest {
  sourceLanguage: string;
  targetLanguage: string;
  instructions?: string;
  voice?: string;
  model?: string;
}

export interface RealtimeSessionCredentials {
  clientSecret: string;
  expiresAt?: number;
  model?: string;
}

export interface RealtimeSessionResponse extends RealtimeSessionCredentials {
  raw: unknown;
}

export interface RealtimeClientConfig extends RealtimeSessionRequest {
  apiBaseUrl?: string;
  realtimeApiUrl?: string;
  fetch?: typeof fetch;
  peerConnectionFactory?: () => RTCPeerConnection;
  stopInputTracksOnDisconnect?: boolean;
}

export interface ConnectOptions {
  inputStream: MediaStream;
}

export interface StatusEvent {
  status: RealtimeClientStatus;
  previousStatus: RealtimeClientStatus;
}

export interface ErrorEvent {
  error: Error;
  status: RealtimeClientStatus;
}

export interface SessionEvent {
  session: RealtimeSessionResponse;
}

export interface RemoteStreamEvent {
  stream: MediaStream;
}

export interface TranscriptEvent {
  text: string;
  delta: string;
  final: boolean;
  raw: unknown;
}

export interface RealtimeClientEventMap {
  status: StatusEvent;
  error: ErrorEvent;
  session: SessionEvent;
  "remote-stream": RemoteStreamEvent;
  transcript: TranscriptEvent;
}

export type RealtimeClientEventName = keyof RealtimeClientEventMap;
export type RealtimeClientListener<TEvent extends RealtimeClientEventName> = (
  event: RealtimeClientEventMap[TEvent],
) => void;

export interface RealtimeAudioClient {
  readonly status: RealtimeClientStatus;
  readonly mode: RealtimeClientMode;
  readonly remoteStream: MediaStream | null;
  connect(options: ConnectOptions): Promise<MediaStream | null>;
  disconnect(): void;
  on<TEvent extends RealtimeClientEventName>(
    event: TEvent,
    listener: RealtimeClientListener<TEvent>,
  ): () => void;
  off<TEvent extends RealtimeClientEventName>(
    event: TEvent,
    listener: RealtimeClientListener<TEvent>,
  ): void;
}

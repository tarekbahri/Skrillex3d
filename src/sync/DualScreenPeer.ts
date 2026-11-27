import Peer, { type DataConnection } from 'peerjs';
import type {
  AudioMetrics,
  AudioSourceType,
  ConsoleState,
  LaserGroupOverride,
  LedWallConfig,
  ProLaserModelId,
  VoxelBlock,
} from '../types/stage';

const PEER_PREFIX = 'beyond3d-stage-v1-';

export type DualScreenRole = 'none' | 'display' | 'controller';

export type DualConnectionStatus =
  | 'idle'
  | 'initializing'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'error';

export type DualSyncMessage =
  | {
      type: 'SYNC_STATE';
      blocks?: VoxelBlock[];
      consoleState: ConsoleState;
      ledConfig: LedWallConfig;
    }
  | { type: 'REQUEST_STATE' }
  | { type: 'CONSOLE_PATCH'; patch: Partial<ConsoleState> }
  | {
      type: 'LASER_GROUP_PATCH';
      modelId: ProLaserModelId;
      patch: Partial<LaserGroupOverride>;
    }
  | { type: 'LED_CONFIG_PATCH'; patch: Partial<LedWallConfig> }
  | {
      type: 'AUDIO_METRICS';
      metrics: AudioMetrics;
      source: AudioSourceType;
      isPlaying: boolean;
      trackName: string;
    }
  | {
      type: 'LED_MEDIA_FILE';
      name: string;
      mimeType: string;
      data: ArrayBuffer;
    };

export interface DualScreenCallbacks {
  onStatusChange: (status: DualConnectionStatus, roomCode: string, error: string | null) => void;
  onMessage: (msg: DualSyncMessage) => void;
  onPeerConnected: () => void;
  onPeerDisconnected: () => void;
}

function generateFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export class DualScreenPeerManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private role: DualScreenRole = 'none';
  private roomCode = '';
  private connectTimeoutId: number | null = null;
  private callbacks: DualScreenCallbacks;

  constructor(callbacks: DualScreenCallbacks) {
    this.callbacks = callbacks;
  }

  public updateCallbacks(callbacks: DualScreenCallbacks) {
    this.callbacks = callbacks;
  }

  public getRole(): DualScreenRole {
    return this.role;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public isConnected(): boolean {
    return Boolean(this.conn && this.conn.open);
  }

  public startDisplayHost(attempt = 0) {
    this.disconnect();
    this.role = 'display';
    const code = generateFourDigitCode();
    this.roomCode = code;
    this.callbacks.onStatusChange('initializing', code, null);

    const peer = new Peer(`${PEER_PREFIX}${code}`, {
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.callbacks.onStatusChange('waiting', code, null);
    });

    peer.on('connection', (incoming) => {
      if (this.peer !== peer) return;
      if (this.conn && this.conn !== incoming) {
        try {
          this.conn.close();
        } catch {
          // ignore
        }
      }
      this.attachConnection(incoming, code);
    });

    peer.on('disconnected', () => {
      if (this.peer !== peer) return;
      try {
        peer.reconnect();
      } catch {
        // ignore
      }
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const errType = (err as { type?: string }).type;
      if (errType === 'unavailable-id' && attempt < 6) {
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
        this.startDisplayHost(attempt + 1);
        return;
      }
      this.callbacks.onStatusChange(
        'error',
        code,
        err.message || 'PeerJS signaling error.'
      );
    });
  }

  public connectToDisplay(rawCode: string) {
    const code = rawCode.replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      this.callbacks.onStatusChange('error', code, 'Enter a valid 4-digit Room Code.');
      return;
    }

    this.disconnect();
    this.role = 'controller';
    this.roomCode = code;
    this.callbacks.onStatusChange('connecting', code, null);

    const peer = new Peer({ debug: 0 });
    this.peer = peer;

    this.connectTimeoutId = window.setTimeout(() => {
      if (this.peer !== peer) return;
      if (!this.conn || !this.conn.open) {
        this.callbacks.onStatusChange(
          'error',
          code,
          `Could not reach Display ${code}. Confirm Stage Display is open on the iPhone.`
        );
        this.cleanupPeerOnly();
      }
    }, 12000);

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const conn = peer.connect(`${PEER_PREFIX}${code}`, {
        reliable: true,
      });
      this.attachConnection(conn, code);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      this.clearConnectTimeout();
      const errType = (err as { type?: string }).type;
      const msg =
        errType === 'peer-unavailable'
          ? `Room ${code} not found. Make sure Stage Display is open.`
          : err.message || 'Connection failed.';
      this.callbacks.onStatusChange('error', code, msg);
    });
  }

  private attachConnection(conn: DataConnection, code: string) {
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      this.clearConnectTimeout();
      this.callbacks.onStatusChange('connected', code, null);
      this.callbacks.onPeerConnected();
    });

    conn.on('data', (payload) => {
      if (this.conn !== conn) return;
      if (payload && typeof payload === 'object' && 'type' in (payload as Record<string, unknown>)) {
        this.callbacks.onMessage(payload as DualSyncMessage);
      }
    });

    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.conn = null;
      this.callbacks.onPeerDisconnected();
      if (this.role === 'display' && this.peer && !this.peer.destroyed) {
        this.callbacks.onStatusChange('waiting', this.roomCode, null);
      } else if (this.role === 'controller') {
        this.callbacks.onStatusChange('error', this.roomCode, 'Disconnected from Stage Display.');
      }
    });

    conn.on('error', () => {
      if (this.conn !== conn) return;
      this.clearConnectTimeout();
      if (this.role === 'display') {
        this.callbacks.onStatusChange('waiting', this.roomCode, null);
      } else {
        this.callbacks.onStatusChange('error', this.roomCode, 'Data channel error.');
      }
    });
  }

  public send(msg: DualSyncMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  private clearConnectTimeout() {
    if (this.connectTimeoutId !== null) {
      window.clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
  }

  private cleanupPeerOnly() {
    this.clearConnectTimeout();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  public disconnect() {
    this.cleanupPeerOnly();
    this.role = 'none';
    this.roomCode = '';
    this.callbacks.onStatusChange('idle', '', null);
  }
}

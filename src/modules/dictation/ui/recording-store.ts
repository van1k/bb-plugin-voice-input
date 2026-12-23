import type { VoiceTarget } from "../../../frontend/global-voice-session.ts";

export type RecordingMeta = {
  id: string;
  target: VoiceTarget | null;
  mimeType: string;
  durationMs: number;
  updatedAt: number;
};

export type StoredRecording = RecordingMeta & { chunks: ArrayBuffer[] };

export interface RecordingStore {
  append(meta: RecordingMeta, seq: number, bytes: ArrayBuffer): Promise<void>;
  remove(id: string): Promise<void>;
  loadAll(): Promise<StoredRecording[]>;
}

const DB_NAME = "bb-voice-input";
const META = "recordings";
const CHUNKS = "chunks";
const FLUSH_INTERVAL_MS = 5_000;

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

function chunkRange(id: string) {
  return IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
}

export class IndexedDbRecordingStore implements RecordingStore {
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META, { keyPath: "id" });
      request.result.createObjectStore(CHUNKS);
    };
    const opening = settle(request).then((db) => {
      const forget = () => { if (this.db === opening) this.db = null; };
      db.onversionchange = () => { db.close(); forget(); };
      // iOS drops the connection while the app is in the background.
      db.onclose = forget;
      return db;
    });
    opening.catch(() => { if (this.db === opening) this.db = null; });
    this.db = opening;
    return opening;
  }

  async append(meta: RecordingMeta, seq: number, bytes: ArrayBuffer) {
    const tx = (await this.open()).transaction([META, CHUNKS], "readwrite");
    tx.objectStore(META).put(meta);
    tx.objectStore(CHUNKS).put(bytes, [meta.id, seq]);
    await committed(tx);
  }

  async remove(id: string) {
    const tx = (await this.open()).transaction([META, CHUNKS], "readwrite");
    tx.objectStore(META).delete(id);
    tx.objectStore(CHUNKS).delete(chunkRange(id));
    await committed(tx);
  }

  async loadAll() {
    const tx = (await this.open()).transaction([META, CHUNKS], "readonly");
    const metas = await settle<RecordingMeta[]>(tx.objectStore(META).getAll());
    return await Promise.all(metas.map(async (meta) => ({
      ...meta,
      chunks: await settle<ArrayBuffer[]>(tx.objectStore(CHUNKS).getAll(chunkRange(meta.id))),
    })));
  }
}

/** Writes a running recording to the store piece by piece, so a crash or reload cannot erase it. */
export class RecordingAutosave {
  readonly id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  private pending: Blob[] = [];
  private seq = 0;
  private flushedAt = Date.now();
  private queue: Promise<void> = Promise.resolve();
  private readonly store: RecordingStore;
  private readonly target: VoiceTarget | null;
  private readonly mimeType: string;

  constructor(store: RecordingStore, target: VoiceTarget | null, mimeType: string) {
    this.store = store;
    this.target = target;
    this.mimeType = mimeType;
  }

  add(chunk: Blob, durationMs: number) {
    this.pending.push(chunk);
    if (Date.now() - this.flushedAt >= FLUSH_INTERVAL_MS) void this.flush(durationMs);
  }

  flush(durationMs: number): Promise<void> {
    this.flushedAt = Date.now();
    if (this.pending.length === 0) return this.queue;
    const blob = new Blob(this.pending);
    this.pending = [];
    const seq = this.seq++;
    const meta = { id: this.id, target: this.target, mimeType: this.mimeType, durationMs, updatedAt: this.flushedAt };
    // Storage may be full or unavailable; dictation itself must go on from memory.
    this.queue = this.queue
      .then(async () => this.store.append(meta, seq, await blob.arrayBuffer()))
      .catch((error) => console.warn("[voice-input] autosave failed", error));
    return this.queue;
  }

  discard() {
    this.pending = [];
    this.queue = this.queue
      .then(() => this.store.remove(this.id))
      .catch((error) => console.warn("[voice-input] autosave cleanup failed", error));
  }
}

import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Readable } from 'node:stream';
import { dirname, join } from 'node:path';

/** File contents, addressed by their SHA-256. Identical uploads are stored once. */
export interface BlobStore {
  put(data: Buffer): string;
  get(sha256: string): Buffer | undefined;
  delete(sha256: string): void;
  wipe(): void;
  /** Move a finished temp file into the store (large files: videos). */
  putFile(tempPath: string, sha256: string): string;
  /** Path on disk, when the store keeps files on disk. */
  pathOf(sha256: string): string | undefined;
  has(sha256: string): boolean;
}

export class UploadTooLargeError extends Error {
  readonly status = 413;
}

/** Streams a request body to a temp file while hashing it; stops at maxBytes. */
export async function streamToTemp(body: Readable, dir: string, maxBytes: number): Promise<{ path: string; size: number; sha256: string }> {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, `upload-${randomUUID()}`);
  const hash = createHash('sha256');
  const out = createWriteStream(path, { mode: 0o600 });
  let size = 0;
  try {
    for await (const chunk of body) {
      size += (chunk as Buffer).length;
      if (size > maxBytes) throw new UploadTooLargeError(`Bestand te groot (max ${Math.round(maxBytes / 1024 / 1024)} MB).`);
      hash.update(chunk as Buffer);
      if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
  } catch (err) {
    out.destroy();
    rmSync(path, { force: true });
    throw err;
  }
  return { path, size, sha256: hash.digest('hex') };
}

export function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

const SHA = /^[0-9a-f]{64}$/;

/** On disk: <dir>/<first 2 hex chars>/<sha256>. Only ever paths built from a validated hash. */
export class DiskBlobStore implements BlobStore {
  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  private path(hash: string): string {
    if (!SHA.test(hash)) throw new Error('Ongeldige bestandshash.');
    return join(this.dir, hash.slice(0, 2), hash);
  }

  put(data: Buffer): string {
    const hash = sha256(data);
    const file = this.path(hash);
    if (!existsSync(file)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, data, { mode: 0o600 });
    }
    return hash;
  }

  get(hash: string): Buffer | undefined {
    const file = this.path(hash);
    return existsSync(file) ? readFileSync(file) : undefined;
  }

  delete(hash: string): void {
    const file = this.path(hash);
    if (existsSync(file)) unlinkSync(file);
  }

  wipe(): void {
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
  }

  putFile(tempPath: string, hash: string): string {
    const file = this.path(hash);
    if (existsSync(file)) rmSync(tempPath, { force: true });
    else {
      mkdirSync(dirname(file), { recursive: true });
      renameSync(tempPath, file);
    }
    return hash;
  }

  pathOf(hash: string): string | undefined {
    const file = this.path(hash);
    return existsSync(file) ? file : undefined;
  }

  has(hash: string): boolean {
    return existsSync(this.path(hash));
  }

  size(hash: string): number | undefined {
    const file = this.pathOf(hash);
    return file ? statSync(file).size : undefined;
  }
}

/** For tests and in-memory databases. */
export class MemoryBlobStore implements BlobStore {
  private readonly blobs = new Map<string, Buffer>();
  put(data: Buffer): string {
    const hash = sha256(data);
    this.blobs.set(hash, Buffer.from(data));
    return hash;
  }
  get(hash: string): Buffer | undefined {
    return this.blobs.get(hash);
  }
  delete(hash: string): void {
    this.blobs.delete(hash);
  }
  wipe(): void {
    this.blobs.clear();
  }
  putFile(tempPath: string, hash: string): string {
    this.blobs.set(hash, readFileSync(tempPath));
    rmSync(tempPath, { force: true });
    return hash;
  }
  pathOf(): string | undefined {
    return undefined;
  }
  has(hash: string): boolean {
    return this.blobs.has(hash);
  }
  get size(): number {
    return this.blobs.size;
  }
}

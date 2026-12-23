import { EventEmitter } from 'events';

const StorageMock = jest.fn();
jest.mock('@google-cloud/storage', () => ({ Storage: StorageMock }));

type StorageModule = typeof import('./storage.service');

/**
 * Loads StorageService with a fresh StorageConfig built from `env`. The config
 * reads process.env at import time, so each load needs a clean module registry.
 */
function loadService(env: Record<string, string | undefined>): StorageModule {
  const saved = process.env;
  process.env = { ...saved };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    jest.resetModules();
    return require('./storage.service');
  } finally {
    process.env = saved;
  }
}

/** A fake GCS object whose write stream finishes or fails on end(). */
function fakeFile(outcome: 'finish' | Error) {
  const stream = new EventEmitter() as EventEmitter & { end: jest.Mock };
  stream.end = jest.fn(() => {
    setImmediate(() =>
      outcome === 'finish' ? stream.emit('finish') : stream.emit('error', outcome),
    );
  });
  const file = { createWriteStream: jest.fn(() => stream) };
  return { file, stream };
}

const baseEnv = {
  PROJECT_ID: 'test-project',
  STORAGE_MEDIA_BUCKET: 'test-bucket',
  PRIVATE_KEY: undefined,
  CLIENT_EMAIL: undefined,
};

describe('hasExplicitGcsCredentials', () => {
  const { hasExplicitGcsCredentials } = require('./storage-config');

  it('is true only when both key and email are real values', () => {
    expect(hasExplicitGcsCredentials({ private_key: 'k', client_email: 'e' })).toBe(true);
    expect(hasExplicitGcsCredentials({ private_key: 'k', client_email: undefined })).toBe(false);
    expect(hasExplicitGcsCredentials({ private_key: undefined, client_email: 'e' })).toBe(false);
    expect(hasExplicitGcsCredentials({ private_key: '', client_email: '' })).toBe(false);
  });

  it('treats template placeholders as missing', () => {
    expect(hasExplicitGcsCredentials({ private_key: '<key>', client_email: 'e' })).toBe(false);
    expect(hasExplicitGcsCredentials({ private_key: 'k', client_email: '<email>' })).toBe(false);
  });
});

describe('StorageService', () => {
  beforeEach(() => StorageMock.mockReset());

  it('uses Application Default Credentials when no key is configured', () => {
    const { StorageService } = loadService(baseEnv);
    new StorageService();
    expect(StorageMock).toHaveBeenCalledWith({ projectId: 'test-project' });
  });

  it('uses the configured key and unescapes its newlines', () => {
    const { StorageService } = loadService({
      ...baseEnv,
      PRIVATE_KEY: 'line1\\nline2',
      CLIENT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    });
    new StorageService();
    expect(StorageMock).toHaveBeenCalledWith({
      projectId: 'test-project',
      credentials: {
        client_email: 'sa@test.iam.gserviceaccount.com',
        private_key: 'line1\nline2',
      },
    });
  });

  it('refuses to start without a bucket', () => {
    const { StorageService } = loadService({ ...baseEnv, STORAGE_MEDIA_BUCKET: undefined });
    expect(() => new StorageService()).toThrow('STORAGE_MEDIA_BUCKET is not set');
  });

  describe('save', () => {
    function serviceWith(outcome: 'finish' | Error) {
      const { file, stream } = fakeFile(outcome);
      const bucket = { file: jest.fn(() => file) };
      StorageMock.mockImplementation(() => ({ bucket: jest.fn(() => bucket) }));
      const { StorageService } = loadService(baseEnv);
      return { service: new StorageService(), file, stream, bucket };
    }

    it('writes content type and metadata in one upload and resolves when it finishes', async () => {
      const { service, file, stream, bucket } = serviceWith('finish');
      const media = Buffer.from('pdf');

      await expect(
        service.save('public/r.pdf', 'application/pdf', media, [{ mediaId: 'r.pdf' }, { a: 'b' }]),
      ).resolves.toBe(true);

      expect(bucket.file).toHaveBeenCalledWith('public/r.pdf');
      expect(file.createWriteStream).toHaveBeenCalledWith({
        contentType: 'application/pdf',
        metadata: { metadata: { mediaId: 'r.pdf', a: 'b' } },
      });
      expect(stream.end).toHaveBeenCalledWith(media);
    });

    it('rejects when the upload fails', async () => {
      const { service } = serviceWith(new Error('403 Forbidden'));
      await expect(
        service.save('public/r.pdf', 'application/pdf', Buffer.from('x'), []),
      ).rejects.toThrow('403 Forbidden');
    });
  });
});

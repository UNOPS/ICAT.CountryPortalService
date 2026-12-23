import { StorageFile } from './storage-file';
import { DownloadResponse, Storage } from '@google-cloud/storage';
import { Injectable } from '@nestjs/common';
import StorageConfig, { hasExplicitGcsCredentials } from './storage-config';

@Injectable()
export class StorageService {
  private storage: Storage;
  private bucket: string;

  constructor() {
    if (!StorageConfig.mediaBucket) {
      throw new Error('STORAGE_MEDIA_BUCKET is not set');
    }

    this.storage = hasExplicitGcsCredentials()
      ? new Storage({
          projectId: StorageConfig.projectId,
          credentials: {
            client_email: StorageConfig.client_email,
            private_key: StorageConfig.private_key.replace(/\\n/g, '\n'),
          },
        })
      : new Storage({ projectId: StorageConfig.projectId });

    this.bucket = StorageConfig.mediaBucket;
  }

  /**
   * Uploads the object with its content type and custom metadata in one
   * request, and resolves only once the upload has finished, so callers see
   * upload errors instead of a premature success.
   */
  async save(
    path: string,
    contentType: string,
    media: Buffer,
    metadata: { [key: string]: string }[],
  ): Promise<boolean> {
    const object = metadata.reduce((obj, item) => Object.assign(obj, item), {});
    const file = this.storage.bucket(this.bucket).file(path);

    await new Promise<void>((resolve, reject) => {
      const stream = file.createWriteStream({
        contentType,
        metadata: { metadata: object },
      });
      stream.on('error', reject);
      stream.on('finish', () => resolve());
      stream.end(media);
    });

    return true;
  }

  async delete(path: string) {
    await this.storage.bucket(this.bucket).file(path).delete({ ignoreNotFound: true });
  }

  async get(path: string): Promise<StorageFile> {
    const fileResponse: DownloadResponse = await this.storage
      .bucket(this.bucket)
      .file(path)
      .download();
    const [buffer] = fileResponse;
    const storageFile = new StorageFile();
    storageFile.buffer = buffer;
    storageFile.metadata = new Map<string, string>();
    return storageFile;
  }

  async getWithMetaData(path: string): Promise<StorageFile> {
    const [metadata] = await this.storage.bucket(this.bucket).file(path).getMetadata();
    const fileResponse: DownloadResponse = await this.storage
      .bucket(this.bucket)
      .file(path)
      .download();
    const [buffer] = fileResponse;

    const storageFile = new StorageFile();
    storageFile.buffer = buffer;
    storageFile.metadata = new Map<string, any>(Object.entries(metadata || {}));
    storageFile.contentType = storageFile.metadata.get('contentType');
    return storageFile;
  }
}

import { openDB, DBSchema, IDBPDatabase } from 'idb';

export interface VideoFile {
  id: string;
  name: string;
  blob: Blob;
  size: number;
  type: string;
  duration?: number;
  resolution?: string;
  timestamp: number;
  batchId?: string;
}

export interface BrandingAsset {
  id: 'header' | 'footer';
  blob: Blob;
  type: string;
}

export interface ProcessedBatch {
  id: string;
  name: string;
  blob: Blob;
  timestamp: number;
  videoIds: string[];
}

interface VideoBatchDB extends DBSchema {
  videos: {
    key: string;
    value: VideoFile;
    indexes: { 'by-timestamp': number };
  };
  branding: {
    key: string;
    value: BrandingAsset;
  };
  outputs: {
    key: string;
    value: ProcessedBatch;
    indexes: { 'by-timestamp': number };
  };
}

const DATABASE_NAME = 'video-batch-pro-db';
const DATABASE_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<VideoBatchDB>>;

export const getDB = () => {
  if (!dbPromise) {
    dbPromise = openDB<VideoBatchDB>(DATABASE_NAME, DATABASE_VERSION, {
      upgrade(db) {
        const videoStore = db.createObjectStore('videos', { keyPath: 'id' });
        videoStore.createIndex('by-timestamp', 'timestamp');

        db.createObjectStore('branding', { keyPath: 'id' });

        const outputStore = db.createObjectStore('outputs', { keyPath: 'id' });
        outputStore.createIndex('by-timestamp', 'timestamp');
      },
    });
  }
  return dbPromise;
};

export const dbService = {
  async saveVideo(video: VideoFile) {
    const db = await getDB();
    await db.put('videos', video);
  },

  async getVideos() {
    const db = await getDB();
    return db.getAllFromIndex('videos', 'by-timestamp');
  },

  async deleteVideo(id: string) {
    const db = await getDB();
    await db.delete('videos', id);
  },

  async clearVideos() {
    const db = await getDB();
    await db.clear('videos');
  },

  async saveBranding(key: 'header' | 'footer', blob: Blob, type: string) {
    const db = await getDB();
    await db.put('branding', { id: key, blob, type });
  },

  async getBranding(key: 'header' | 'footer') {
    const db = await getDB();
    return db.get('branding', key);
  },

  async saveOutput(batch: ProcessedBatch) {
    const db = await getDB();
    await db.put('outputs', batch);
  },

  async getOutputs() {
    const db = await getDB();
    return db.getAllFromIndex('outputs', 'by-timestamp');
  },

  async deleteOutput(id: string) {
    const db = await getDB();
    await db.delete('outputs', id);
  }
};

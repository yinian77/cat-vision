import * as SQLite from 'expo-sqlite';

import type { Cat, CatPhoto } from '@/types/cat';

const DATABASE_NAME = 'catvision.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DATABASE_NAME).then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS cats (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS photos (
          id TEXT PRIMARY KEY,
          cat_id TEXT NOT NULL,
          image_path TEXT NOT NULL,
          sharpness REAL NOT NULL DEFAULT 0,
          brightness REAL NOT NULL DEFAULT 0,
          quality_ok INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          FOREIGN KEY(cat_id) REFERENCES cats(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_photos_cat_id ON photos(cat_id);
      `);
      return db;
    });
  }
  return dbPromise;
}

interface CatRow {
  id: string;
  name: string;
  created_at: number;
}

interface PhotoRow {
  id: string;
  cat_id: string;
  image_path: string;
  sharpness: number;
  brightness: number;
  quality_ok: number;
  created_at: number;
}

function toCat(row: CatRow): Cat {
  return { id: row.id, name: row.name, createdAt: row.created_at };
}

function toPhoto(row: PhotoRow): CatPhoto {
  return {
    id: row.id,
    catId: row.cat_id,
    imagePath: row.image_path,
    sharpness: row.sharpness,
    brightness: row.brightness,
    qualityOk: row.quality_ok === 1,
    createdAt: row.created_at,
  };
}

export async function listCats(): Promise<Cat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CatRow>(
    'SELECT * FROM cats ORDER BY created_at DESC'
  );
  return rows.map(toCat);
}

export async function createCat(name: string): Promise<Cat> {
  const db = await getDb();
  const cat: Cat = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    createdAt: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO cats (id, name, created_at) VALUES (?, ?, ?)',
    cat.id,
    cat.name,
    cat.createdAt
  );
  return cat;
}

export async function deleteCat(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM cats WHERE id = ?', id);
}

export async function listPhotos(catId: string): Promise<CatPhoto[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PhotoRow>(
    'SELECT * FROM photos WHERE cat_id = ? ORDER BY created_at DESC',
    catId
  );
  return rows.map(toPhoto);
}

export async function addPhoto(photo: CatPhoto): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO photos
      (id, cat_id, image_path, sharpness, brightness, quality_ok, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    photo.id,
    photo.catId,
    photo.imagePath,
    photo.sharpness,
    photo.brightness,
    photo.qualityOk ? 1 : 0,
    photo.createdAt
  );
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM photos WHERE id = ?', id);
}

/** 清空所有照片记录（保留猫咪档案），用于「清除缓存」。 */
export async function clearAllPhotos(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM photos');
}

/** 清空所有数据：照片记录 + 猫咪档案（保留表结构），用于「清除所有数据」。 */
export async function clearAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM photos');
    await db.runAsync('DELETE FROM cats');
  });
}

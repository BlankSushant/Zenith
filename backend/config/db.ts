import mongoose from 'mongoose';
import { env } from './env';
import { syncDatabaseIndexes } from '../services/dbStore';
import { ensureDemoUserAndSeed } from '../services/seedService';

export async function connectDatabase(): Promise<{ mode: 'mongodb' | 'mock' }> {
  if (env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI);
      console.log('[db] Connected to MongoDB via Mongoose');
      await syncDatabaseIndexes();
      await ensureDemoUserAndSeed();
      return { mode: 'mongodb' };
    } catch (err) {
      console.warn(
        '[db] Failed connecting to MONGODB_URI, falling back to Mongoose-validated mock store:',
        (err as Error).message
      );
    }
  } else {
    console.log(
      '[db] MONGODB_URI not set — using persistent Mongoose-validated mock store (.data/mock-db.json)'
    );
  }

  await ensureDemoUserAndSeed();
  return { mode: 'mock' };
}

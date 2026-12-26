import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  databasePath: path.resolve(
    __dirname,
    '..',
    process.env.DATABASE_PATH || './data/app.db'
  ),
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@careconnect.org').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin!2026',
};

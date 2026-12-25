import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Where the backend is checked out. Next to this repository by default. */
export const BACKEND_DIR = path.resolve(process.env.SP_BACKEND_DIR || path.join(root, '..', 's-back'));
export const DATABASE_URL = process.env.E2E_DATABASE_URL || 'postgresql://postgres:password@localhost:5432/salepilot_e2e';
export const API_PORT = Number(process.env.E2E_API_PORT) || 5610;
export const WEB_PORT = Number(process.env.E2E_WEB_PORT) || 5195;
export const API_URL = `http://localhost:${API_PORT}/api`;

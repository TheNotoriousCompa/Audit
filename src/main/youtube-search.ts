import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import isDev from 'electron-is-dev';
import { logToFile } from './logger';
import { killProcessTree } from './process-tree';
import type { OnlineSearchResponse } from '../types/electron';

const SEARCH_TIMEOUT_MS = 25_000;

function searchScriptPath(): string {
  if (isDev) return path.join(__dirname, '..', '..', 'python', 'search.py');
  const extra = path.join(process.resourcesPath, 'python', 'search.py');
  const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', 'python', 'search.py');
  return fs.existsSync(extra) ? extra : unpacked;
}

function pythonExecutable(): string {
  if (isDev) return 'python';
  return path.join(process.resourcesPath, 'python-runtime', 'python.exe');
}

export function searchYouTube(query: string, limit = 12): Promise<OnlineSearchResponse> {
  return new Promise((resolve) => {
    const clean = String(query || '').trim();
    if (!clean) {
      resolve({ success: false, results: [], error: 'Enter a search query or YouTube link' });
      return;
    }
    if (clean.length > 200 || clean.startsWith('-')) {
      resolve({ success: false, results: [], error: 'Invalid search query' });
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(clean) && !/^https?:\/\//i.test(clean)) {
      resolve({ success: false, results: [], error: 'Only http and https links are supported' });
      return;
    }

    const boundedLimit = Math.max(1, Math.min(24, Number(limit) || 12));
    const script = searchScriptPath();
    const python = pythonExecutable();
    logToFile(`[SEARCH] ${clean.slice(0, 120)} (limit ${boundedLimit})`);

    let settled = false;
    const finish = (result: OnlineSearchResponse) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const proc = spawn(python, [script, clean, String(boundedLimit)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        AUDIT_PACKAGED: isDev ? '0' : '1',
      },
    });

    let stdout = '';
    let stderr = '';
    proc.stdout.setEncoding('utf8');
    proc.stderr.setEncoding('utf8');
    proc.stdout.on('data', (chunk: string) => { stdout += chunk; });
    proc.stderr.on('data', (chunk: string) => { stderr += chunk; });

    const timer = setTimeout(() => {
      killProcessTree(proc);
      logToFile(`[SEARCH] timed out after ${SEARCH_TIMEOUT_MS}ms`);
      finish({ success: false, results: [], error: 'Search timed out' });
    }, SEARCH_TIMEOUT_MS);

    proc.on('error', (err) => {
      clearTimeout(timer);
      logToFile(`[SEARCH] spawn failed: ${err.message}`);
      finish({ success: false, results: [], error: 'Search engine failed to start' });
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (settled) return;
      const lines = stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const last = lines[lines.length - 1];
      if (!last) {
        logToFile(`[SEARCH] no output (code ${code}): ${stderr.slice(0, 400)}`);
        finish({ success: false, results: [], error: 'Search returned no results' });
        return;
      }
      try {
        const parsed = JSON.parse(last) as OnlineSearchResponse;
        if (!parsed || typeof parsed !== 'object') {
          finish({ success: false, results: [], error: 'Invalid search response' });
          return;
        }
        finish({
          success: Boolean(parsed.success),
          results: Array.isArray(parsed.results) ? parsed.results : [],
          error: typeof parsed.error === 'string' ? parsed.error : undefined,
        });
      } catch {
        logToFile(`[SEARCH] invalid JSON: ${last.slice(0, 300)}`);
        finish({ success: false, results: [], error: 'Search returned an invalid response' });
      }
    });
  });
}

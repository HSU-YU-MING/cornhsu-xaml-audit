import { readJson } from './screen.mjs';

try {
  if (!Array.isArray(readJson(process.argv[2], 'tool report')?.findings)) process.exitCode = 2;
} catch {
  process.exitCode = 2;
}

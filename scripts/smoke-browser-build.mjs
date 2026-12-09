import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const result = await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
});

if (
  result.outputFiles.length !== 1 ||
  !result.outputFiles[0].text.includes('createSpelledPitch') ||
  !result.outputFiles[0].text.includes('arrangeGuitar') ||
  !result.outputFiles[0].text.includes('harmonizeSATB') ||
  !result.outputFiles[0].text.includes('arrangeOrgan') ||
  !result.outputFiles[0].text.includes('exportMusicXml') ||
  !result.outputFiles[0].text.includes('exportMidi') ||
  !result.outputFiles[0].text.includes('generateStyledProgressions')
) {
  throw new Error('Browser bundle smoke test failed');
}

const minified = await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
  minify: true,
});
const text = minified.outputFiles[0]?.text ?? '';
const bytes = Buffer.byteLength(text);
const compressedBytes = gzipSync(text).length;
const MAX_MINIFIED_BYTES = 128 * 1024;
const MAX_GZIP_BYTES = 48 * 1024;

if (bytes > MAX_MINIFIED_BYTES || compressedBytes > MAX_GZIP_BYTES) {
  throw new Error(
    `Browser bundle budget exceeded: ${bytes} minified / ${compressedBytes} gzip bytes`,
  );
}

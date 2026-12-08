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
  !result.outputFiles[0].text.includes('arrangeOrgan')
) {
  throw new Error('Browser bundle smoke test failed');
}

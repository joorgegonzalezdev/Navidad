// Empaqueta la función (servidor + página) en dist/index.mjs y dist/function.zip
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const textoPublico = {
  name: 'texto-publico',
  setup(b) {
    b.onResolve({ filter: /\/public\// }, (a) => ({ path: path.resolve(a.resolveDir, a.path), namespace: 'texto' }));
    b.onLoad({ filter: /.*/, namespace: 'texto' }, async (a) => ({ contents: await readFile(a.path, 'utf8'), loader: 'text' }));
  },
};

await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['src/server.js'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'dist/index.mjs',
  plugins: [textoPublico],
  banner: {
    js: "import{createRequire as ___cr}from'module';import{fileURLToPath as ___f}from'url';import{dirname as ___d}from'path';const require=___cr(import.meta.url);const __filename=___f(import.meta.url);const __dirname=___d(__filename);",
  },
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
});

// Página estática para GitHub Pages (raíz del repo): mismo HTML con CSS y JS incrustados.
{
  const [pagina, estilos, app] = await Promise.all(
    ['public/index.html', 'public/styles.css', 'public/app.js'].map((f) => readFile(f, 'utf8')),
  );
  const html = pagina
    .replace('/*__ESTILOS__*/', () => estilos)
    .replace('/*__APP__*/', () => app.replace(/<\/script/gi, '<\\/script'));
  await writeFile('index.html', `<!-- Generado por scripts/build.mjs desde public/. No editar a mano. -->\n${html}`);
  await writeFile('.nojekyll', '');
  console.log('index.html (GitHub Pages) listo');
}

if (process.argv.includes('--zip')) {
  // Compress-Archive en Windows, zip en Unix
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-Command', "Compress-Archive -Path dist/index.mjs -DestinationPath dist/function.zip -Force"], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-j', '-q', 'dist/function.zip', 'dist/index.mjs'], { stdio: 'inherit' });
  }
  console.log('dist/function.zip listo');
}

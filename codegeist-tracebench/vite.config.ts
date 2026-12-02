import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
function buildScope(forgeBuild: boolean): Plugin {
  return {
    name: 'tracebench-build-scope',
    generateBundle(_options, bundle) {
      const dependencies = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const [id, module] of Object.entries(chunk.modules)) {
          if (!module.renderedLength) continue;
          const path = id.replace(/\\/g, '/');
          if (!path.includes('/node_modules/')) continue;
          const relative = path.split('/node_modules/').at(-1)!;
          const parts = relative.split('/');
          dependencies.add(parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]);
        }
      }
      if (!forgeBuild && dependencies.has('@forge/bridge')) throw new Error('Local preview unexpectedly includes the Forge Bridge SDK.');
      this.emitFile({ type: 'asset', fileName: 'build-scope.json', source: JSON.stringify({ mode: forgeBuild ? 'forge' : 'local', dependencies: [...dependencies].sort() }, null, 2) + '\n' });
    },
  };
}
export default defineConfig(({ mode }) => ({
  plugins: [react(), buildScope(mode === 'forge')], base: './', server: { port: 18743, strictPort: true },
  define: { __FORGE_BUILD__: mode === 'forge' },
  build: { outDir: mode === 'forge' ? 'integration/forge/ui-dist' : 'dist' },
}));

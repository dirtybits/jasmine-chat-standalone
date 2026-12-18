import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  base: './',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    lib: { entry:'src/index.tsx', name:'JasmineChat', formats:['iife'],
      fileName:() => 'jasmine-chat.js', cssFileName:'jasmine-chat' },
    license: { fileName: 'THIRD-PARTY.md' },
    sourcemap: false,
  },
  plugins: [{
    name:'local-fonts',
    generateBundle() {
      for (const font of ['geist', 'geist-mono']) {
        const dir = 'node_modules/@fontsource/' + font;
        this.emitFile({type:'asset',fileName:font+'-LICENSE.txt',source:readFileSync(dir+'/LICENSE')});
        for (const weight of font === 'geist' ? [400,500,600,700] : [400]) {
          const fileName = font+'-latin-'+weight+'-normal.woff2';
          this.emitFile({type:'asset',fileName,source:readFileSync(dir+'/files/'+fileName)});
        }
      }
      for (const file of ['LICENSE', 'NOTICE']) {
        this.emitFile({type:'asset',fileName:file+'.txt',source:readFileSync(file)});
      }
    },
  }],
});

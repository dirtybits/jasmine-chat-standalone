// Build a single offline demo. This never reads a customized start.js or any environment file.
import { readFileSync, writeFileSync } from 'node:fs';
const read = file => readFileSync('dist/' + file,'utf8');
const uri = (type, file) => 'data:' + type + ';base64,' + readFileSync('dist/' + file).toString('base64');
const css = read('page.css').replace(/url\(\.\/([a-z0-9-]+\.woff2)\)/g, (_,font) => 'url('+uri('font/woff2',font)+')');
const notices = ['NOTICE.txt','LICENSE.txt','geist-LICENSE.txt','geist-mono-LICENSE.txt','THIRD-PARTY.md']
  .map(read).join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;');
const preview = [
  '<!doctype html><html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\' data:; img-src data:; font-src data:; form-action \'none\'; base-uri \'none\'">',
  '<title>Jasmine Chat · Offline demo</title><style>',css,'</style></head><body><div id="chat"></div>',
  '<script type="text/plain" id="jasmine-flower.png">'+uri('image/png','jasmine-flower.png')+'</script>',
  '<script type="text/plain" id="jasmine-chat.css">'+uri('text/css','jasmine-chat.css')+'</script>',
  '<template id="licenses"><pre>'+notices+'</pre></template>',
  '<script data-offline-preview>',read('jasmine-chat.js').replace(/<\/script/gi,'<\\/script'),'</script>',
  '<script>JasmineChat.mount(document.getElementById("chat"),{mode:"demo"});</script>',
  '</body></html>',
].join('\n');
writeFileSync('dist/Jasmine-Preview.html',preview);

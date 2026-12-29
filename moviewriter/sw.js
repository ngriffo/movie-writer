// Generated with work/showcase/refresh-offline.py
const revision = "audit-20261229e";
const assets = [
  "/fonts/CormorantInfant-Italic.ttf",
  "/features/phone.css",
  "/features/phone.js",
  "/features/link-code.js",
  "/features/maker-links.js",
  "/features/qr.js",
  "/features/sides-link.js",
  "/features/writing-chrome.css",
  "/features/desk.css",
  "/features/writing-chrome.js",
  "/app-icons/192.png",
  "/app-icons/512.png",
  "/app-icons/apple-touch-icon.png",
  "/app-icons/movie-writer.svg",
  "/app-icons/toolbar-wordmark.png",
  "/app-icons/movie-maker.svg",
  "/app-icons/two-writers.svg",
  "/app-icons/movie-actor.svg",
  "/features/shot-list.css",
  "/features/shot-list.js",
  "/features/call-sheets.css",
  "/features/call-sheets.js",
  "/features/movie-maker.css",
  "/features/logo-morph.js",
  "/features/movie-maker.js",
  "/features/movie-actor.css",
  "/features/actor-study.js","/features/movie-actor.js",
  "/fonts/PublicSans-Print-Regular.ttf",
  "/fonts/PublicSans-Print-Bold.ttf",
  "/fonts/PublicSans-Print-SemiBold.ttf",
  "/fonts/PublicSans-VF.ttf",
  "/core.css",
  "/core.js",
  "/features/board.css",
  "/features/board.js",
  "/features/browser-help.js",
  "/features/browser-menus.css",
  "/features/browser-menus.js",
  "/features/browser-pdf.css",
  "/features/browser-pdf.js",
  "/features/pdf-export.js",
  "/features/write-together.js",
  "/features/demo-script.js",
  "/features/document-views.css",
  "/features/document-views.js",
  "/features/welcome.js",
  "/features/floating.js",
  "/features/panels.css",
  "/features/typewriter.js",
  "/features/images.js",
  "/features/importer.css",
  "/features/importer.js",
  "/features/pdf-import.js",
  "/features/other-formats.js",
  "/features/insights.css",
  "/features/insights.js",
  "/features/locked-pages.js",
  "/features/pagination.css",
  "/features/pagination.js",
  "/features/polish.css",
  "/features/polish.js",
  "/features/production.css",
  "/features/production.js",
  "/features/reference-pages.js",
  "/features/revisions.js",
  "/features/scene-takes-ui.css",
  "/features/scene-takes-ui.js",
  "/features/scene-takes.js",
  "/features/title-designer.css",
  "/features/title-designer.js",
  "/features/toolbar-customize.css",
  "/features/toolbar-customize.js",
  "/features/vision.css",
  "/features/vision.js",
  "/features/folder-save.js",
  "/features/workspace-panels.js",
  "/features/workspace-settings.css",
  "/features/workspace-settings.js",
  "/features/workspace.css",
  "/features/workspace.js",
  "/features/writersroom.css",
  "/features/type.css",
  "/features/writersroom.js",
  "/features/writing-pages.js",
  "/features/writing-preferences.js",
  "/fonts/PaperMono-VF.woff2",
  "/",
  "/manifest.webmanifest"
];
const lazyAssets = new Set(["/features/write-together.mjs", "/features/together-doc.mjs", "/features/together-link.mjs", "/features/write-together.css", "/vendor/together/together.mjs", "/vendor/together/LICENSE", "/features/scan-reader.mjs", "/features/shot-reader.mjs", "/features/hands-free.mjs", "/features/actor-voices.mjs", "/features/self-tape.mjs", "/vendor/tesseract/LICENSE", "/vendor/tesseract/eng.traineddata.gz", "/vendor/tesseract/tesseract-core-simd-lstm.js", "/vendor/tesseract/tesseract-core-simd-lstm.wasm", "/vendor/tesseract/tesseract.esm.min.js", "/vendor/tesseract/worker.min.js", "/vendor/tesseract/worker.min.js.LICENSE.txt", "/vendor/pdfjs/LICENSE", "/vendor/pdfjs/cmaps/78-EUC-H.bcmap", "/vendor/pdfjs/cmaps/78-EUC-V.bcmap", "/vendor/pdfjs/cmaps/78-H.bcmap", "/vendor/pdfjs/cmaps/78-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/78-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/78-V.bcmap", "/vendor/pdfjs/cmaps/78ms-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/78ms-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/83pv-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/90ms-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/90ms-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/90msp-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/90msp-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/90pv-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/90pv-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/Add-H.bcmap", "/vendor/pdfjs/cmaps/Add-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/Add-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/Add-V.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-0.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-1.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-2.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-3.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-4.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-5.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-6.bcmap", "/vendor/pdfjs/cmaps/Adobe-CNS1-UCS2.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-0.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-1.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-2.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-3.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-4.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-5.bcmap", "/vendor/pdfjs/cmaps/Adobe-GB1-UCS2.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-0.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-1.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-2.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-3.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-4.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-5.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-6.bcmap", "/vendor/pdfjs/cmaps/Adobe-Japan1-UCS2.bcmap", "/vendor/pdfjs/cmaps/Adobe-Korea1-0.bcmap", "/vendor/pdfjs/cmaps/Adobe-Korea1-1.bcmap", "/vendor/pdfjs/cmaps/Adobe-Korea1-2.bcmap", "/vendor/pdfjs/cmaps/Adobe-Korea1-UCS2.bcmap", "/vendor/pdfjs/cmaps/B5-H.bcmap", "/vendor/pdfjs/cmaps/B5-V.bcmap", "/vendor/pdfjs/cmaps/B5pc-H.bcmap", "/vendor/pdfjs/cmaps/B5pc-V.bcmap", "/vendor/pdfjs/cmaps/CNS-EUC-H.bcmap", "/vendor/pdfjs/cmaps/CNS-EUC-V.bcmap", "/vendor/pdfjs/cmaps/CNS1-H.bcmap", "/vendor/pdfjs/cmaps/CNS1-V.bcmap", "/vendor/pdfjs/cmaps/CNS2-H.bcmap", "/vendor/pdfjs/cmaps/CNS2-V.bcmap", "/vendor/pdfjs/cmaps/ETHK-B5-H.bcmap", "/vendor/pdfjs/cmaps/ETHK-B5-V.bcmap", "/vendor/pdfjs/cmaps/ETen-B5-H.bcmap", "/vendor/pdfjs/cmaps/ETen-B5-V.bcmap", "/vendor/pdfjs/cmaps/ETenms-B5-H.bcmap", "/vendor/pdfjs/cmaps/ETenms-B5-V.bcmap", "/vendor/pdfjs/cmaps/EUC-H.bcmap", "/vendor/pdfjs/cmaps/EUC-V.bcmap", "/vendor/pdfjs/cmaps/Ext-H.bcmap", "/vendor/pdfjs/cmaps/Ext-RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/Ext-RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/Ext-V.bcmap", "/vendor/pdfjs/cmaps/GB-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GB-EUC-V.bcmap", "/vendor/pdfjs/cmaps/GB-H.bcmap", "/vendor/pdfjs/cmaps/GB-V.bcmap", "/vendor/pdfjs/cmaps/GBK-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GBK-EUC-V.bcmap", "/vendor/pdfjs/cmaps/GBK2K-H.bcmap", "/vendor/pdfjs/cmaps/GBK2K-V.bcmap", "/vendor/pdfjs/cmaps/GBKp-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GBKp-EUC-V.bcmap", "/vendor/pdfjs/cmaps/GBT-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GBT-EUC-V.bcmap", "/vendor/pdfjs/cmaps/GBT-H.bcmap", "/vendor/pdfjs/cmaps/GBT-V.bcmap", "/vendor/pdfjs/cmaps/GBTpc-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GBTpc-EUC-V.bcmap", "/vendor/pdfjs/cmaps/GBpc-EUC-H.bcmap", "/vendor/pdfjs/cmaps/GBpc-EUC-V.bcmap", "/vendor/pdfjs/cmaps/H.bcmap", "/vendor/pdfjs/cmaps/HKdla-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKdla-B5-V.bcmap", "/vendor/pdfjs/cmaps/HKdlb-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKdlb-B5-V.bcmap", "/vendor/pdfjs/cmaps/HKgccs-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKgccs-B5-V.bcmap", "/vendor/pdfjs/cmaps/HKm314-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKm314-B5-V.bcmap", "/vendor/pdfjs/cmaps/HKm471-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKm471-B5-V.bcmap", "/vendor/pdfjs/cmaps/HKscs-B5-H.bcmap", "/vendor/pdfjs/cmaps/HKscs-B5-V.bcmap", "/vendor/pdfjs/cmaps/Hankaku.bcmap", "/vendor/pdfjs/cmaps/Hiragana.bcmap", "/vendor/pdfjs/cmaps/KSC-EUC-H.bcmap", "/vendor/pdfjs/cmaps/KSC-EUC-V.bcmap", "/vendor/pdfjs/cmaps/KSC-H.bcmap", "/vendor/pdfjs/cmaps/KSC-Johab-H.bcmap", "/vendor/pdfjs/cmaps/KSC-Johab-V.bcmap", "/vendor/pdfjs/cmaps/KSC-V.bcmap", "/vendor/pdfjs/cmaps/KSCms-UHC-H.bcmap", "/vendor/pdfjs/cmaps/KSCms-UHC-HW-H.bcmap", "/vendor/pdfjs/cmaps/KSCms-UHC-HW-V.bcmap", "/vendor/pdfjs/cmaps/KSCms-UHC-V.bcmap", "/vendor/pdfjs/cmaps/KSCpc-EUC-H.bcmap", "/vendor/pdfjs/cmaps/KSCpc-EUC-V.bcmap", "/vendor/pdfjs/cmaps/Katakana.bcmap", "/vendor/pdfjs/cmaps/LICENSE", "/vendor/pdfjs/cmaps/NWP-H.bcmap", "/vendor/pdfjs/cmaps/NWP-V.bcmap", "/vendor/pdfjs/cmaps/RKSJ-H.bcmap", "/vendor/pdfjs/cmaps/RKSJ-V.bcmap", "/vendor/pdfjs/cmaps/Roman.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UCS2-H.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UCS2-V.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF16-H.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF16-V.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF8-H.bcmap", "/vendor/pdfjs/cmaps/UniCNS-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/UniGB-UCS2-H.bcmap", "/vendor/pdfjs/cmaps/UniGB-UCS2-V.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF16-H.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF16-V.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF8-H.bcmap", "/vendor/pdfjs/cmaps/UniGB-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UCS2-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UCS2-HW-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UCS2-HW-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UCS2-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF16-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF16-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF8-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF16-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF16-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF8-H.bcmap", "/vendor/pdfjs/cmaps/UniJIS2004-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/UniJISPro-UCS2-HW-V.bcmap", "/vendor/pdfjs/cmaps/UniJISPro-UCS2-V.bcmap", "/vendor/pdfjs/cmaps/UniJISPro-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/UniJISX0213-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniJISX0213-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniJISX02132004-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniJISX02132004-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniKS-UCS2-H.bcmap", "/vendor/pdfjs/cmaps/UniKS-UCS2-V.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF16-H.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF16-V.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF32-H.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF32-V.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF8-H.bcmap", "/vendor/pdfjs/cmaps/UniKS-UTF8-V.bcmap", "/vendor/pdfjs/cmaps/V.bcmap", "/vendor/pdfjs/cmaps/WP-Symbol.bcmap", "/vendor/pdfjs/pdf.min.mjs", "/vendor/pdfjs/pdf.worker.min.mjs", "/vendor/pdfjs/standard_fonts/FoxitDingbats.pfb", "/vendor/pdfjs/standard_fonts/FoxitFixed.pfb", "/vendor/pdfjs/standard_fonts/FoxitFixedBold.pfb", "/vendor/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb", "/vendor/pdfjs/standard_fonts/FoxitFixedItalic.pfb", "/vendor/pdfjs/standard_fonts/FoxitSerif.pfb", "/vendor/pdfjs/standard_fonts/FoxitSerifBold.pfb", "/vendor/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb", "/vendor/pdfjs/standard_fonts/FoxitSerifItalic.pfb", "/vendor/pdfjs/standard_fonts/FoxitSymbol.pfb", "/vendor/pdfjs/standard_fonts/LICENSE_FOXIT", "/vendor/pdfjs/standard_fonts/LICENSE_LIBERATION", "/vendor/pdfjs/standard_fonts/LiberationSans-Bold.ttf", "/vendor/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf", "/vendor/pdfjs/standard_fonts/LiberationSans-Italic.ttf", "/vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf", "/vendor/pdfjs/wasm/LICENSE_JBIG2", "/vendor/pdfjs/wasm/LICENSE_OPENJPEG", "/vendor/pdfjs/wasm/LICENSE_PDFJS_JBIG2", "/vendor/pdfjs/wasm/LICENSE_PDFJS_OPENJPEG", "/vendor/pdfjs/wasm/LICENSE_PDFJS_QCMS", "/vendor/pdfjs/wasm/LICENSE_PDFJS_QUICKJS", "/vendor/pdfjs/wasm/LICENSE_QCMS", "/vendor/pdfjs/wasm/LICENSE_QUICKJS", "/vendor/pdfjs/wasm/jbig2.wasm", "/vendor/pdfjs/wasm/jbig2_nowasm_fallback.js", "/vendor/pdfjs/wasm/openjpeg.wasm", "/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js", "/vendor/pdfjs/wasm/qcms_bg.wasm", "/vendor/pdfjs/wasm/quickjs-eval.js", "/vendor/pdfjs/wasm/quickjs-eval.wasm"]);
// END GENERATED
const prefix = 'movie-writer-shell:';
const cacheName = prefix + revision;
const knownAssets = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(path => new Request(path, {cache: 'reload', credentials: 'omit'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
    // someone who opened an invitation on an older copy of the page: open it again on this one
    if(old.length) for(const page of await self.clients.matchAll({type: 'window'})){
      const at = new URL(page.url); if(['/', '/index.html'].includes(at.pathname) && /^#(write=|sides=|[a-z2-9]{4}-)/i.test(at.hash) && at.search !== '?write') page.navigate('/?write' + at.hash).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const editor = request.mode === 'navigate' && ['/', '/index', '/index.html'].includes(url.pathname);
  const optional = lazyAssets.has(url.pathname) && !url.search;
  if (!editor && !optional && (url.search || !knownAssets.has(url.pathname))) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(editor ? '/' : url.pathname);
    if (response) return response;
    const fresh = await fetch(request);
    if (optional && fresh.ok && fresh.type === 'basic') await cache.put(url.pathname, fresh.clone());
    return fresh;
  })());
});

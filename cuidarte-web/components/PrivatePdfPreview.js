"use client";

import { useEffect, useRef, useState } from 'react';
import { fetchDocument } from '@/lib/api';

export default function PrivatePdfPreview({ endpoint }) {
  const [document, setDocument] = useState(null);
  const [page, setPage] = useState(1);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState('');
  const canvas = useRef(null);

  useEffect(() => {
    const request = new AbortController();
    let loadingTask;
    setDocument(null);
    setPage(1);
    setError('');
    setRendering(true);
    async function load() {
      const [pdfjs, response] = await Promise.all([
        import('pdfjs-dist/build/pdf.mjs'), fetchDocument(endpoint, { signal: request.signal }),
      ]);
      const data = new Uint8Array(await response.arrayBuffer());
      if (request.signal.aborted) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      loadingTask = pdfjs.getDocument({ data, enableXfa: false, isEvalSupported: false, useSystemFonts: true, stopAtErrors: true, useWasm: false, maxImageSize: 8_000_000 });
      const source = await loadingTask.promise;
      if (!request.signal.aborted) setDocument({ source, excludeAnnotations: pdfjs.AnnotationMode.DISABLE });
    }
    load().catch(() => { if (!request.signal.aborted) { setError('No se pudo abrir la vista previa. Podés descargar el PDF original.'); setRendering(false); } });
    return () => {
      request.abort();
      loadingTask?.destroy().catch(() => {});
    };
  }, [endpoint]);

  useEffect(() => {
    if (!document) return;
    let cancelled = false;
    let renderTask;
    setRendering(true);
    setError('');
    async function draw() {
      const source = await document.source.getPage(page);
      if (cancelled || !canvas.current) return;
      const natural = source.getViewport({ scale: 1 });
      const viewport = source.getViewport({ scale: Math.min(1.8, 1100 / natural.width, 1450 / natural.height) });
      const frame = canvas.current;
      frame.width = Math.ceil(viewport.width);
      frame.height = Math.ceil(viewport.height);
      renderTask = source.render({ canvas: frame, viewport, annotationMode: document.excludeAnnotations });
      await renderTask.promise;
    }
    draw().catch(() => { if (!cancelled) setError('No se pudo visualizar esta página.'); })
      .finally(() => { if (!cancelled) setRendering(false); });
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [document, page]);

  return <section aria-label="Vista previa del PDF" className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {rendering && <p role="status" className="text-sm text-slate-600">Preparando vista previa…</p>}
    {document && <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
      <button type="button" disabled={page === 1 || rendering} onClick={() => setPage(page - 1)} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-40">Anterior</button>
      <span aria-live="polite">{page} de {document.source.numPages}</span>
      <button type="button" disabled={page === document.source.numPages || rendering} onClick={() => setPage(page + 1)} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-40">Siguiente</button>
    </div>}
    <canvas ref={canvas} role="img" aria-label={`Página ${page} del PDF`} className={`mx-auto h-auto max-w-full border bg-white ${rendering || error ? 'hidden' : 'block'}`} />
  </section>;
}

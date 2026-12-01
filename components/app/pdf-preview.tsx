"use client";

import { useEffect, useState } from "react";
import { LoadingIndicator } from "@/components/m3";

/**
 * Renders a PDF as page images with pdf.js, so the preview fits the screen
 * exactly on every device (browser PDF viewers zoom/crop inside iframes on phones).
 */
export function PdfPreview({ file, maxPages = 3 }: { file: Blob | null; maxPages?: number }) {
    const [pages, setPages] = useState<string[]>([]);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!file) return;
        let alive = true;
        (async () => {
            try {
                const pdfjs = await import("pdfjs-dist");
                // Worker is served from /public (copied from pdfjs-dist; keep versions in sync).
                pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
                const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
                const out: string[] = [];
                const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
                for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
                    const page = await doc.getPage(n);
                    const viewport = page.getViewport({ scale });
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.floor(viewport.width);
                    canvas.height = Math.floor(viewport.height);
                    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
                    out.push(canvas.toDataURL("image/png"));
                }
                if (alive) {
                    setPages(out);
                    setError(false);
                }
            } catch {
                if (alive) setError(true);
            }
        })();
        return () => {
            alive = false;
        };
    }, [file, maxPages]);

    if (error) return <p className="p-6 text-center type-body-m text-on-surface-variant">Couldn&rsquo;t draw the preview. Use “Full size” to open the PDF.</p>;
    if (!pages.length)
        return (
            <div className="flex aspect-[210/297] w-full items-center justify-center bg-white">
                <LoadingIndicator />
            </div>
        );
    return (
        <div className="space-y-3 bg-surface-container p-3">
            {pages.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt={`Invoice preview, page ${i + 1}`} className="block w-full rounded-sm bg-white shadow-soft" />
            ))}
        </div>
    );
}

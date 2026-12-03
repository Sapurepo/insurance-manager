import type { PdfPage } from "@insurance/domain/disclosure";

/** 비밀번호가 필요하거나 틀렸다. */
export class PdfPasswordError extends Error {}

/**
 * PDF 에서 글자 조각과 좌표를 꺼낸다. 브라우저 안에서만 처리하고 파일·비밀번호를 어디에도 보내거나 저장하지 않는다.
 * pdf.js 는 PDF 를 고를 때만 불러온다.
 */
export async function readPdfPages(
  file: File,
  password?: string,
): Promise<PdfPage[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), password });
  const doc = await task.promise.catch((e: Error) => {
    throw e.name === "PasswordException" ? new PdfPasswordError() : e;
  });
  try {
    const pages: PdfPage[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      pages.push({
        items: items.flatMap((it) =>
          "str" in it
            ? [
                {
                  s: it.str,
                  x: it.transform[4],
                  y: it.transform[5],
                  w: it.width,
                  h: it.height || Math.abs(it.transform[3]),
                  rotated: Math.abs(it.transform[1]) > 0.01,
                },
              ]
            : [],
        ),
      });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

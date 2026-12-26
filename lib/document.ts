import { strFromU8, unzipSync } from 'fflate';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Resume } from './profile';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type DocumentText = { text: string; links: string[] };

const MAX_PAGES = 10;
const MAX_XML_BYTES = 20 * 1024 * 1024;

/** Reads a resume's text and links, entirely on the device. */
export async function readDocument(file: Resume): Promise<DocumentText> {
  const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0));
  const name = file.name.toLowerCase();
  if (!name.endsWith('.pdf') && !name.endsWith('.docx')) throw new Error('Only PDF and DOCX resumes can be read');

  let result: DocumentText;
  try {
    result = name.endsWith('.pdf') ? await readPdf(bytes) : readDocx(bytes);
  } catch (error) {
    console.warn('Could not read resume:', error);
    throw new Error('That file could not be opened. It may be damaged or password protected');
  }
  if (result.text.trim().length < 40) throw new Error('No text found. The resume may be a scanned image');
  return result;
}

async function readPdf(data: Uint8Array): Promise<DocumentText> {
  const task = pdfjs.getDocument({ data });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    const links: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      pages.push(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
      for (const { url } of await page.getAnnotations()) if (typeof url === 'string') links.push(url);
    }
    return { text: pages.join('\n'), links };
  } finally {
    await task.destroy();
  }
}

function readDocx(data: Uint8Array): DocumentText {
  const wanted = ['word/document.xml', 'word/_rels/document.xml.rels'];
  const files = unzipSync(data, { filter: (f) => wanted.includes(f.name) && f.originalSize < MAX_XML_BYTES });
  const parse = (path: string) => {
    const file = files[path];
    return file && new DOMParser().parseFromString(strFromU8(file), 'application/xml');
  };
  const body = parse(wanted[0]!);
  if (!body) throw new Error('No document text');

  const paragraphs = [...body.getElementsByTagName('w:p')].map((p) =>
    [...p.getElementsByTagName('*')]
      .map((el) => (el.tagName === 'w:t' ? el.textContent : el.tagName === 'w:tab' ? '\t' : el.tagName === 'w:br' ? '\n' : ''))
      .join(''),
  );
  const links = [...(parse(wanted[1]!)?.getElementsByTagName('Relationship') ?? [])]
    .filter((r) => r.getAttribute('TargetMode') === 'External')
    .map((r) => r.getAttribute('Target') ?? '');
  return { text: paragraphs.join('\n'), links };
}

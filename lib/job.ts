const MAX_DESCRIPTION = 4000;

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

function fromHtml(html: string): string {
  return clean(new DOMParser().parseFromString(html.replace(/<(br|\/p|\/li|\/h\d)/gi, ' <$1'), 'text/html').body.textContent ?? '');
}

/** Job sites describe the role in a standard hidden block for search engines. */
function fromStructuredData(): string {
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent ?? '');
      const items = [data, data?.['@graph']].flat().filter(Boolean);
      const job = items.find((item) => [item['@type']].flat().includes('JobPosting'));
      if (!job) continue;
      return [
        `Title: ${clean(String(job.title ?? ''))}`,
        `Company: ${clean(String(job.hiringOrganization?.name ?? ''))}`,
        `Description: ${fromHtml(String(job.description ?? '')).slice(0, MAX_DESCRIPTION)}`,
      ].join('\n');
    } catch {
      // Not valid JSON, so try the next one.
    }
  }
  return '';
}

/** The job this page is about, from its visible text. Never includes the link or typed values. */
export function readJob(): string {
  const structured = fromStructuredData();
  if (structured) return structured;

  const heading = clean([...document.querySelectorAll('h1')].map((h) => h.textContent ?? '').join(' | ')).slice(0, 300);
  const site = document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content ?? '';
  const description = [...document.querySelectorAll<HTMLElement>('[class*=description i], [id*=description i], article')]
    .filter((el) => !el.querySelector('input, textarea, select') && el.checkVisibility())
    .map((el) => clean(el.innerText))
    .sort((a, b) => b.length - a.length)[0];
  return [
    `Page title: ${clean(document.title).slice(0, 200)}`,
    heading && `Heading: ${heading}`,
    site && `Site: ${clean(site).slice(0, 100)}`,
    description && description.length > 200 && `Description: ${description.slice(0, MAX_DESCRIPTION)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

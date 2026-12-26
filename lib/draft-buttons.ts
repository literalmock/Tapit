import { browser } from 'wxt/browser';
import type { DraftRequest, DraftResponse } from './draft';
import type { Draftable } from './fill';
import { readJob } from './job';

const MAX_AUTOMATIC = 3;
const SHORTER = 'Make it about half as long, keeping the strongest facts.';

type DraftChange = Pick<DraftRequest, 'consent' | 'note' | 'current'>;

// Kept for as long as the page lives, so tapping again replaces the old buttons.
const shared = globalThis as { tapitDrafts?: AbortController };

/** Puts a "Draft with AI" button by each box. With `automatic`, starts writing in the first few. */
export function offerDrafts(boxes: Draftable[], automatic: boolean): void {
  shared.tapitDrafts?.abort();
  const all = (shared.tapitDrafts = new AbortController());
  const panels = boxes.map((box) => new DraftPanel(box, all.signal));
  if (automatic) void panels.slice(0, MAX_AUTOMATIC).reduce((done, p) => done.then(() => p.draft()), Promise.resolve());
}

const STYLE = `
  :host { all: initial; position: fixed; z-index: 2147483646; }
  div { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 6px; font: 500 13px/1.4 system-ui, sans-serif; color: #1f1d3d; }
  .card { background: #fffaf0; border: 1px solid #d9d8ee; border-radius: 12px; padding: 12px 14px; max-width: 340px; box-shadow: 0 8px 24px #1f1d3d33; }
  .card p { margin: 0 0 4px; font-weight: 400; flex: 1 1 100%; }
  .note { background: #fffaf0; border: 1px solid #d9d8ee; border-radius: 8px; padding: 5px 10px; }
  button { font: inherit; padding: 5px 11px; border-radius: 8px; border: 1px solid #c9c7e6; background: #fff; color: inherit; cursor: pointer; }
  button.main { background: #4b45b2; border-color: #4b45b2; color: #fff; }
  form { display: flex; gap: 6px; flex: 1 1 100%; margin: 0; }
  input { all: unset; box-sizing: border-box; flex: 1; min-width: 0; font: 400 13px/1.4 system-ui, sans-serif; padding: 5px 10px; border: 1px solid #c9c7e6; border-radius: 8px; background: #fff; color: #1f1d3d; cursor: text; }
  input::placeholder { color: #6d6a90; }
  .card.edit { width: min(400px, 90vw); max-width: none; box-sizing: border-box; padding: 8px; }
  button.close { width: 24px; height: 24px; padding: 0; border-radius: 50%; line-height: 1; }
  .card { position: relative; }
  .card .close { position: absolute; top: -12px; right: -12px; }
  button:focus-visible, input:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
`;

class DraftPanel {
  private readonly host = document.createElement('tapit-draft');
  // Closed, so the page can't press these buttons or read what they say.
  private readonly root = this.host.attachShadow({ mode: 'closed' });
  private readonly body = document.createElement('div');
  /** Drafts replaced so far, so a change can be undone. */
  private readonly history: string[] = [];
  private readonly closing = new AbortController();
  /** Set once the user closes this panel, or a new tap replaces it. */
  private readonly closed: AbortSignal;

  constructor(
    private readonly box: Draftable,
    replaced: AbortSignal,
  ) {
    const signal = (this.closed = AbortSignal.any([replaced, this.closing.signal]));
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root.append(style, this.body);
    // Keeps typing in the note from setting off the page's own keyboard shortcuts.
    for (const name of ['keydown', 'keypress', 'keyup', 'input']) this.root.addEventListener(name, (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (event) => {
      const { key, isComposing, isTrusted } = event as KeyboardEvent;
      if (key === 'Escape' && !isComposing && isTrusted) this.close();
    });
    document.documentElement.append(this.host);
    this.showStart();

    const place = () => this.place();
    addEventListener('scroll', place, { capture: true, passive: true, signal });
    addEventListener('resize', place, { signal });
    // Catches the page moving things around, or removing the box.
    const timer = setInterval(place, 400);
    signal.addEventListener('abort', () => {
      clearInterval(timer);
      this.host.remove();
    });
  }

  /** Removes the panel but leaves the text in the box alone. */
  private close(): void {
    this.closing.abort();
    this.box.el.focus({ preventScroll: true });
  }

  /** Keeps the panel above the top right corner of its box. */
  private place(): void {
    const box = this.box.el.getBoundingClientRect();
    const inView = this.box.el.isConnected && box.width > 0 && box.bottom > 0 && box.top < innerHeight;
    this.host.style.display = inView ? 'block' : 'none';
    if (!inView) return;
    const above = box.top - this.host.offsetHeight - 6;
    this.host.style.top = `${above > 12 ? above : box.top + 6}px`;
    this.host.style.right = `${Math.max(16, document.documentElement.clientWidth - box.right)}px`;
  }

  private show(className: string, ...children: Node[]): void {
    const close = this.button('×', () => this.close());
    close.className = 'close';
    close.title = 'Close';
    close.setAttribute('aria-label', 'Close');
    this.body.className = className;
    this.body.replaceChildren(...children, close);
    this.place();
  }

  private button(label: string, onClick: () => void, main = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (main) button.className = 'main';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      // Only a real click counts, never one made by the page's own code.
      if (event.isTrusted) onClick();
    });
    return button;
  }

  private text(tag: 'p' | 'span', content: string, className = ''): HTMLElement {
    const el = document.createElement(tag);
    el.textContent = content;
    el.className = className;
    return el;
  }

  private showStart(): void {
    this.show(
      '',
      this.button('Add a note', () => {
        const form = this.noteForm('What should it mention?', 'Draft', (note) => void this.draft({ note }));
        this.show('card edit', form, this.button('Cancel', () => this.showStart()));
        form.querySelector('input')?.focus();
      }),
      this.button('✨ Draft with AI', () => void this.draft(), true),
    );
  }

  private noteForm(placeholder: string, action: string, onSend: (note: string) => void): HTMLFormElement {
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.placeholder = placeholder;
    input.setAttribute('aria-label', placeholder);
    input.maxLength = 500;
    const send = () => (input.value.trim() ? onSend(input.value.trim()) : input.focus());
    input.addEventListener('keydown', (event) => {
      // Ignores Enter while it is choosing a word, as in Hindi or Japanese typing.
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (event.isTrusted) send();
    });
    form.addEventListener('submit', (event) => event.preventDefault());
    form.append(input, this.button(action, send, true));
    return form;
  }

  private showConsent(extra: DraftChange): void {
    this.show(
      'card',
      this.text('p', '👋 Heads up! To write this, Groq gets the question, the job details on this page, and your saved summary, experience, projects, skills, certifications, achievements, activities, About me and any note you add.'),
      this.text('p', 'Your name, contact details, date of birth and salary are left out. It uses your own API key, and we never see any of it.'),
      this.button('Cancel', () => this.showStart()),
      this.button('Send and draft', () => void this.draft({ ...extra, consent: true }), true),
    );
  }

  private showDone(): void {
    const current = () => this.box.el.value;
    const undo = this.button('Undo', () => {
      this.box.write(this.history.pop()!);
      this.showDone();
    });
    this.show(
      'card edit',
      this.noteForm('Change something, like "add my website"', 'Refine', (note) => void this.draft({ note, current: current() })),
      ...(this.history.length > 0 ? [undo] : []),
      this.button('Shorter', () => void this.draft({ note: SHORTER, current: current() })),
      this.button('Try again', () => void this.draft()),
      this.button('Save answer', () => void this.save()),
    );
  }

  private showError(message: string, retry: DraftChange): void {
    const back = this.button('Back', () => (this.box.el.value ? this.showDone() : this.showStart()));
    this.show('', this.text('span', `${message}.`, 'note'), back, this.button('Try again', () => void this.draft(retry)));
  }

  async draft(change: DraftChange = {}): Promise<void> {
    if (this.closed.aborted) return;
    const { el, question, write } = this.box;
    const before = el.value;
    this.show('', this.text('span', 'Writing…', 'note'));
    const request: DraftRequest = {
      type: 'draft',
      question,
      hint: el.placeholder.slice(0, 500),
      maxLength: Math.max(0, el.maxLength),
      job: readJob(),
      ...change,
    };
    const response: DraftResponse = await this.send<DraftResponse>(request);
    // Closing while it writes means the draft isn't wanted.
    if (this.closed.aborted) return;
    if (response.needsConsent) return this.showConsent(change);
    if (!response.text) return this.showError(response.error ?? 'No draft came back', change);
    // Never replaces something typed while waiting.
    if (el.value !== before) return this.showError('You typed here, so the draft was dropped', change);
    if (before.trim()) this.history.push(before);
    write(response.text);
    this.showDone();
  }

  private async save(): Promise<void> {
    const answer = this.box.el.value.trim();
    if (!answer) return;
    const reply = await this.send<{ error?: string } | undefined>({ type: 'save-answer', question: this.box.question, answer });
    this.show('', this.text('span', reply?.error ? `${reply.error}.` : 'Saved for next time.', 'note'));
    setTimeout(() => this.showDone(), 1500);
  }

  private async send<T>(message: unknown): Promise<T | { error: string }> {
    try {
      return await browser.runtime.sendMessage(message);
    } catch {
      return { error: 'Tapit was updated. Reload this page' };
    }
  }
}

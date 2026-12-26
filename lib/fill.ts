import type { Question, Target } from './ai';
import { addTags, choose, isTextInput, isUnchosen, plainText, surroundings, TRIGGERS } from './dropdown';
import {
  assignEntries,
  byMostRecent,
  entryValues,
  namedProjects,
  partOf,
  sectionFromName,
  sectionOf,
  type Section,
} from './entries';
import {
  formatDate,
  isAboutSomeoneElse,
  isAccepted,
  matchAnswer,
  matchField,
  matchOption,
  normalize,
  spelledDates,
  wantsResume,
} from './match';
import { holdsSeveral, isListKey, itemsOf, splitItems, valueFor, type FieldKey, type ListKey, type Profile, type Resume } from './profile';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Status = 'filled' | 'ai' | 'review';
/** A question Tapit left blank. `saved` means the user has an answer but it couldn't be entered. */
export type Missed = { label: string; options: string[]; site: string; saved: boolean };
export type FillResult = Record<Status, number> & { error?: string; missed: Missed[]; done: string[] };

const SKIPPED_TYPES = new Set(['hidden', 'password', 'submit', 'button', 'reset', 'image', 'search', 'range', 'color']);

/** Every control in page order, with the experience or project section it sits under, if any. */
function findControls(
  root: Document | ShadowRoot,
  found = new Map<HTMLElement, Section | undefined>(),
  outer?: Section,
): Map<HTMLElement, Section | undefined> {
  let section = outer;
  for (const el of root.querySelectorAll('*')) {
    if (el.matches('input, textarea, select')) {
      found.set(el as Control, sectionFromName((el as Control).name) ?? sectionFromName(el.id) ?? section);
    } else if (el.matches(TRIGGERS)) {
      found.set(el as HTMLElement, section);
    } else if (el.matches('h1, h2, h3, h4, h5, h6, [role=heading]')) {
      section = sectionOf(textOf(el));
    } else if (el.matches('legend')) {
      // Legends also label small groups inside a section, such as a pair of dates.
      const text = textOf(el);
      if (sectionOf(text)) section = sectionOf(text);
      else if (/\b(education|personal|contact|address|skills?|references?|languages?|certifications?)\b/i.test(text)) section = undefined;
    }
    if (el.shadowRoot) findControls(el.shadowRoot, found, section);
  }
  return found;
}

function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 1 &&
    rect.height > 1 &&
    rect.right + window.scrollX > 0 &&
    rect.bottom + window.scrollY > 0 &&
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  );
}

/** Never put personal data in a field the user can't see (honeypots, hidden harvesting). */
function isFillable(el: Control): boolean {
  if (SKIPPED_TYPES.has(el.type) || el.disabled) return false;
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  if (/captcha/i.test(`${el.name} ${el.id}`)) return false;
  // Native radios, checkboxes, file inputs and overlaid selects are often hidden behind styled ones.
  const styled = ['radio', 'checkbox', 'file'].includes(el.type) || el instanceof HTMLSelectElement;
  return isVisible(el) || (styled && [...(el.labels ?? []), el.parentElement].some((l) => l && isVisible(l)));
}

function textOf(node: Element | null | undefined): string {
  if (!node) return '';
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll(TRIGGERS).forEach((n) => n.remove());
  copy.querySelectorAll('input, select, textarea, button, script, style, [aria-hidden="true"]').forEach((n) => n.remove());
  return (copy.textContent ?? '').replace(/[*✱]/g, ' ').replace(/\s+/g, ' ').trim();
}

function nodesByIds(el: Element, ids: string | null): Element[] {
  const root = el.getRootNode() as Document | ShadowRoot;
  return (
    (ids ?? '')
      .split(/\s+/)
      .flatMap((id) => (id && root.getElementById(id)) || [])
      // Dropdowns often name themselves too, which would add the current choice to the label.
      .filter((node) => !el.contains(node))
  );
}

const textByIds = (el: Element, ids: string | null) => nodesByIds(el, ids).map(textOf).join(' ').trim();

/** How many separate questions an element holds, ignoring the hidden inputs custom dropdowns keep. */
function countControls(node: Element): number {
  return [...node.querySelectorAll(`input:not([type=hidden]), select, textarea, ${TRIGGERS}`)].filter(
    (el) => !el.closest('[aria-hidden="true"]') && !el.querySelector('input:not([aria-hidden="true"])'),
  ).length;
}

/** Whether `el` is the first of several identical boxes, as in a list with "add another". */
function isStackStart(el: Element, group: Element): boolean {
  const boxes = [...group.querySelectorAll<HTMLInputElement>('input:not([type=hidden]), textarea, select')];
  const same = boxes.every((b) => b.tagName === el.tagName && b.type === boxes[0]!.type && b.placeholder === boxes[0]!.placeholder);
  return boxes[0] === el && same && textOf(group) === '' && !group.querySelector(TRIGGERS);
}

/** The element just before the control, for forms that don't use <label> properly. */
function nearbyNode(el: Element): Element | null {
  let node: Element | null = el;
  for (let depth = 0; node && depth < 5; depth++) {
    const before = node.previousElementSibling;
    if (before && !before.matches(`input, select, textarea, ${TRIGGERS}`) && countControls(before) === 0) {
      if (textOf(before)) return before;
    }
    node = node.parentElement;
    if (node && countControls(node) > 1 && !isStackStart(el, node)) break;
  }
  return null;
}

const nearbyText = (el: Element) => textOf(nearbyNode(el));

function ownLabel(el: HTMLElement): string {
  const labels = 'labels' in el ? (el as Control).labels : null;
  return (
    [...(labels ?? [])].map(textOf).join(' ').trim() ||
    textByIds(el, el.getAttribute('aria-labelledby')) ||
    el.getAttribute('aria-label')?.trim() ||
    ''
  );
}

/** Many sites mark required fields only with a star beside the label. */
function isRequired(el: HTMLElement): boolean {
  if (('required' in el && el.required) || el.getAttribute('aria-required') === 'true') return true;
  const own = [...(('labels' in el && (el as Control).labels) || []), ...nodesByIds(el, el.getAttribute('aria-labelledby'))];
  const nearby = own.length === 0 ? nearbyNode(el) : null;
  return [...own, ...(nearby ? [nearby] : [])].some(
    (node) => /[*✱]/.test(node.textContent ?? '') || /[*✱]/.test(getComputedStyle(node, '::after').content),
  );
}

function groupLabel(el: Control): string {
  const group = el.closest('[role=radiogroup], fieldset');
  if (!group) return '';
  return (
    textByIds(group, group.getAttribute('aria-labelledby')) ||
    group.getAttribute('aria-label')?.trim() ||
    textOf(group.querySelector('legend')) ||
    nearbyText(group)
  );
}

function setValue(el: Control, value: string): void {
  // The prototype setter bypasses React's tracking, so React sees the event as a real change.
  const proto = Object.getPrototypeOf(el);
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  // Date boxes that edit one part at a time accept a whole date only as pasted `data`.
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: value, inputType: 'insertReplacementText' }));
  el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  el.dispatchEvent(new FocusEvent('blur', { composed: true }));
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
}

/** Opening a dropdown takes a moment, so very long forms don't get every one inspected. */
const MAX_PEEKS = 12;

const COLORS: Record<Status, string> = { filled: '#16a34a', ai: '#2563eb', review: '#eab308' };

/** One question on the form: a single control, or a set of radio buttons. */
type Field = {
  el: Control;
  radios?: HTMLInputElement[];
  label: string;
  key: FieldKey | null;
  required: boolean;
  /** Set when the field is one detail of a job or project, e.g. the company of the second job. */
  entry?: { part: string; values: string[]; checked: boolean };
};

/** A custom dropdown, which has to be opened and clicked. */
type Dropdown = { el: HTMLElement; label: string; key: FieldKey | null; required: boolean; options: string[] };

/** A box the AI can write in. `write` puts text there and marks it for checking. */
export type Draftable = { el: HTMLTextAreaElement; question: string; write: (text: string) => void };

export class Form {
  private readonly sections = findControls(document);
  private readonly controls = [...this.sections.keys()]
    .filter((el) => el.matches('input, textarea, select'))
    .filter((el): el is Control => isFillable(el as Control));
  private readonly dropdowns = this.readDropdowns();
  private readonly fields = [...this.readControls(), ...this.readRadios()];
  private readonly hasCodeField = [...this.fields, ...this.dropdowns].some((f) => f.key === 'phoneCode');
  private readonly statuses = new Map<Field | Dropdown, Status>();

  constructor(private readonly profile: Profile) {
    this.pairEntries();
  }

  /** First pass, using rules and saved answers only. */
  async fillKnown(): Promise<void> {
    for (const field of this.fields) {
      const { el, label, key, required } = field;
      if (el.type === 'file') continue;
      if (field.entry) {
        await this.fillEntry(field, field.entry);
        continue;
      }
      if (el.type === 'checkbox') {
        // Consent is always the user's call.
        if (required && !(el as HTMLInputElement).checked) this.setStatus(field, 'review');
        continue;
      }
      if (!this.isOpen(field)) continue;
      const answer = matchAnswer(label, this.profile.answers);
      const filled = await this.fill(field, answer ? null : key, answer ?? (key ? valueFor(this.profile, key) : ''));
      if (filled) this.setStatus(field, 'filled');
      else if (key || required) this.setStatus(field, 'review');
    }

    // One at a time, because each has to open and close.
    let peeks = 0;
    for (const dropdown of this.dropdowns) {
      const { el, label, key, required } = dropdown;
      const value = matchAnswer(label, this.profile.answers) ?? (key ? valueFor(this.profile, key) : '');
      // Phone country pickers usually start on a guess, so those may be changed.
      const isGuess = key === 'phoneCode' && value && !plainText(el).includes(value);
      if (!isUnchosen(el, label) && !isGuess) continue;
      if (await this.pick(dropdown, value)) {
        this.setStatus(dropdown, 'filled');
        continue;
      }
      if (key || required) this.setStatus(dropdown, 'review');
      // See what it offers, for the AI and the missed fields list.
      const canPeek = !isTextInput(el) && !value && label && !this.isAboutEntry(dropdown);
      if (canPeek && peeks++ < MAX_PEEKS) dropdown.options = (await choose(el, '')).options;
    }
  }

  /** Fields the rules couldn't identify, for the AI to look at. */
  unknown(): { questions: Question[]; apply: (targets: (Target | null)[]) => Promise<void> } {
    const fields = this.fields.filter(
      (f) =>
        !f.key &&
        !f.entry &&
        f.label &&
        !['file', 'checkbox'].includes(f.el.type) &&
        this.statuses.get(f) !== 'filled' &&
        this.isOpen(f) &&
        !isAboutSomeoneElse(f.label),
    );
    const dropdowns = this.dropdowns.filter(
      (d) =>
        !d.key &&
        d.label &&
        this.statuses.get(d) !== 'filled' &&
        !this.isAboutEntry(d) &&
        isUnchosen(d.el, d.label) &&
        !isAboutSomeoneElse(d.label),
    );
    const question = (label: string, type: string, options: string[]) => ({
      label: label.slice(0, 300),
      type,
      options: options.slice(0, 15).map((o) => o.slice(0, 80)),
    });
    return {
      questions: [
        ...fields.map((f) => question(f.label, f.radios ? 'radio' : f.el.type, optionTexts(f))),
        ...dropdowns.map((d) => question(d.label, 'dropdown', d.options)),
      ],
      apply: async (targets) => {
        const all = [...fields, ...dropdowns];
        // Set first, because filling a list depends on which other boxes belong to it.
        all.forEach((field, i) => {
          const target = targets[i];
          if (target && 'key' in target && valueFor(this.profile, target.key)) field.key = target.key;
        });
        for (const [i, field] of all.entries()) {
          const target = targets[i];
          // The user may have answered this while the AI was thinking.
          const open = 'options' in field ? isUnchosen(field.el, field.label) : this.isOpen(field);
          if (!target || !open) continue;
          const key = 'key' in target ? target.key : null;
          const value = key
            ? valueFor(this.profile, key)
            : (this.profile.answers.find((a) => 'question' in target && a.question === target.question)?.answer.trim() ?? '');
          const filled = 'options' in field ? await this.pick(field, value) : await this.fill(field, key, value);
          if (filled) this.setStatus(field, 'ai');
          else {
            field.key = null;
            if (key) this.setStatus(field, 'review');
          }
        }
      },
    };
  }

  /** Big empty boxes that need writing rather than a saved detail. */
  draftable(): Draftable[] {
    const writable: (FieldKey | null)[] = [null, 'summary', 'experienceSummary', 'projectsSummary'];
    return this.fields
      .filter(
        (f) =>
          f.el instanceof HTMLTextAreaElement &&
          f.label &&
          !f.entry &&
          writable.includes(f.key) &&
          this.isOpen(f) &&
          !isAboutSomeoneElse(f.label),
      )
      .slice(0, 8)
      .map((f) => ({
        el: f.el as HTMLTextAreaElement,
        question: f.label,
        write: (text) => {
          setValue(f.el, text);
          this.setStatus(f, 'ai');
        },
      }));
  }

  resumeFields(): Field[] {
    return this.fields.filter(
      ({ el, label }) => el.type === 'file' && !el.value && !uploaded.has(el) && wantsResume(label, el.name, el.id),
    );
  }

  attachResume(fields: Field[], resume: Resume | undefined): void {
    if (resume) {
      const bytes = Uint8Array.from(atob(resume.base64), (c) => c.charCodeAt(0));
      for (const field of fields) {
        const el = field.el as HTMLInputElement;
        if (!isAccepted(el.accept, resume.name, resume.type)) continue;
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], resume.name, { type: resume.type }));
        el.files = transfer.files;
        uploaded.add(el);
        el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        this.setStatus(field, 'filled');
      }
    }
    for (const field of this.fields) {
      const { el, required } = field;
      if (el.type === 'file' && required && !el.value && !uploaded.has(el)) this.setStatus(field, 'review');
    }
  }

  result(): FillResult {
    const result: FillResult = { filled: 0, ai: 0, review: 0, missed: [], done: [] };
    for (const [field, status] of this.statuses) {
      result[status]++;
      if (status !== 'review') result.done.push(field.label);
    }

    for (const field of [...this.fields, ...this.dropdowns]) {
      const { el, label, key } = field;
      const isDropdown = 'options' in field;
      if (!label || result.done.includes(label)) continue;
      if (isDropdown ? this.isAboutEntry(field) : field.entry || ['checkbox', 'file'].includes(field.el.type)) continue;
      if (!(isDropdown ? isUnchosen(el, label) : this.isOpen(field))) continue;
      result.missed.push({
        label,
        options: (isDropdown ? field.options : optionTexts(field)).filter((o) => !/^\W*(select|choose|please)?\b\W*$/i.test(o)).slice(0, 60),
        site: location.hostname,
        saved: Boolean(matchAnswer(label, this.profile.answers) ?? (key && valueFor(this.profile, key))),
      });
    }
    return result;
  }

  private readDropdowns(): Dropdown[] {
    return [...this.sections.keys()]
      .filter((el) =>
        el.matches('input, textarea, select')
          ? isTextInput(el) && isFillable(el) && (isCombobox(el) || isReadOnlyText(el))
          : isVisible(el) &&
            !el.matches(':disabled, [aria-disabled="true"]') &&
            !el.closest('[aria-hidden="true"], [inert]') &&
            // Some libraries wrap the real text box in an element with the same role.
            !el.querySelector('input:not([type=hidden], [aria-hidden="true"])'),
      )
      .map((el) => {
        const label = ownLabel(el) || nearbyText(el);
        const required = isRequired(el);
        const hints = isTextInput(el) ? signals(el, label) : { label, name: el.id, placeholder: '', autocomplete: '', type: '' };
        const dropdown = { el, label, key: matchField(hints), required, options: [] };
        return this.isAboutEntry(dropdown) ? { ...dropdown, key: null } : dropdown;
      });
  }

  /** A job's location isn't the user's own, so dropdowns inside saved entries are left alone. */
  private isAboutEntry({ el, label }: Dropdown): boolean {
    const section = this.sections.get(el);
    return section !== undefined && partOf(section, label, '', '') !== null;
  }

  private async pick(dropdown: Dropdown, value: string): Promise<boolean> {
    const { el, key } = dropdown;
    // A calendar, not a list of choices.
    if (!value || key === 'birthDate' || el.getAttribute('aria-haspopup') === 'dialog') return false;
    if (key === 'phoneCode') {
      // Several countries can share a code, and some lists show only country names.
      for (const one of [value, valueFor(this.profile, 'country')]) if (one && (await choose(el, one)).chosen) return true;
      return false;
    }
    const several = holdsSeveral(key);
    const values = several ? splitItems(key, value) : [value];
    let all = true;
    for (const [i, one] of values.entries()) {
      const { chosen, options } = await choose(el, one);
      if (options.length > 0) dropdown.options = options;
      // Boxes like these often accept new words with Enter. If one works, the rest don't need the list.
      if (!chosen && several && isTextInput(el) && (await addTags(el, [one]))) {
        return (await addTags(el, values.slice(i + 1))) && all;
      }
      all &&= chosen;
    }
    return all;
  }

  /** Works out which fields belong to the user's saved jobs and projects. */
  private pairEntries(): void {
    const entries = {
      experience: byMostRecent(this.profile.experiences),
      project: namedProjects(this.profile.projects),
    };
    const slots = this.fields.flatMap((field) => {
      const { el, label } = field;
      const section = this.sections.get(el);
      if (field.radios || el.type === 'file') return [];

      // One big box for everything, e.g. a "Projects" textarea.
      const about = sectionOf(label);
      if (el instanceof HTMLTextAreaElement && about && entries[about].length > 0) {
        field.key = about === 'experience' ? 'experienceSummary' : 'projectsSummary';
        return [];
      }
      if (!section || entries[section].length === 0) return [];
      const part = partOf(section, label, el.name || el.id, el.type);
      return part ? [{ field, section, part, current: el.value }] : [];
    });

    // A lone description box under the heading also wants everything, not just the latest entry.
    for (const section of ['experience', 'project'] as const) {
      const own = slots.filter((s) => s.section === section);
      if (own.length === 1 && own[0]!.part === 'description') {
        own[0]!.field.key = section === 'experience' ? 'experienceSummary' : 'projectsSummary';
        slots.splice(slots.indexOf(own[0]!), 1);
      }
    }

    assignEntries(slots, entries).forEach((index, i) => {
      const { field, section, part } = slots[i]!;
      const { el, label } = field;
      const entry = index === -1 ? {} : entries[section][index]!;
      const hint = 'placeholder' in el && el.placeholder ? el.placeholder : label;
      field.key = null;
      field.entry = {
        part,
        values: entryValues(entry, part, el.type, hint),
        checked: part === 'current' && 'current' in entry && entry.current === true,
      };
    });
  }

  private async fillEntry(field: Field, { part, values, checked }: NonNullable<Field['entry']>): Promise<void> {
    const { el, required } = field;
    if (part === 'current') {
      const box = el as HTMLInputElement;
      if (!checked || box.checked) return;
      box.click();
      this.setStatus(field, box.checked ? 'filled' : 'review');
      return;
    }
    // Ticking "I currently work here" can disable the end date.
    if (el.disabled || !this.isOpen(field)) return;
    let filled = false;
    for (const value of values) filled ||= await this.fill(field, null, value);
    if (filled) this.setStatus(field, 'filled');
    else if (values.length > 0 || required) this.setStatus(field, 'review');
  }

  private readControls(): Field[] {
    const fields: Field[] = [];
    for (const el of this.controls) {
      if (el.type === 'radio' || (isTextInput(el) && (isCombobox(el) || isReadOnlyText(el)))) continue;
      const label = ownLabel(el) || nearbyText(el);
      const key = matchField(signals(el, label));
      const previous = fields.at(-1);
      // "Add another" gives the second box of a list no label of its own.
      if (!label && !key && previous && isListKey(previous.key) && previous.el.tagName === el.tagName) {
        fields.push({ ...previous, el, required: false });
      } else fields.push({ el, label, key, required: isRequired(el) });
    }
    return fields;
  }

  private readRadios(): Field[] {
    const groups = new Map<unknown, Map<string, HTMLInputElement[]>>();
    for (const el of this.controls) {
      if (el.type !== 'radio') continue;
      const radio = el as HTMLInputElement;
      const owner = radio.form ?? radio.getRootNode();
      const byName = groups.get(owner) ?? new Map<string, HTMLInputElement[]>();
      groups.set(owner, byName);
      byName.set(radio.name, [...(byName.get(radio.name) ?? []), radio]);
    }
    return [...groups.values()]
      .flatMap((byName) => [...byName.values()])
      .map((radios) => {
        const el = radios[0]!;
        const label = groupLabel(el);
        return { el, radios, label, key: matchField(signals(el, label)), required: el.required };
      });
  }

  /** Whether the field is still waiting for a value, so we never overwrite the user's. */
  private isOpen({ el, radios, key }: Field): boolean {
    if (radios) return !radios.some((r) => r.checked);
    // Phone country pickers usually start on a guess, so those may be changed.
    if (el instanceof HTMLSelectElement) return key === 'phoneCode' || isUnselected(el);
    const dialCodeOnly = el.type === 'tel' && /^\+?\d{0,4}$/.test(el.value.replace(/[\s()-]/g, ''));
    return !el.value.trim() || dialCodeOnly;
  }

  private async fill(field: Field, key: FieldKey | null, value: string): Promise<boolean> {
    const { el, radios } = field;
    if (!value) return false;
    if ((key === 'experienceSummary' || key === 'projectsSummary') && !(el instanceof HTMLTextAreaElement)) return false;

    if (radios) {
      const radio = radios[matchOption(value, optionTexts(field))];
      radio?.click();
      return radio?.checked ?? false;
    }

    if (el instanceof HTMLSelectElement) {
      const texts = [...el.options].map((o) => o.text);
      const candidates = key === 'phoneCode' ? [value, valueFor(this.profile, 'country')] : [value];
      const index = candidates.map((c) => matchOption(c, texts)).find((i) => i !== -1);
      if (index === undefined) return false;
      if (index !== el.selectedIndex) setValue(el, el.options[index]!.value);
      return true;
    }

    if (key === 'birthDate' && el.type !== 'date') return this.fillDate(el, value);
    if (holdsSeveral(key)) {
      const items = splitItems(key, value);
      if (isTextInput(el) && takesTags(el)) return addTags(el, items);
      value = items.join(', ');
    }
    const text = isListKey(key) ? this.listText(field, key) : key ? this.textFor(el, key, value) : value;
    if (!text || (el.maxLength >= 0 && text.length > el.maxLength)) return false;
    setValue(el, text);
    // Date and number inputs silently reject text they can't hold.
    return el.value.trim() !== '';
  }

  /** Everything in one big box, or one item per box when the site adds boxes one at a time. */
  private listText({ el, label }: Field, key: ListKey): string | undefined {
    const items = itemsOf(this.profile, key);
    // Boxes of another kind, such as one for tags, are a separate question.
    const isAlike = (f: Field) => f.key === key && f.el.tagName === el.tagName && !(isTextInput(f.el) && takesTags(f.el));
    const boxes = this.fields.filter(isAlike).map((f) => f.el);
    if (el instanceof HTMLTextAreaElement && boxes.length === 1 && !hasAddButton(el, label, this.controls[this.controls.indexOf(el) + 1])) return items.join('\n');
    const used = new Set(boxes.map((box) => box.value.trim()));
    const own = items[boxes.indexOf(el)];
    return own && !used.has(own) ? own : items.find((item) => !used.has(item));
  }

  private async fillDate(el: HTMLInputElement | HTMLTextAreaElement, iso: string): Promise<boolean> {
    const format = formatDate(iso, el.placeholder);
    for (const text of format ? [format] : spelledDates(iso)) {
      if (el.maxLength >= 0 && text.length > el.maxLength) continue;
      setValue(el, text);
      // Gives the site a moment to reject or rewrite it.
      await new Promise((resolve) => setTimeout(resolve, 80));
      if (el.value.includes(iso.slice(0, 4)) && el.getAttribute('aria-invalid') !== 'true' && el.checkValidity()) return true;
    }
    if (el.value) setValue(el, '');
    return false;
  }

  private textFor(el: HTMLInputElement | HTMLTextAreaElement, key: FieldKey, value: string): string | null {
    if (key === 'phone' && (el.value.startsWith('+') || !(this.hasCodeField || el.maxLength === 10))) {
      return `${valueFor(this.profile, 'phoneCode')} ${value}`.trim();
    }
    return value;
  }

  private setStatus(field: Field | Dropdown, status: Status): void {
    this.statuses.set(field, status);
    const { el } = field;
    const radios = 'radios' in field && field.radios;
    const box = radios
      ? el.closest('fieldset, [role=radiogroup]')
      : isVisible(el)
        ? el
        : (el.closest('label, fieldset') ?? el.parentElement);
    const target = box ?? el;
    if (!(target instanceof HTMLElement)) return;
    target.style.outline = `2px solid ${COLORS[status]}`;
    target.style.outlineOffset = '1px';
  }
}

// Sites often clear a file input once they've taken the file. Remembering it across clicks
// (this script's globals last as long as the page) avoids uploading the resume twice.
const uploaded: WeakSet<Element> = ((globalThis as { tapitUploaded?: WeakSet<Element> }).tapitUploaded ??=
  new WeakSet());

function signals(el: Control, label: string) {
  return {
    label,
    name: el.name || el.id,
    placeholder: 'placeholder' in el ? el.placeholder : '',
    autocomplete: el.getAttribute('autocomplete') ?? '',
    type: el.type,
  };
}

/** Whether a box turns each word into a tag when Enter is pressed. */
function takesTags(el: HTMLInputElement): boolean {
  const around = surroundings(el, 4);
  return (
    [el, ...around.slice(0, 3)].some((node) => /\b\w*(tag|chip)s?\b/i.test(node.getAttribute('class') ?? '')) ||
    around.some((node) => /\b(press|hit|use|with) enter\b|\benter to add\b/i.test(`${el.placeholder} ${node.innerText.slice(0, 500)}`))
  );
}

/** Whether a button like "+ add achievement" follows this box, before the next one. */
function hasAddButton(box: Element, label: string, next: Element | undefined): boolean {
  const isBefore = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  // The first letters are enough to pair "activity" with "Activities".
  const stems = normalize(label).split(' ').filter((w) => w.length > 4).map((w) => w.slice(0, 5));
  return [...document.querySelectorAll('button, a, [role=button], span, p, div')].some((el) => {
    if (el.childElementCount > 2 || (el.textContent ?? '').length > 40) return false;
    const text = normalize(plainText(el)).replace(/^\+ ?/, '');
    if (!text.startsWith('add ') || !stems.some((stem) => text.includes(stem))) return false;
    return isBefore(box, el) && (!next || isBefore(el, next));
  });
}

function isCombobox(el: Element): boolean {
  return (
    el.getAttribute('role') === 'combobox' ||
    el.getAttribute('aria-haspopup') === 'listbox' ||
    el.getAttribute('aria-autocomplete') === 'list'
  );
}

function isReadOnlyText(el: HTMLInputElement): boolean {
  return el.readOnly && !['radio', 'checkbox', 'file'].includes(el.type);
}

function isUnselected(el: HTMLSelectElement): boolean {
  const current = el.selectedOptions[0];
  return (
    !el.value || !!current?.disabled || (el.selectedIndex === 0 && /^\W*(select|choose|please)\b/i.test(current?.text ?? ''))
  );
}

function optionTexts({ el, radios }: Field): string[] {
  if (radios) return radios.map((r) => ownLabel(r) || r.value);
  return el instanceof HTMLSelectElement ? [...el.options].map((o) => o.text.trim()) : [];
}

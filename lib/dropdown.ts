import { matchOption } from './match';

/** Dropdowns built from ordinary elements instead of <select>. */
export const TRIGGERS = '[role=combobox], [role=button][aria-haspopup=listbox], button[aria-haspopup=listbox]';

const ROLES = '[role=option], [role=menuitem], [role=menuitemradio]';
const PLACEHOLDER = /^\W*(select|choose|please|search|pick|none selected)\b|^\W*$/i;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isShown = (el: Element) => el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true });
export const plainText = (el: Element) => (el.textContent ?? '').replace(/[\u200b\s]+/g, ' ').trim();

export function isTextInput(el: Element): el is HTMLInputElement {
  return el instanceof HTMLInputElement;
}

/** Whether the dropdown still shows its placeholder rather than a choice. */
export function isUnchosen(el: HTMLElement, label: string): boolean {
  const isBlank = (text: string) => PLACEHOLDER.test((label ? text.replaceAll(label, ' ') : text).trim());
  if (!isTextInput(el)) return isBlank(plainText(el));
  // Searchable dropdowns show the choice beside an empty text box.
  const beside = el.getAttribute('role') === 'combobox' ? el.parentElement?.parentElement : null;
  return isBlank(el.value) && (!beside || isBlank(plainText(beside)));
}

/** The events a real click makes. Some libraries listen to the first one, others to the last. */
async function press(el: HTMLElement, focus: boolean): Promise<void> {
  const init = { bubbles: true, cancelable: true, composed: true, button: 0, view: window };
  const pointer = { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  el.dispatchEvent(new MouseEvent('mousedown', { ...init, buttons: 1 }));
  // Focusing an option instead would make searchable lists close before the click lands.
  if (focus) el.focus({ preventScroll: true });
  // Some lists ignore a release that comes before they have opened.
  await wait(40);
  el.dispatchEvent(new PointerEvent('pointerup', pointer));
  el.dispatchEvent(new MouseEvent('mouseup', init));
  el.dispatchEvent(new MouseEvent('click', init));
}

function escape(el: Element): void {
  const key = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true, composed: true };
  el.dispatchEvent(new KeyboardEvent('keydown', key));
  el.dispatchEvent(new KeyboardEvent('keyup', key));
}

function type(el: HTMLInputElement, text: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: text, inputType: 'insertText' }));
}

function visibleOptions(el: HTMLElement, before: Set<Element>): Element[] {
  const root = el.getRootNode() as Document | ShadowRoot;
  const listId = el.getAttribute('aria-controls') ?? el.getAttribute('aria-owns');
  const list = listId ? root.getElementById(listId) : null;
  const own = list ? [...list.querySelectorAll(ROLES)].filter(isShown) : [];
  if (own.length > 0) return own;
  // Many lists are added at the end of the page, so look for whatever just appeared.
  const fresh = (selector: string) => [...root.querySelectorAll(selector)].filter((o) => !before.has(o) && isShown(o));
  const options = fresh(ROLES);
  return options.length > 0 ? options : fresh('li');
}

export type Choice = { chosen: boolean; options: string[] };

/**
 * Opens a dropdown and picks the option that means `value`. Closes it untouched if none does, so an
 * empty `value` just looks at the choices.
 * Also reports the options seen, so the user can be shown them.
 */
export async function choose(el: HTMLElement, value: string): Promise<Choice> {
  const root = el.getRootNode() as Document | ShadowRoot;
  const before = new Set([...root.querySelectorAll(`${ROLES}, li`)].filter(isShown));
  const searchable = isTextInput(el) && !el.readOnly;
  await press(el, true);

  const find = async (limit: number) => {
    let options: Element[] = [];
    for (const start = performance.now(); performance.now() - start < limit; await wait(40)) {
      options = visibleOptions(el, before).filter((o) => o.getAttribute('aria-disabled') !== 'true');
      const option = options[matchOption(value, options.map(plainText))];
      if (option) return { option, options };
      // A plain list is complete once it shows; a searchable one may still be loading.
      if (options.length > 0 && !searchable) break;
    }
    return { option: undefined, options };
  };

  let { option, options } = await find(searchable ? 250 : 800);
  const seen = options.map(plainText).filter(Boolean).slice(0, 60);
  if (!option && searchable && value) {
    type(el, value.split(',')[0]!.trim());
    ({ option, options } = await find(1500));
  }

  let chosen = false;
  if (option) {
    const text = plainText(option);
    if (option.getAttribute('aria-selected') === 'true') chosen = true;
    else {
      await press(option as HTMLElement, false);
      for (let i = 0; i < 10 && !chosen; i++) {
        await wait(40);
        chosen = shows(el, text) || (option.isConnected && option.getAttribute('aria-selected') === 'true');
      }
    }
  }
  if (!chosen && searchable && el.value) type(el, '');
  // Only when the list is still open, or Escape could close the form's own window.
  const open = visibleOptions(el, before)[0];
  if (open) {
    escape(root.activeElement ?? el);
    await wait(60);
    if (open.isConnected && isShown(open)) escape(open);
  }
  // Lets a closing animation finish, so its options aren't mistaken for the next dropdown's.
  for (let i = 0; i < 12 && open?.isConnected && isShown(open); i++) await wait(40);
  return { chosen, options: seen };
}

/** The nearest elements around a text box that belong to it alone, closest first. */
export function surroundings(el: HTMLElement, depth: number): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let node = el.parentElement; node && found.length < depth; node = node.parentElement) {
    if (node.querySelectorAll('input:not([type=hidden], [aria-hidden="true"]), textarea, select').length > 1) break;
    found.push(node);
  }
  return found;
}

/** Whether a tag with exactly this text already sits beside the box. */
function hasTag(el: HTMLInputElement, tag: string): boolean {
  const same = (node: Element) => plainText(node).toLowerCase() === tag.toLowerCase() && !node.closest(ROLES);
  return surroundings(el, 4).some((node) => [...node.querySelectorAll('*')].some(same));
}

/** Types each tag and presses Enter. True if every one was accepted. */
export async function addTags(el: HTMLInputElement, tags: string[]): Promise<boolean> {
  // Enter can also submit a form, so submitting is blocked until this is done.
  const block = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener('submit', block, true);
  try {
    el.focus({ preventScroll: true });
    for (const tag of tags) {
      if (hasTag(el, tag)) continue;
      type(el, tag);
      await wait(50);
      const enter = { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true, composed: true };
      for (const name of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(name, enter));
      for (let i = 0; i < 10 && !hasTag(el, tag); i++) await wait(40);
      if (!hasTag(el, tag)) {
        if (el.value) type(el, '');
        return false;
      }
    }
    return true;
  } finally {
    window.removeEventListener('submit', block, true);
  }
}

/** Whether the closed dropdown now displays `text`. */
function shows(el: HTMLElement, text: string): boolean {
  if (!isTextInput(el)) return plainText(el).includes(text);
  if (el.value.trim() === text) return true;
  // Searchable dropdowns show the choice beside the text box. Stop before reaching another field.
  for (let node = el.parentElement, depth = 0; node && depth < 4; depth++, node = node.parentElement) {
    if (node.querySelector(ROLES) || node.querySelectorAll('input:not([type=hidden], [aria-hidden="true"])').length > 1) return false;
    if (plainText(node).includes(text)) return true;
  }
  return false;
}

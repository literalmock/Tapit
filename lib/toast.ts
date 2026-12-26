type Counts = { filled: number; ai: number; review: number; missed: number; error?: string };

export type ToastMessage = { title: string; detail: string; duration: number };

export function describe({ filled, ai, review, missed, error }: Counts): ToastMessage {
  const total = filled + ai;
  if (total + review + missed === 0 && !error) return { title: 'No empty fields found here', detail: '', duration: 1500 };

  const notes = [
    ai && `${ai} to check (blue)`,
    review ? `${review} left for you (yellow)` : missed && `${missed} optional left blank`,
    error && `AI skipped: ${error}`,
  ];
  const detail = notes.filter(Boolean).join(' · ');
  return {
    title: total === 0 ? 'Nothing I could fill' : `${total} ${total === 1 ? 'field' : 'fields'} filled! 😉`,
    detail: detail || 'All done! Give it a quick look before you submit.',
    duration: detail ? 3000 : 1500,
  };
}

/**
 * Runs inside the page, so it can't use anything from outside its own body. The icon is drawn on a
 * canvas because many sites' security rules block images added by extensions.
 */
export async function showToast({ title, detail, duration }: ToastMessage, icon: string) {
  document.getElementById('tapit-toast')?.remove();
  const animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  const host = document.createElement('div');
  host.id = 'tapit-toast';
  host.setAttribute('role', 'status');
  host.style.cssText = 'all:initial;position:fixed;top:20px;right:20px;z-index:2147483647;max-width:min(380px,90vw)';
  const card = document.createElement('div');
  card.style.cssText =
    'display:flex;align-items:center;gap:12px;padding:12px 18px 12px 12px;border-radius:16px;background:#fffaf0;color:#1f1d3d;' +
    'border:1px solid #d9d8ee;box-shadow:0 10px 30px #1f1d3d33;font:400 13px/1.4 system-ui,sans-serif';

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  canvas.style.cssText = 'width:48px;height:48px;flex:none';
  const text = document.createElement('div');
  const heading = document.createElement('div');
  heading.style.cssText = 'font-size:15px;font-weight:650';
  heading.textContent = title;
  text.append(heading);
  if (detail) {
    const line = document.createElement('div');
    line.style.color = '#55527a';
    line.textContent = detail;
    text.append(line);
  }
  card.append(canvas, text);
  host.attachShadow({ mode: 'open' }).append(card);

  const bytes = Uint8Array.from(atob(icon), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  document.documentElement.append(host);

  if (animated) {
    card.animate(
      [
        { opacity: 0, transform: 'translateY(-24px) scale(.9)' },
        { opacity: 1, transform: 'translateY(4px) scale(1.02)', offset: 0.65 },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 380, easing: 'ease-out' },
    );
    canvas.animate(
      [
        { transform: 'rotate(0)' },
        { transform: 'rotate(-14deg) scale(1.15)' },
        { transform: 'rotate(10deg) scale(1.08)' },
        { transform: 'rotate(0)' },
      ],
      { duration: 520, delay: 260, easing: 'ease-in-out' },
    );
  }

  let timer: ReturnType<typeof setTimeout>;
  let leaving: Animation | undefined;
  const leave = () => {
    if (!animated) return host.remove();
    leaving = card.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0.9, transform: 'translateY(3px) rotate(-1deg)', offset: 0.25 },
        { opacity: 0, transform: 'translateY(-28px) rotate(3deg)' },
      ],
      { duration: 900, easing: 'ease-in-out', fill: 'forwards' },
    );
    leaving.onfinish = () => host.remove();
  };
  const waitThenLeave = (ms: number) => (timer = setTimeout(leave, ms));
  host.addEventListener('mouseenter', () => {
    clearTimeout(timer);
    leaving?.cancel();
  });
  host.addEventListener('mouseleave', () => waitThenLeave(1000));
  waitThenLeave(duration);
}

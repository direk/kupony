export type ThemeMode = 'home-assistant' | 'dark' | 'light';

const storageKey = 'kupony-theme-mode';
const labels: Record<ThemeMode, string> = {
  'home-assistant': 'Motyw Home Assistant', dark: 'Ciemny', light: 'Jasny',
};

function savedMode(): ThemeMode {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === 'dark' || value === 'light') return value;
  } catch { /* Storage can be disabled in an embedded browser. */ }
  return 'home-assistant';
}

/** Read resolved colors only: no HA tokens, API calls or changes to the parent. */
function homeAssistantHost(): HTMLElement | undefined {
  try {
    if (window.parent === window) return undefined;
    return window.parent.document.querySelector<HTMLElement>('home-assistant') ?? undefined;
  } catch { return undefined; } // A different origin may deny parent access.
}

function color(styles: CSSStyleDeclaration, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = styles.getPropertyValue(name).trim();
    if (value && !value.includes('var(') && value !== 'transparent' && CSS.supports('color', value)) return value;
  }
  return undefined;
}

function lightColor(value: string): boolean {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return false;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return (r * .2126 + g * .7152 + b * .0722) > 140;
}

function palette(host: HTMLElement) {
  const styles = host.ownerDocument.defaultView!.getComputedStyle(host);
  const background = color(styles, '--primary-background-color');
  const surface = color(styles, '--card-background-color', '--ha-card-background', '--secondary-background-color');
  const text = color(styles, '--primary-text-color');
  const primary = color(styles, '--primary-color');
  // Do not partially apply a theme while the HA frontend is still initializing.
  if (!background || !surface || !text || !primary) return undefined;
  const rootScheme = host.ownerDocument.defaultView!.getComputedStyle(host.ownerDocument.documentElement).colorScheme;
  const scheme = ['dark', 'light'].includes(styles.colorScheme) ? styles.colorScheme : rootScheme;
  const theme = scheme === 'dark' ? 'dark' : scheme === 'light' ? 'light' : lightColor(background) ? 'light' : 'dark';
  const values: Record<string, string> = {
    '--background': background, '--surface': surface, '--text': text,
    '--primary': primary, '--purple': primary, '--focus': primary,
    '--on-primary': color(styles, '--text-primary-color', '--mdc-theme-on-primary') ?? (lightColor(primary) ? '#000000' : '#ffffff'),
    '--secondary': color(styles, '--secondary-text-color') ?? text,
    '--muted': color(styles, '--secondary-text-color') ?? text,
    '--border': color(styles, '--divider-color', '--ha-card-border-color') ?? 'color-mix(in srgb, var(--text) 18%, var(--surface))',
    '--primary-hover': 'color-mix(in srgb, var(--primary) 88%, #000)',
    '--purple-soft': 'color-mix(in srgb, var(--primary) 16%, var(--surface))',
    '--neutral-soft': 'color-mix(in srgb, var(--text) 6%, var(--surface))',
    '--hover': 'color-mix(in srgb, var(--primary) 9%, var(--surface))',
    '--green-soft': 'color-mix(in srgb, var(--green) 15%, var(--surface))',
    '--orange-soft': 'color-mix(in srgb, var(--orange) 15%, var(--surface))',
    '--toast-background': text, '--on-toast': background,
  };
  for (const [target, names] of [
    ['--green', ['--success-color', '--green-color']],
    ['--orange', ['--warning-color', '--orange-color']],
    ['--danger', ['--error-color']],
  ] as const) {
    const value = color(styles, ...names);
    if (value) values[target] = value;
  }
  return { theme, values };
}

export function initTheme(select: HTMLSelectElement, onChange: (mode: ThemeMode, label: string) => void): () => void {
  let mode = savedMode();
  let previous = '';
  let host: HTMLElement | undefined;
  let observer: MutationObserver | undefined;
  let applied: string[] = [];
  const root = document.documentElement;

  function watch(next: HTMLElement | undefined) {
    if (host === next) return;
    observer?.disconnect();
    observer = undefined;
    host = next;
    if (!host) return;
    observer = new MutationObserver(sync);
    // Theme overrides are normally placed on the parent's root; defaults can
    // also be defined on <home-assistant>. Observe both, without its UI subtree.
    const options = { attributes: true, attributeFilter: ['style', 'class', 'dark', 'data-theme'] };
    observer.observe(host, options);
    observer.observe(host.ownerDocument.documentElement, options);
  }

  function sync() {
    const nextHost = mode === 'home-assistant' ? homeAssistantHost() : undefined;
    watch(nextHost);
    const ha = nextHost ? palette(nextHost) : undefined;
    const theme = ha?.theme ?? (mode === 'light' ? 'light' : 'dark');
    const source = ha ? 'home-assistant' : mode === 'home-assistant' ? 'fallback' : 'manual';
    const signature = JSON.stringify([mode, theme, source, ha?.values]);
    if (signature === previous) return;
    previous = signature;
    for (const name of applied) root.style.removeProperty(name);
    root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    root.dataset.themeSource = source;
    applied = Object.keys(ha?.values ?? {});
    for (const [name, value] of Object.entries(ha?.values ?? {})) root.style.setProperty(name, value);
    select.value = mode;
    onChange(mode, labels[mode]);
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(root).getPropertyValue('--background').trim();
  }

  const change = () => {
    mode = select.value as ThemeMode;
    try { localStorage.setItem(storageKey, mode); } catch { /* Keep selection in memory. */ }
    sync();
  };
  const storage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) { mode = savedMode(); sync(); }
  };
  const visible = () => { if (!document.hidden) sync(); };
  select.addEventListener('change', change);
  window.addEventListener('storage', storage);
  document.addEventListener('visibilitychange', visible);
  // Also catch default stylesheet changes and replacement of the HA root.
  // These need not change an observed style/class attribute.
  const timer = window.setInterval(() => { if (mode === 'home-assistant' && !document.hidden) sync(); }, 1500);
  sync();
  return () => {
    window.clearInterval(timer);
    observer?.disconnect();
    select.removeEventListener('change', change);
    window.removeEventListener('storage', storage);
    document.removeEventListener('visibilitychange', visible);
  };
}

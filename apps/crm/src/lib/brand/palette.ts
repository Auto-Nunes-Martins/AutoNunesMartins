type Wordmark = { logo: string; srcset?: string; symbol?: string };
export type Dealership = {
  name: string;
  caption?: string;
  primary: string;
  secondary?: string;
  light: Wordmark;
  dark: Wordmark;
};

const white = '#ffffff',
  black = '#090a0d';
function rgb(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error('Usa uma cor no formato #RRGGBB.');
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}
function blend(a: string, b: string, ratio: number) {
  const base = rgb(b);
  return (
    '#' +
    rgb(a)
      .map((value, index) =>
        Math.round(value * (1 - ratio) + base[index]! * ratio)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function luminance(value: string) {
  const linear = rgb(value)
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}
export function contrast(a: string, b: string) {
  const l = luminance(a),
    r = luminance(b);
  return (Math.max(l, r) + 0.05) / (Math.min(l, r) + 0.05);
}
const ink = (bg: string) => (contrast(bg, white) >= contrast(bg, black) ? white : black);
function readable(value: string, backgrounds: string[], target = 4.65) {
  const towards = ink(backgrounds[0]!);
  for (let i = 0; i < 100; i++) {
    const candidate = i ? blend(value, towards, i / 100) : value;
    if (backgrounds.every((bg) => contrast(candidate, bg) >= target)) return candidate;
  }
  return towards;
}

/** Separate the paint of the control from its text and from inline links.
 * A pale accent gets dark ink. Its small text equivalent must still work
 * against the palest and strongest surfaces, including during interaction. */
export function palette(
  identity: Pick<Dealership, 'primary' | 'secondary'>,
  mode: 'light' | 'dark',
) {
  const dark = mode === 'dark';
  const accent = identity.primary;
  const secondary = identity.secondary ?? accent;
  const surface = dark ? blend('#1b1b1e', secondary, 0.038) : white;
  const canvas = dark ? blend('#0e0e10', secondary, 0.021) : blend('#f7f7f8', secondary, 0.021);
  const lifted = dark ? blend('#232326', secondary, 0.047) : blend('#f4f4f5', secondary, 0.032);
  const inset = dark ? blend('#2b2b30', secondary, 0.054) : blend('#ebebed', secondary, 0.025);
  const text = dark ? blend(white, secondary, 0.036) : blend('#111114', secondary, 0.035);
  const planes = [canvas, surface, lifted, inset];
  const action = readable(accent, [ink(accent)], 4.6);
  const on = ink(action);
  const hover = blend(action, on === white ? black : white, 0.12);
  const pressed = blend(action, on === white ? black : white, 0.24);
  const link = readable(accent, planes);
  const focus = readable(accent, planes, 3.2);
  const night = blend('#141417', secondary, 0.055);
  const panel = blend('#29292f', secondary, 0.11);
  const nav = blend('#151518', secondary, 0.045);
  const muted = readable(dark ? '#b9bbc4' : '#545661', planes);
  const faint = readable(dark ? '#a1a3af' : '#6a6b75', planes);
  return {
    '--brand': accent,
    '--brand-on': ink(accent),
    '--brand-secondary': secondary,
    '--action': action,
    '--action-ink': on,
    '--action-hover': hover,
    '--action-pressed': pressed,
    '--action-edge': readable(accent, planes, 3.04),
    '--brand-text': link,
    '--brand-focus': focus,
    '--brand-bright': readable(accent, [night, panel, nav]),
    '--brand-faint': blend(canvas, accent, dark ? 0.13 : 0.075),
    '--color-bg-0': canvas,
    '--color-bg-1': surface,
    '--color-bg-elevated': dark ? lifted : surface,
    '--color-shell': canvas,
    '--color-bg-2': lifted,
    '--color-bg-3': inset,
    '--color-control': surface,
    '--color-text': text,
    '--color-text-muted': muted,
    '--color-text-faint': faint,
    '--color-control-border': readable(blend(canvas, text, 0.36), planes, 3.05),
    '--color-border': blend(surface, text, dark ? 0.14 : 0.109),
    '--color-border-strong': blend(surface, text, dark ? 0.32 : 0.25),
    '--color-interaction-hover': dark ? '#ffffff12' : '#1011190c',
    '--color-interaction-active': dark ? '#ffffff23' : '#10111919',
    '--color-red': link,
    '--color-red-soft': link,
    '--color-red-deep': readable(blend(accent, black, 0.33), planes),
    '--color-success': readable(dark ? '#61d6a6' : '#007452', planes),
    '--color-warning': readable(dark ? '#ffbf6a' : '#995400', planes),
    '--color-danger': readable(dark ? '#ff9593' : '#ab192f', planes),
    '--color-info': readable(dark ? '#94bfff' : '#235da9', planes),
    '--color-website': readable(dark ? '#ccb1ff' : '#7041b3', planes),
    '--color-priority-low': muted,
    '--night': night,
    '--night-plate': panel,
    '--night-text': '#ffffff',
    '--night-muted': '#c6c8cf',
    '--night-warning': readable('#ffc19e', [night, panel]),
    '--island': nav,
    '--island-ink': white,
    '--brand-on-paper': readable(accent, [white], 3.75),
    '--brand-on-text': readable(accent, [text], 3.75),
    '--graphic-a': readable(accent, planes, 3.2),
    '--graphic-b': readable(secondary, planes, 3.2),
    '--graphic-c': readable(blend(secondary, text, 0.45), planes, 3.2),
  };
}
export function themeSheet(identity: Dealership) {
  return (['light', 'dark'] as const)
    .map((mode) => {
      const decl = Object.entries(palette(identity, mode))
        .map(([key, value]) => key + ':' + value)
        .join(';');
      return ':root[data-theme="' + mode + '"]{color-scheme:' + mode + ';' + decl + '}';
    })
    .join('\n');
}

// Overlay font choices. All stacks resolve to fonts already present on the
// device or the app bundle, so nothing is fetched from a CDN (self-hosted
// rule). Add bundled .woff2 families here later if a brand font is wanted.

export interface FontChoice {
  key: string;
  label: string;
  stack: string;
}

export const FONTS: FontChoice[] = [
  {
    key: 'sans',
    label: 'Sans',
    stack:
      'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  },
  {
    key: 'condensed',
    label: 'Condensed',
    stack:
      '"Arial Narrow", "Helvetica Neue", "Roboto Condensed", system-ui, sans-serif',
  },
  {
    key: 'serif',
    label: 'Serif',
    stack: 'ui-serif, Georgia, "Times New Roman", Times, serif',
  },
  {
    key: 'mono',
    label: 'Mono',
    stack:
      'ui-monospace, "SF Mono", "Cascadia Code", "Roboto Mono", Menlo, Consolas, monospace',
  },
  {
    key: 'rounded',
    label: 'Rounded',
    stack:
      '"SF Pro Rounded", "Hiragino Maru Gothic Pro", "Varela Round", system-ui, sans-serif',
  },
];

export function fontStack(key: string): string {
  return (FONTS.find((f) => f.key === key) || FONTS[0]).stack;
}

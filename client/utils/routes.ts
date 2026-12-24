/**
 * Every page has exactly one address. Older names and short forms still work, but they lead to that one address,
 * so a page never opens twice under different names and the sidebar always marks the right one.
 */
const ALIASES: Record<string, string> = {
  '': 'overview',
  '#': 'overview',
  ai: 'assistant',
  hub: 'portal',
  system: 'computer',
  commands: 'scripts',
  runners: 'scripts',
  catalog: 'changelog',
  portfolio: 'changelog',
  showcase: 'changelog',
  updates: 'code-updates',
  'codebase-updates': 'code-updates',
  'git-updates': 'code-updates',
  'packages-dashboard': 'packages',
  'package/dashboard': 'packages',
  'docs-dashboard': 'docs',
  'doc/dashboard': 'docs',
  'docs/dashboard': 'docs',
  'docs/hub': 'docs',
  logger: 'packages/logger',
  runner: 'packages/runner',
  config: 'packages/config',
};

const FOLDERS: Array<[RegExp, string]> = [[/^project\//, 'projects/'], [/^package\//, 'packages/'], [/^doc\//, 'docs/']];

export interface RouteLookups {
  /** The address part of a guide for its id, slug or an older name. */
  guide: (name: string) => string | undefined;
  /** The tab of an Everyday page for a short name such as "notes". */
  everyday: (route: string) => string | undefined;
}

/** The one address of a page, for any name it is known by. */
export function canonicalRoute(route: string, { guide, everyday }: RouteLookups): string {
  const typed = route.trim().replace(/^#/, '').replace(/\/+$/, '');
  const known = ALIASES[typed];
  if (known) return known;
  const [shape, folder] = FOLDERS.find(([short]) => short.test(typed)) ?? [];
  const id = shape ? typed.replace(shape, folder!) : typed;
  if (id.includes('/') && !id.startsWith('docs/')) {
    const tab = id.startsWith('everyday/') ? everyday(id) : undefined;
    return tab ? `everyday/${tab}` : id;
  }
  const tab = everyday(id);
  if (tab) return `everyday/${tab}`;
  const [name, ...rest] = id.replace(/^docs\//, '').split('/');
  const slug = id === 'docs' ? undefined : guide(name);
  return slug ? ['docs', slug, ...rest].join('/') : id;
}

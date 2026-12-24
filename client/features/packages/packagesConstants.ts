export const PACKAGE_ECOSYSTEM_TAGS = {
  NPM: 'NPM',
  PYTHON: 'PY',
  TYPESCRIPT: 'TS',
  CONFIG: 'CFG',
} as const;

export const PACKAGE_SORT_OPTIONS = [
  { id: 'name-asc', label: 'Name (A-Z)' },
  { id: 'name-desc', label: 'Name (Z-A)' },
  { id: 'exports-desc', label: 'Most Exports' },
] as const;

export const PACKAGE_DEFAULT_TAB = 'docs';

export type { PackageMetaInfo } from '../../types';

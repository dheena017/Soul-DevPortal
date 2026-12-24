export const DEFAULT_PROJECT_FRAMEWORK_OPTIONS = ['all', 'React 19', 'Vite 8', 'Tailwind v4', 'FastAPI'] as const;

export const PROJECT_STATUS_REFRESH_INTERVAL_MS = 5000;

export type { ProjectBrandInfo } from '../../types';

/**
 * The project's brand name from the API; without one, its all-caps title in Title Case,
 * keeping abbreviations (AI, API, ERP, QR, etc.) intact.
 */
export function formatProjectTitle(project: {
  id: string;
  title?: string;
  brand?: { name?: string } | null;
}): string {
  if (project.brand?.name) return project.brand.name;
  const fallbackTitle = project.title;
  if (!fallbackTitle) return project.id;

  const acronyms = new Set(['AI', 'API', 'ERP', 'QR', 'AST', 'TTS', 'REST', 'PWA', 'CMS', 'SQL', 'DB', 'UI', 'UX', 'FE', 'BE']);
  return fallbackTitle
    .toLowerCase()
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase();
      if (acronyms.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/** Folder of a project, relative to the workspace root. */
export function getProjectPath(project: { id: string; relativePath?: string }): string {
  return project.relativePath || `Soul-DevPortal-Projects/${project.id}`;
}

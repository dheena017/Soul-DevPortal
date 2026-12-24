import { getDocGuides } from '../../services/workspaceCatalog';

export interface GuideMeta {
  id: string;
  slug: string;
  title: string;
  breadcrumb: string;
  description: string;
  icon: string;
  filename: string;
  folder: string;
  mainFile: string;
  rulesFile: string;
  category: string;
  badge: string;
  version: string;
  sectionsCount: number;
  readTime: string;
  targetAudience: string;
  topics: string[];
  keyHighlights: string[];
  complianceStatus: string;
  aliases?: string[];
  updatedAt?: string;
  relativeTime?: string;
  commitHash?: string;
}

/**
 * The docs guides come from the API (/api/workspace "guides", one per Soul-DevPortal-Docs folder with a
 * guide.json). Until it answers there are none.
 */
export function findGuideMeta(identifier: string): GuideMeta | undefined {
  const clean = identifier.toLowerCase().trim().replace(/^docs?\//, '');

  return getDocGuides().find(
    (g) =>
      g.id === clean ||
      g.slug === clean ||
      (g.aliases && g.aliases.includes(clean)) ||
      g.category === clean ||
      g.folder === clean
  );
}

import type { WorkspaceCommand } from '../../services/workspaceCatalog';

/**
 * A root package.json script as the scripts page shows it. Everything but the badge colour comes from
 * the API: the command from "scripts", the description, category and badge from "scriptsInfo", and
 * the ports from projects.json.
 */
export interface ScriptDefinition {
  id: string;
  name: string;
  command: string;
  description: string;
  category: string;
  badge: string;
  badgeClass: string;
  ports?: string;
  isCanonical: boolean;
}

const BADGE_CLASS_BY_CATEGORY: Record<string, string> = {
  apps: 'badge-app',
  portal: 'badge-portal',
  pipeline: 'badge-build',
  setup: 'badge-setup',
};

/** Badge colour: by category, with client-only and server-only starters told apart. */
function badgeClassFor(command: WorkspaceCommand): string {
  const byCategory = BADGE_CLASS_BY_CATEGORY[command.category];
  if (byCategory) return byCategory;
  if (command.id.endsWith(':client')) return 'badge-client';
  if (command.id.endsWith(':server')) return 'badge-server';
  return 'badge-orch';
}

export function toScriptDefinition(command: WorkspaceCommand): ScriptDefinition {
  return {
    id: command.id,
    name: command.name,
    command: command.command,
    description: command.description || `Runs ${command.command}`,
    category: command.category || 'orchestration',
    badge: command.badge || (command.category || 'command').toUpperCase(),
    badgeClass: badgeClassFor(command),
    ports: command.ports || undefined,
    isCanonical: command.isCanonical,
  };
}

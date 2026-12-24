/**
 * What the workspace API last sent about projects, docs guides, root scripts and the portal itself,
 * for code that only has an id or runs outside a page (routes, task pickers, search, stores).
 * main.tsx fills it each time /api/workspace answers.
 * Empty until then: nothing here is written by hand.
 */
import { useSyncExternalStore } from 'react';
import type { ProjectData } from '../types';
import type { GuideMeta } from '../features/docs/docsConstants';

/** The portal's own ports and links, from /api/workspace "portal" (projects.json and the root package.json). */
export interface PortalInfo {
  clientPort?: number;
  serverPort?: number;
  version?: string;
  author: string;
  repositoryUrl: string;
  packagesRepositoryUrl: string;
  owner: string;
  ownerUrl: string;
}

/** A root package.json script, with what "scriptsInfo" says about it and the ports it uses. */
export interface WorkspaceCommand {
  id: string;
  name: string;
  command: string;
  category: string;
  description: string;
  badge: string;
  ports?: string | null;
  isCanonical: boolean;
}

interface Catalog {
  projects: ProjectData[];
  guides: GuideMeta[];
  commands: WorkspaceCommand[];
  portal: PortalInfo;
}

const NO_PORTAL_INFO: PortalInfo = { author: '', repositoryUrl: '', packagesRepositoryUrl: '', owner: '', ownerUrl: '' };

let catalog: Catalog = { projects: [], guides: [], commands: [], portal: NO_PORTAL_INFO };
const listeners = new Set<() => void>();

export function setWorkspaceCatalog(next: Partial<Catalog>): void {
  catalog = { ...catalog, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getDocGuides = (): GuideMeta[] => catalog.guides;
export const getCatalogProjects = (): ProjectData[] => catalog.projects;
export const getWorkspaceCommands = (): WorkspaceCommand[] => catalog.commands;
export const getPortalInfo = (): PortalInfo => catalog.portal;

export function useWorkspaceCommands(): WorkspaceCommand[] {
  return useSyncExternalStore(subscribe, getWorkspaceCommands);
}

export function usePortalInfo(): PortalInfo {
  return useSyncExternalStore(subscribe, getPortalInfo);
}

export function useDocGuides(): GuideMeta[] {
  return useSyncExternalStore(subscribe, getDocGuides);
}

export function useCatalogProjects(): ProjectData[] {
  return useSyncExternalStore(subscribe, getCatalogProjects);
}

/** The brand (name, icon, colours) the API sent for a project, if it has one. */
export function findProjectBrand(projectId: string | undefined) {
  if (!projectId) return undefined;
  return catalog.projects.find((p) => p.id === projectId)?.brand || undefined;
}

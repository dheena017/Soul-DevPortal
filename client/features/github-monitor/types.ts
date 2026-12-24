export interface Repo {
  full_name: string;
  owner: string;
  description: string;
  language: string;
  license: string;
  topics: string[];
  stars: number;
  forks: number;
  issues: number;
  size_kb: number;
  homepage: string;
  archived: boolean;
  created_at: string;
  pushed_at: string;
  score: number;
  avatar?: string;
  /** "User" or "Organization"; empty for facts saved before this was read. */
  owner_type?: string;
  fork?: boolean;
  branch?: string;
  /** Seconds since 1970; missing or 0 when the facts never came from GitHub itself. */
  fetched_at?: number;
  /** GitHub has no public project with this name any more. */
  gone?: boolean;
  watched: boolean;
  downloaded: boolean;
}

export interface Commit { sha: string; message: string; author: string; avatar: string; account: boolean; at: string }
export interface Person { login: string; commits: number; avatar: string; account: boolean }
export interface Count { name: string; count: number }
export interface Change { full_name: string; field: string; old: string; new: string; at: number }
export interface Collection { items: Repo[]; total: number; languages: Count[]; topics: Count[] }

export interface Filters {
  q: string;
  languages: string[];
  topics: string[];
  sort: string;
  minStars: number;
  minForks: number;
  createdAfter: string;
  updatedAfter: string;
  licensed: boolean;
  active: boolean;
}

export const NO_FILTERS: Filters = { q: '', languages: [], topics: [], sort: 'score', minStars: 0, minForks: 0, createdAfter: '', updatedAfter: '', licensed: false, active: false };

/** What every section can do with a project. */
export interface RepoActions {
  onOpen: (name: string) => void;
  onWatch: (repo: Repo) => void;
  onTopic: (topic: string) => void;
}

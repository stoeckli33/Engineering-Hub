import type { ComponentType } from 'react';

export type RegistryPath = `/${string}`;
export type DevelopmentStatus = 'planned' | 'in-development' | 'available';

export const statusLabels = {
  planned: 'Geplant',
  'in-development': 'In Entwicklung',
  available: 'Verfügbar',
} satisfies Record<DevelopmentStatus, string>;

interface EntryDetails {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly path: RegistryPath;
  readonly category?: string;
  readonly status?: DevelopmentStatus;
  readonly searchTerms?: readonly string[];
  readonly synonyms?: readonly string[];
  readonly searchContent?: readonly string[];
}

export interface CategoryEntry extends EntryDetails {
  readonly kind: 'category';
  readonly defaultChildId?: string;
  readonly overviewGroups?: readonly { id: string; title: string; entryIds: readonly string[] }[];
  readonly children: readonly RegistryEntry[];
}

export interface ToolModuleProps {
  tool: ToolEntry;
}

export type ToolEntry = EntryDetails & {
  readonly kind: 'tool';
  readonly category: string;
  readonly redirects?: readonly { from: RegistryPath; search: string }[];
} & (
  | { readonly status: 'planned'; readonly module?: ComponentType<ToolModuleProps> }
  | { readonly status: Exclude<DevelopmentStatus, 'planned'>; readonly module: ComponentType<ToolModuleProps> }
);

export type RegistryEntry = CategoryEntry | ToolEntry;

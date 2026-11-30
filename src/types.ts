export type ContinentId = 'all' | 'europe' | 'americas' | 'asia' | 'africa' | 'oceania' | 'antarctica';

export type SovereigntyScope = 'un' | 'all';

export interface FlagEra {
  /** Relative path under public/flags/, e.g. "iso/es.svg" or "hist/es-1931.svg" */
  svg: string;
  /** First year this flag was in use (inclusive) */
  from: number;
  /** Last year this flag was in use (inclusive), null = current */
  to: number | null;
  /** Historical regime / flag title in Spanish */
  title: string;
  /** Short vexillological/historical context note */
  note?: string;
  /** Official or approximate aspect ratio (width / height), e.g. 1.5 for 3:2 */
  ratio?: string;
}

export interface OrgMembership {
  org: string;
  from: number;
  to: number | null;
}

export type LegalStatus =
  | 'un-member'
  | 'un-observer'
  | 'free-association'
  | 'sui-generis'
  | 'limited-recognition'
  | 'territory'
  | 'micronation'
  | 'historical';

export interface FlagEntity {
  id: string;
  iso2?: string;
  nameEs: string;
  nameEn: string;
  /** Optional historical display names per era, e.g. "Imperio Alemán" in 1914 */
  historicalNames?: Array<{ from: number; to: number; nameEs: string; nameEn?: string }>;
  aliases: string[];
  capitalEs: string;
  continent: Exclude<ContinentId, 'all'>;
  subregion?: string;
  latlng?: [number, number];
  /** True for the ONU scope: 193 members + 2 observers + 2 free association (Cook, Niue) + Antarctica + SMOM (199 today) */
  unScope: boolean;
  /** Legal status category matching international law spectrum */
  legalStatus: LegalStatus;
  /** True if the entity is an observer state rather than full member */
  unObserver?: boolean;
  /** True if the entity is dissolved/historical (e.g. USSR, Yugoslavia, Austria-Hungary) */
  historicalOnly?: boolean;
  /** Existence range on the 1900–2026 timeline */
  existFrom: number;
  existTo: number | null;
  /** Dominant flag visual cluster for ultra-hard Clásico distractors */
  visualGroup: string;
  /** Curated exact visual twins & notorious cognitive/name traps */
  trapPeers?: string[];
  /** Main colors for similarity matching */
  colors: string[];
  /** Official modern aspect ratio string, e.g. "3:2", "1:1", "2:1" */
  ratio: string;
  /** Chronological flag timeline (oldest -> newest) */
  flags: FlagEra[];
  /** Organization memberships with start/end years */
  memberships: OrgMembership[];
}

export interface OrganizationDef {
  id: string;
  nameEs: string;
  shortEs: string;
  description: string;
  from: number;
  to: number | null;
  category: 'global' | 'regional' | 'historical' | 'cultural';
  badgeColor: string;
}

export interface Dataset {
  generatedAt: string;
  minYear: number;
  maxYear: number;
  organizations: OrganizationDef[];
  /** Quantized 9x6 RGB perceptual fingerprints (162 hex chars) keyed by SVG relative path */
  svgSignatures: Record<string, string>;
  entities: FlagEntity[];
}

export interface ResolvedEntity {
  entity: FlagEntity;
  year: number;
  displayName: string;
  activeFlag: FlagEra;
  activeOrgs: string[];
}

export type QuizMode = 'multiple' | 'reverse' | 'typing';

export interface PlayerStats {
  totalAnswered: number;
  totalCorrect: number;
  bestStreak: number;
  currentStreak: number;
  chronoBestScore: number;
  chronoPlayed: number;
  masteredIds: string[];
}

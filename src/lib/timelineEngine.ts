import type {
  ContinentId,
  Dataset,
  FlagEntity,
  FlagEra,
  LegalStatus,
  OrganizationDef,
  ResolvedEntity,
  SovereigntyScope,
} from '../types';

export const LEGAL_STATUS_LABELS: Record<LegalStatus, string> = {
  'un-member': 'Miembro de la ONU',
  'un-observer': 'Observador de la ONU',
  'free-association': 'Libre asociación (ONU)',
  'sui-generis': 'Entidad sui generis',
  'limited-recognition': 'Reconocimiento limitado / de facto',
  territory: 'Territorio no soberano',
  micronation: 'Micronación',
  historical: 'Estado histórico',
};

export const CONTINENTS: Array<{ id: ContinentId; label: string }> = [
  { id: 'all', label: 'Todo el mundo' },
  { id: 'europe', label: 'Europa' },
  { id: 'americas', label: 'América' },
  { id: 'asia', label: 'Asia' },
  { id: 'africa', label: 'África' },
  { id: 'oceania', label: 'Oceanía' },
  { id: 'antarctica', label: 'Antártida' },
];

export const CONTINENT_LABELS: Record<Exclude<ContinentId, 'all'>, string> = {
  europe: 'Europa',
  americas: 'América',
  asia: 'Asia',
  africa: 'África',
  oceania: 'Oceanía',
  antarctica: 'Antártida',
};

export const TIMELINE_PRESETS: Array<{ year: number; label: string; hint: string }> = [
  { year: 1900, label: '1900', hint: 'Imperios clásicos' },
  { year: 1914, label: '1914', hint: 'I Guerra Mundial' },
  { year: 1922, label: '1922', hint: 'Fundación URSS · Soc. Naciones' },
  { year: 1939, label: '1939', hint: 'II Guerra Mundial' },
  { year: 1945, label: '1945', hint: 'Nacimiento de la ONU' },
  { year: 1960, label: '1960', hint: 'Año de África' },
  { year: 1975, label: '1975', hint: 'Guerra Fría' },
  { year: 1989, label: '1989', hint: 'Caída del Muro' },
  { year: 1995, label: '1995', hint: 'Mundo postsoviético' },
  { year: 2026, label: 'Hoy (2026)', hint: 'Banderas actualizadas' },
];

export function flagUrl(svgPath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}flags/${svgPath.replace(/^\/+/, '')}`;
}

export function isWithinRange(year: number, from: number, to: number | null): boolean {
  return year >= from && (to === null || year <= to);
}

export function getDisplayNameForYear(entity: FlagEntity, year: number): string {
  if (entity.historicalNames) {
    for (const hn of entity.historicalNames) {
      if (year >= hn.from && year <= hn.to) {
        return hn.nameEs;
      }
    }
  }
  return entity.nameEs;
}

export function getFlagForYear(entity: FlagEntity, year: number): FlagEra | null {
  // Prefer exact interval match (checking newest first on boundary overlap years)
  for (let i = entity.flags.length - 1; i >= 0; i--) {
    const f = entity.flags[i];
    if (isWithinRange(year, f.from, f.to)) {
      return f;
    }
  }
  return null;
}

export function getActiveOrgsForEntity(entity: FlagEntity, year: number): string[] {
  const orgs: string[] = [];
  for (const m of entity.memberships) {
    if (isWithinRange(year, m.from, m.to)) {
      orgs.push(m.org);
    }
  }
  return orgs;
}

export function getActiveOrganizationsForYear(
  dataset: Dataset,
  year: number,
): Array<OrganizationDef & { memberCount: number }> {
  const counts = new Map<string, number>();

  for (const entity of dataset.entities) {
    if (!isWithinRange(year, entity.existFrom, entity.existTo)) continue;
    if (!getFlagForYear(entity, year)) continue;
    for (const m of entity.memberships) {
      if (isWithinRange(year, m.from, m.to)) {
        counts.set(m.org, (counts.get(m.org) || 0) + 1);
      }
    }
  }

  return dataset.organizations
    .filter((org) => isWithinRange(year, org.from, org.to) && (counts.get(org.id) || 0) >= 2)
    .map((org) => ({
      ...org,
      memberCount: counts.get(org.id) || 0,
    }));
}

export function getResolvedEntitiesForYear(
  dataset: Dataset,
  year: number,
  filters: {
    continent?: ContinentId;
    organizationId?: string | null;
    scope?: SovereigntyScope;
  } = {},
): ResolvedEntity[] {
  const { continent = 'all', organizationId = null, scope = 'un' } = filters;
  const results: ResolvedEntity[] = [];

  for (const entity of dataset.entities) {
    if (!isWithinRange(year, entity.existFrom, entity.existTo)) continue;
    const activeFlag = getFlagForYear(entity, year);
    if (!activeFlag) continue;

    if (continent !== 'all' && entity.continent !== continent) continue;

    const activeOrgs = getActiveOrgsForEntity(entity, year);

    if (organizationId) {
      if (!activeOrgs.includes(organizationId)) continue;
    } else if (scope === 'un') {
      // Muestra únicamente estados soberanos (195 ONU + observadores hoy; imperios/estados soberanos en épocas anteriores)
      if (!entity.unScope) continue;
    }

    results.push({
      entity,
      year,
      displayName: getDisplayNameForYear(entity, year),
      activeFlag,
      activeOrgs,
    });
  }

  return results.sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
}

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const temp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[a.length];
}

export function getAcceptedNames(item: ResolvedEntity): string[] {
  const names = new Set<string>([
    item.displayName,
    item.entity.nameEs,
    item.entity.nameEn,
    ...item.entity.aliases,
  ]);
  if (item.entity.historicalNames) {
    for (const hn of item.entity.historicalNames) {
      if (item.year >= hn.from && item.year <= hn.to) {
        names.add(hn.nameEs);
        if (hn.nameEn) names.add(hn.nameEn);
      }
    }
  }
  return Array.from(names).filter(Boolean);
}

export function isTypingAnswerCorrect(guess: string, target: ResolvedEntity): boolean {
  const normGuess = normalizeText(guess);
  if (!normGuess) return false;

  const candidates = getAcceptedNames(target).map(normalizeText);
  for (const cand of candidates) {
    if (!cand) continue;
    if (normGuess === cand) return true;
    // Allow minor 1-char typo for names >= 6 chars, 2-char typo for names >= 11 chars
    const maxDist = cand.length >= 11 ? 2 : cand.length >= 6 ? 1 : 0;
    if (maxDist > 0 && levenshtein(normGuess, cand) <= maxDist) {
      return true;
    }
  }
  return false;
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickQuizOptions(
  target: ResolvedEntity,
  pool: ResolvedEntity[],
  count: number,
  trapMode: boolean,
  fallbackPool: ResolvedEntity[] = [],
): ResolvedEntity[] {
  const seen = new Set<string>([target.entity.id]);
  const others: ResolvedEntity[] = [];
  for (const item of pool) {
    if (!seen.has(item.entity.id)) {
      seen.add(item.entity.id);
      others.push(item);
    }
  }
  // If filtered pool has fewer than `count - 1` distractors (e.g. Antarctica), top up from same-year global pool
  if (others.length < count - 1 && fallbackPool.length > 0) {
    for (const item of shuffle(fallbackPool)) {
      if (!seen.has(item.entity.id)) {
        seen.add(item.entity.id);
        others.push(item);
      }
      if (others.length >= count + 6) break;
    }
  }

  if (others.length <= count - 1) {
    return shuffle([target, ...others]);
  }

  if (!trapMode) {
    return shuffle([target, ...shuffle(others).slice(0, count - 1)]);
  }

  // Modo Trampa: rank distractors by visualGroup match + shared color palette + same continent
  const targetColors = new Set(target.entity.colors);
  const scored = others.map((cand) => {
    let score = Math.random() * 1.4;
    if (cand.entity.visualGroup === target.entity.visualGroup && target.entity.visualGroup !== 'unique') {
      score += 8;
    }
    let sharedColors = 0;
    for (const c of cand.entity.colors) {
      if (targetColors.has(c)) sharedColors++;
    }
    score += sharedColors * 1.8;
    if (cand.entity.continent === target.entity.continent) {
      score += 1.2;
    }
    return { cand, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topTraps = shuffle(scored.slice(0, Math.min(count + 4, scored.length)).map((s) => s.cand)).slice(0, count - 1);
  return shuffle([target, ...topTraps]);
}

export function buildLetterMask(name: string): string {
  const words = name.trim().split(/\s+/);
  return words
    .map((word) => {
      const chars = Array.from(word);
      if (chars.length <= 2) return chars[0] + '_'.repeat(Math.max(0, chars.length - 1));
      return chars[0] + chars.slice(1, -1).map((c) => (/[a-zA-ZÀ-ÿ]/.test(c) ? '_' : c)).join('') + chars[chars.length - 1];
    })
    .join('  ');
}

export interface ChronoQuestion {
  entity: FlagEntity;
  flag: FlagEra;
  /** Target year window [from, to] */
  minTargetYear: number;
  maxTargetYear: number;
}

export function getMultiFlagCountries(dataset: Dataset): FlagEntity[] {
  return dataset.entities
    .filter((e) => e.flags.length >= 2)
    .sort((a, b) => b.flags.length - a.flags.length || a.nameEs.localeCompare(b.nameEs, 'es'));
}

export function scoreChronoGuess(guessedYear: number, flag: FlagEra, maxYear = 2026): {
  points: number;
  yearsOff: number;
  exactWindow: boolean;
} {
  const end = flag.to ?? maxYear;
  if (guessedYear >= flag.from && guessedYear <= end) {
    // Inside exact active era! Award 850–1000 depending on proximity to adoption year (or 1000 if exact adoption!)
    const distFromAdoption = Math.abs(guessedYear - flag.from);
    if (distFromAdoption === 0) return { points: 1000, yearsOff: 0, exactWindow: true };
    const span = Math.max(1, end - flag.from);
    const bonus = Math.round(150 * Math.max(0, 1 - distFromAdoption / span));
    return { points: 850 + bonus, yearsOff: 0, exactWindow: true };
  }
  const yearsOff = guessedYear < flag.from ? flag.from - guessedYear : guessedYear - end;
  const points = Math.max(0, Math.round(800 * Math.exp(-yearsOff / 18)));
  return { points, yearsOff, exactWindow: false };
}

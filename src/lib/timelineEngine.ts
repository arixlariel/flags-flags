import type {
  ContinentId,
  Dataset,
  FlagEntity,
  FlagEra,
  LegalStatus,
  OrganizationDef,
  ResolvedEntity,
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
  continent: ContinentId = 'all',
): Array<OrganizationDef & { memberCount: number }> {
  const globalCounts = new Map<string, number>();
  const continentUnCount = { value: 0 };

  for (const entity of dataset.entities) {
    if (!isWithinRange(year, entity.existFrom, entity.existTo)) continue;
    if (!getFlagForYear(entity, year)) continue;
    for (const m of entity.memberships) {
      if (isWithinRange(year, m.from, m.to)) {
        globalCounts.set(m.org, (globalCounts.get(m.org) || 0) + 1);
        if (m.org === 'un' && (continent === 'all' || entity.continent === continent)) {
          continentUnCount.value += 1;
        }
      }
    }
  }

  return dataset.organizations
    .filter((org) => isWithinRange(year, org.from, org.to) && (globalCounts.get(org.id) || 0) >= 2)
    .map((org) => ({
      ...org,
      memberCount:
        org.id === 'un' && continent !== 'all'
          ? continentUnCount.value
          : globalCounts.get(org.id) || 0,
    }));
}

export function getResolvedEntitiesForYear(
  dataset: Dataset,
  year: number,
  filters: {
    continent?: ContinentId;
    organizationId?: string | null;
  } = {},
): ResolvedEntity[] {
  const { continent = 'all', organizationId = null } = filters;
  const results: ResolvedEntity[] = [];

  for (const entity of dataset.entities) {
    if (!isWithinRange(year, entity.existFrom, entity.existTo)) continue;
    const activeFlag = getFlagForYear(entity, year);
    if (!activeFlag) continue;

    if (continent !== 'all' && entity.continent !== continent) continue;

    const activeOrgs = getActiveOrgsForEntity(entity, year);

    if (organizationId && !activeOrgs.includes(organizationId)) {
      continue;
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

export function isTypingAnswerCorrect(
  guess: string,
  target: ResolvedEntity,
  otherPool: ResolvedEntity[] = [],
): boolean {
  const normGuess = normalizeText(guess);
  if (!normGuess) return false;

  const candidates = getAcceptedNames(target).map(normalizeText).filter(Boolean);
  for (const cand of candidates) {
    if (normGuess === cand) return true;
  }

  // Never forgive a "typo" if the player actually typed another real entity's name (e.g. Zambia vs Gambia, Irak vs Irán)
  for (const other of otherPool) {
    if (other.entity.id === target.entity.id) continue;
    for (const otherName of getAcceptedNames(other)) {
      if (normalizeText(otherName) === normGuess) {
        return false;
      }
    }
  }

  for (const cand of candidates) {
    const maxDist = cand.length >= 13 ? 2 : cand.length >= 7 ? 1 : 0;
    if (maxDist > 0 && levenshtein(normGuess, cand) <= maxDist) {
      return true;
    }
  }
  return false;
}

export interface CompetitiveScoreResult {
  points: number;
  baseTimePoints: number;
  hintPenaltyPct: number;
  elapsedSeconds: number;
}

export const HINT_PENALTY_PCT: Record<number, number> = {
  0: 0,
  1: 25,
  2: 50,
  3: 75,
};

/**
 * High-precision competitive scoring (0.01s resolution):
 * - <= 1.50s: 1,000 base pts
 * - > 1.50s: smooth exponential decay (1000 * e^(-0.055 * (t - 1.5))), floor 150 base pts
 * - Each hint deducts 25% (-25% / -50% / -75%)
 * - Revealing the answer (only unlocked after spending all 3 hints) yields 0 pts (-100%)
 */
export function scoreCompetitiveAnswer(
  elapsedMs: number,
  hintsUsed: number,
  gaveUp: boolean,
): CompetitiveScoreResult {
  const elapsedSeconds = Math.max(0, Math.round(elapsedMs / 10) / 100);
  const clampedHints = Math.max(0, Math.min(3, hintsUsed));
  const hintPenaltyPct = gaveUp ? 100 : (HINT_PENALTY_PCT[clampedHints] ?? 75);

  if (gaveUp) {
    return {
      points: 0,
      baseTimePoints: 0,
      hintPenaltyPct: 100,
      elapsedSeconds,
    };
  }

  const overtime = Math.max(0, elapsedSeconds - 1.5);
  const rawTimePts = overtime <= 0 ? 1000 : 1000 * Math.exp(-0.055 * overtime);
  const baseTimePoints = Math.max(150, Math.round(rawTimePts));
  const multiplier = (100 - hintPenaltyPct) / 100;
  const points = Math.max(1, Math.round(baseTimePoints * multiplier));

  return {
    points,
    baseTimePoints,
    hintPenaltyPct,
    elapsedSeconds,
  };
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface DecodedSig {
  /** 54 pixels (9x6), 3 bytes each (R, G, B in 0..255) */
  rgb: Uint8Array;
  /** 10 perceptual color buckets normalized to sum to 1 */
  hist: Float32Array;
}

const sigCache = new Map<string, DecodedSig>();

function classifyColorBucket(r: number, g: number, b: number): number {
  // 0: white, 1: black/dark-gray, 2: light/mid-gray, 3: red, 4: maroon/dark-red,
  // 5: orange, 6: yellow/gold, 7: green, 8: sky/cyan-blue, 9: navy/royal-blue
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;
  if (min > 205) return 0; // white
  if (max < 55) return 1; // black
  if (sat < 0.2) return max > 175 ? 0 : max < 85 ? 1 : 2;
  if (r >= g && r >= b) {
    if (g > 150 && b < 105) return 6; // yellow/gold
    if (g >= 80 && g <= 165 && b < 90 && r - g < 135) return 5; // orange
    return r < 145 ? 4 : 3; // maroon vs bright red
  }
  if (g >= r && g >= b) {
    if (b > 135 && g - b < 55) return 8; // cyan / light blue
    return 7; // green
  }
  // Blue dominant
  return g > 110 || max > 195 ? 8 : 9; // sky blue vs navy/royal blue
}

function decodeSvgSignature(sig: string | undefined): DecodedSig | null {
  if (!sig || sig.length < 162) return null;
  const cached = sigCache.get(sig);
  if (cached) return cached;
  const rgb = new Uint8Array(54 * 3);
  const hist = new Float32Array(10);
  for (let i = 0; i < 54; i++) {
    const r = parseInt(sig[i * 3], 16) * 17;
    const g = parseInt(sig[i * 3 + 1], 16) * 17;
    const b = parseInt(sig[i * 3 + 2], 16) * 17;
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    hist[classifyColorBucket(r, g, b)] += 1 / 54;
  }
  const decoded: DecodedSig = { rgb, hist };
  sigCache.set(sig, decoded);
  return decoded;
}

function redmeanPixelDist(a: Uint8Array, ia: number, b: Uint8Array, ib: number): number {
  const r1 = a[ia];
  const g1 = a[ia + 1];
  const b1 = a[ia + 2];
  const r2 = b[ib];
  const g2 = b[ib + 1];
  const b2 = b[ib + 2];
  const rm = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 765;
}

function computeVisualSimilarityScore(sigA: DecodedSig | null, sigB: DecodedSig | null): number {
  if (!sigA || !sigB) return 0;
  const a = sigA.rgb;
  const b = sigB.rgb;

  let dDir = 0;
  let dFlipX = 0;
  let dFlipY = 0;
  let dRot180 = 0;
  let dTrans = 0;
  let dCanton = 0;

  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 9; x++) {
      const i = (y * 9 + x) * 3;
      dDir += redmeanPixelDist(a, i, b, i);
      dFlipX += redmeanPixelDist(a, i, b, (y * 9 + (8 - x)) * 3);
      dFlipY += redmeanPixelDist(a, i, b, ((5 - y) * 9 + x) * 3);
      dRot180 += redmeanPixelDist(a, i, b, ((5 - y) * 9 + (8 - x)) * 3);
      const tx = Math.floor((y * 9) / 6);
      const ty = Math.floor((x * 6) / 9);
      dTrans += redmeanPixelDist(a, i, b, (ty * 9 + tx) * 3);
      if (y < 3 && x < 4) {
        dCanton += redmeanPixelDist(a, i, b, i);
      }
    }
  }

  const bestGridSim = Math.max(
    1 - dDir / 54,
    (1 - dFlipX / 54) * 0.96,
    (1 - dFlipY / 54) * 0.96,
    (1 - dRot180 / 54) * 0.91,
    (1 - dTrans / 54) * 0.88,
  );
  const cantonSim = 1 - dCanton / 12;

  // Color-palette histogram intersection (0..1)
  let histOverlap = 0;
  for (let k = 0; k < 10; k++) {
    histOverlap += Math.min(sigA.hist[k], sigB.hist[k]);
  }

  // Non-linear sharpening so truly identical/twin flags pull cleanly ahead of loosely colored flags
  const sharpGrid = Math.pow(Math.max(0, bestGridSim), 1.65) * 44;
  const sharpCanton = Math.pow(Math.max(0, cantonSim), 1.8) * 9;
  const sharpHist = Math.pow(Math.max(0, histOverlap), 1.35) * 18;

  return sharpGrid + sharpCanton + sharpHist;
}

function computeNameTrapScore(nameA: string, nameB: string): number {
  const a = normalizeText(nameA);
  const b = normalizeText(nameB);
  if (!a || !b || a === b) return 0;

  // Ignore generic leading stopwords when checking prefix confusion
  const stripGeneric = (s: string) =>
    s.replace(/^(republica|islas|isla|san|santa|santo|estados|reino|principado|territorio|tierras)\s+(de\s+|del\s+|la\s+|las\s+|los\s+)?/, '');
  const sa = stripGeneric(a);
  const sb = stripGeneric(b);

  // Direct short edit distance on full or stripped name (e.g. Irán/Irak, Níger/Nigeria, Malí/Malaui, Gambia/Zambia, Eslovenia/Eslovaquia)
  const dist = Math.min(levenshtein(a, b), sa && sb ? levenshtein(sa, sb) : 99);
  if (dist <= 2) return 11;
  if (dist === 3 && Math.min(a.length, b.length) >= 5) return 7.5;

  // Shared strong prefix (e.g. Guinea / Guinea-Bisáu / Guinea Ecuatorial, Sudán / Sudán del Sur, Corea…)
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) prefix++;
  if (prefix >= 5) return 7;

  // Shared core word (e.g. "congo", "guinea", "samoa", "virgenes", "dominica")
  const wordsA = new Set(a.split(' ').filter((w) => w.length >= 4 && !['islas', 'isla', 'republica', 'santa', 'santo', 'norte', 'sur', 'nueva', 'nuevo', 'del', 'las', 'los'].includes(w)));
  for (const w of b.split(' ')) {
    if (wordsA.has(w)) return 8.5;
  }
  return 0;
}

function computeGeoProximityScore(a: FlagEntity, b: FlagEntity): number {
  let score = 0;
  if (a.subregion && b.subregion && a.subregion === b.subregion) {
    score += 3.5;
  } else if (a.continent === b.continent) {
    score += 1.5;
  }
  if (a.latlng && b.latlng) {
    const dLat = a.latlng[0] - b.latlng[0];
    const dLon = a.latlng[1] - b.latlng[1];
    const approxDeg = Math.hypot(dLat, dLon);
    if (approxDeg < 15) score += 2.2;
    else if (approxDeg < 35) score += 1.0;
  }
  return score;
}

export function pickQuizOptions(
  target: ResolvedEntity,
  pool: ResolvedEntity[],
  count: number,
  svgSignatures: Record<string, string> = {},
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
    for (const item of fallbackPool) {
      if (!seen.has(item.entity.id)) {
        seen.add(item.entity.id);
        others.push(item);
      }
    }
  }

  if (others.length <= count - 1) {
    return shuffle([target, ...others]);
  }

  // Ultra-hard distractor engine: combines exact active-year SVG perceptual matching
  // (direct, flipX, flipY, rotate180, transpose, canton, 10-bucket color palette),
  // curated exact twin/trap graph, human name-confusion traps, ratio, and geography.
  const targetSig = decodeSvgSignature(svgSignatures[target.activeFlag.svg]);
  const targetColors = new Set(target.entity.colors);
  const targetPeers = new Set(target.entity.trapPeers || []);
  const targetRatio = target.activeFlag.ratio || target.entity.ratio;

  const scored = others.map((cand) => {
    const candSig = decodeSvgSignature(svgSignatures[cand.activeFlag.svg]);
    let score = computeVisualSimilarityScore(targetSig, candSig);

    // Direct curated twin / notorious human confusion peer
    if (targetPeers.has(cand.entity.id) || (cand.entity.trapPeers && cand.entity.trapPeers.includes(target.entity.id))) {
      score += 14.5;
    }

    // Same curated vexillological cluster
    if (cand.entity.visualGroup === target.entity.visualGroup && target.entity.visualGroup !== 'unique') {
      score += 7.0;
    }

    // Fallback metadata color overlap (extra boost if signatures unavailable)
    let sharedColors = 0;
    for (const c of cand.entity.colors) {
      if (targetColors.has(c)) sharedColors++;
    }
    score += sharedColors * 1.1;

    // Human name-confusion trap (Eslovenia/Eslovaquia, Guinea/*, Irán/Irak, Congo/*, etc.)
    score += computeNameTrapScore(target.displayName, cand.displayName);

    // Same official aspect ratio makes shape harder to distinguish
    const candRatio = cand.activeFlag.ratio || cand.entity.ratio;
    if (targetRatio && candRatio === targetRatio) {
      score += 2.2;
    }

    // Same subregion / neighbor proximity
    score += computeGeoProximityScore(target.entity, cand.entity);

    // Microscopic jitter only to break near-identical ties across games without losing real twins
    score += Math.random() * 0.75;

    return { cand, score };
  });

  scored.sort((a, b) => b.score - a.score);
  // Zero dilution: pick the exact top (count - 1) most brutal distractors
  const topTraps = scored.slice(0, count - 1).map((s) => s.cand);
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

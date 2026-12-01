import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Flag, Globe2, History, Scale } from 'lucide-react';
import rawDataset from './data/dataset.json';
import type { ContinentId, Dataset, PlayerStats } from './types';
import {
  getActiveOrganizationsForYear,
  getResolvedEntitiesForYear,
} from './lib/timelineEngine';
import {
  applyTheme,
  getInitialTheme,
  loadStats,
  recordChronoSession,
  recordQuizAnswer,
} from './lib/storage';
import { Header, type ActiveTab } from './components/Header';
import { TimelineBar } from './components/TimelineBar';
import { PlayView } from './components/PlayView';
import { MuseumView } from './components/MuseumView';
import { ChronoFlagView } from './components/ChronoFlagView';

const dataset = rawDataset as unknown as Dataset;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getInitialTheme());
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());

  // Shared Timeline & Filters across Play & Museum
  // Rule: either filter by Continent OR by Organization — EXCEPT 'un' (ONU), which combines freely with any Continent!
  const [year, setYear] = useState<number>(dataset.maxYear);
  const [continent, setContinent] = useState<ContinentId>('all');
  const [organizationId, setOrganizationId] = useState<string | null>('un');

  // Focus / Cross-tab navigation states
  const [isQuizRunning, setIsQuizRunning] = useState(false);
  const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
  const [preselectedChronoCountry, setPreselectedChronoCountry] = useState<string | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const activeOrgs = useMemo(
    () => getActiveOrganizationsForYear(dataset, year, continent),
    [year, continent],
  );

  const handleChangeContinent = useCallback((nextContinent: ContinentId) => {
    setContinent(nextContinent);
    // Keep 'un' if active (since Continent + ONU is valid), clear any other organization
    setOrganizationId((prevOrg) => (prevOrg === 'un' ? 'un' : null));
  }, []);

  const handleChangeOrganization = useCallback((nextOrgId: string | null) => {
    if (!nextOrgId) {
      setOrganizationId(null);
      return;
    }
    if (nextOrgId === 'un') {
      // ONU combines with whichever continent is selected
      setOrganizationId('un');
    } else {
      // Any non-UN organization is standalone (resets continent filter to global)
      setContinent('all');
      setOrganizationId(nextOrgId);
    }
  }, []);

  useEffect(() => {
    if (organizationId && !activeOrgs.some((o) => o.id === organizationId)) {
      setOrganizationId(null);
    }
  }, [activeOrgs, organizationId]);

  const pool = useMemo(
    () =>
      getResolvedEntitiesForYear(dataset, year, {
        continent: organizationId && organizationId !== 'un' ? 'all' : continent,
        organizationId,
      }),
    [year, continent, organizationId],
  );

  // Full same-year pool used only as fallback distractors when a tiny region (e.g. Antarctica) has < 6 flags
  const yearAllPool = useMemo(
    () => getResolvedEntitiesForYear(dataset, year, { continent: 'all', organizationId: null }),
    [year],
  );

  const historicalUnlockLabel = useMemo(() => {
    const histOrgs = activeOrgs.filter((o) => o.category === 'historical');
    if (histOrgs.length === 0) return undefined;
    const names = histOrgs.slice(0, 2).map((o) => o.shortEs).join(' · ');
    return histOrgs.length > 2 ? `${names} +${histOrgs.length - 2}` : names;
  }, [activeOrgs]);

  const handleRecordAnswer = useCallback((entityId: string, correct: boolean) => {
    setStats((prev) => recordQuizAnswer(prev, entityId, correct));
  }, []);

  const handleFinishChrono = useCallback((totalPoints: number) => {
    setStats((prev) => recordChronoSession(prev, totalPoints));
  }, []);

  const handleInspectFromQuiz = useCallback((entityId: string) => {
    setInspectedEntityId(entityId);
    setActiveTab('museum');
  }, []);

  const handleLaunchCountryChrono = useCallback((entityId: string) => {
    setPreselectedChronoCountry(entityId);
    setActiveTab('chrono');
  }, []);

  const showTimelineBar = (activeTab === 'play' && !isQuizRunning) || activeTab === 'museum';

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'museum') setInspectedEntityId(null);
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        stats={stats}
      />

      <main className="flex-1 max-w-[1480px] w-full mx-auto px-5 sm:px-8 lg:px-10 py-7 sm:py-10 space-y-6">
        {showTimelineBar && (
          <TimelineBar
            year={year}
            minYear={dataset.minYear}
            maxYear={dataset.maxYear}
            onChangeYear={setYear}
            entityCount={pool.length}
            historicalUnlockLabel={historicalUnlockLabel}
          />
        )}

        {activeTab === 'play' && (
          <PlayView
            dataset={dataset}
            year={year}
            pool={pool}
            yearAllPool={yearAllPool}
            activeOrgs={activeOrgs}
            continent={continent}
            onChangeContinent={handleChangeContinent}
            organizationId={organizationId}
            onChangeOrganization={handleChangeOrganization}
            onRecordAnswer={handleRecordAnswer}
            onPlayingChange={setIsQuizRunning}
            onInspectEntity={handleInspectFromQuiz}
            stats={stats}
          />
        )}

        {activeTab === 'chrono' && (
          <ChronoFlagView
            dataset={dataset}
            preselectedCountryId={preselectedChronoCountry}
            onClearPreselected={() => setPreselectedChronoCountry(null)}
            onFinishSession={handleFinishChrono}
            stats={stats}
          />
        )}

        {activeTab === 'museum' && (
          <MuseumView
            dataset={dataset}
            year={year}
            pool={pool}
            activeOrgs={activeOrgs}
            continent={continent}
            onChangeContinent={handleChangeContinent}
            organizationId={organizationId}
            onChangeOrganization={handleChangeOrganization}
            inspectedEntityId={inspectedEntityId}
            onInspectEntity={setInspectedEntityId}
            onLaunchCountryChrono={handleLaunchCountryChrono}
          />
        )}
      </main>

      {/* Rich Editorial Footer */}
      <footer className="mt-14 border-t border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-[#0B0F1A]/85 backdrop-blur-md">
        <div className="max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            {/* Brand & Stats */}
            <div className="md:col-span-5 space-y-3.5">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-slate-950 dark:bg-slate-800 ring-1 ring-slate-900/15 dark:ring-white/15 flex items-center justify-center">
                  <Flag className="w-5 h-5 text-[#FB7185]" />
                </span>
                <span className="font-display font-bold text-xl sm:text-2xl tracking-tight text-slate-950 dark:text-white">
                  flags<span className="text-[#E11D48]">.</span>
                  <span className="text-[#2563EB] dark:text-[#60A5FA]">flags</span>
                </span>
              </div>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
                Plataforma interactiva de vexilología e historia contemporánea con banderas
                vectoriales SVG en proporción oficial, cronología {dataset.minYear}–{dataset.maxYear} y
                organizaciones dinámicas.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1 font-mono text-xs font-semibold">
                <span className="px-3 py-1.5 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300">
                  {dataset.entities.length} entidades
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300">
                  379 SVG reales
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300">
                  {dataset.organizations.length} organizaciones
                </span>
              </div>
            </div>

            {/* Quick Navigation */}
            <div className="md:col-span-3 space-y-3">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Globe2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>Explorar</span>
              </h3>
              <ul className="space-y-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('play');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
                  >
                    Jugar Quiz (Clásico, Inverso, Competitivo)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('chrono');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
                  >
                    ChronoFlag · Adivina la época
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('museum');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
                  >
                    Museo &amp; Archivo Histórico
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setContinent('all');
                      setOrganizationId('un');
                      setYear(dataset.maxYear);
                      setActiveTab('museum');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
                  >
                    Ver filtro ONU (199)
                  </button>
                </li>
              </ul>
            </div>

            {/* Methodology & Open Sources */}
            <div className="md:col-span-4 space-y-3">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Scale className="w-4 h-4 sm:w-5 sm:h-5 text-[#E11D48] dark:text-[#FB7185]" />
                <span>Criterio jurídico y fuentes</span>
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                El filtro <strong>ONU (199)</strong> agrupa los 193 miembros, 2 Estados
                observadores (Vaticano y Palestina), 2 Estados en libre asociación (Islas Cook y
                Niue), la Antártida y la Soberana Orden Militar de Malta, y puede combinarse con
                cualquier continente. <strong>Todo el mundo</strong> sin filtro incluye las 261
                banderas contemporáneas.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-sm font-semibold">
                <a
                  href="https://github.com/arixlariel/flags-flags"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-900 dark:text-white hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://commons.wikimedia.org/wiki/Commons:Flags"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors"
                >
                  <span>Wikimedia Commons</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://www.wikidata.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors"
                >
                  <span>Wikidata</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-900/8 dark:border-white/8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <History className="w-4 h-4" />
              <span>Actualizado a {dataset.maxYear} · Banderas en formato SVG sin compresión</span>
            </span>
            <span className="font-mono">flags.flags · Open Source</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

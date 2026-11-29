import React, { useCallback, useEffect, useMemo, useState } from 'react';
import rawDataset from './data/dataset.json';
import type { ContinentId, Dataset, PlayerStats, SovereigntyScope } from './types';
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
  const [year, setYear] = useState<number>(dataset.maxYear);
  const [continent, setContinent] = useState<ContinentId>('all');
  const [scope, setScope] = useState<SovereigntyScope>('un');
  const [organizationId, setOrganizationId] = useState<string | null>(null);

  // Focus / Cross-tab navigation states
  const [isQuizRunning, setIsQuizRunning] = useState(false);
  const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
  const [preselectedChronoCountry, setPreselectedChronoCountry] = useState<string | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const activeOrgs = useMemo(
    () => getActiveOrganizationsForYear(dataset, year),
    [year],
  );

  // Changing continent handles padlock rules cleanly:
  // - Selecting any specific continent clears active organization (orgs only apply to "Todo el mundo")
  // - Selecting Antarctica auto-uses 'all' territories (Antarctica has 0 UN states, 5 ISO territories)
  const handleChangeContinent = useCallback((nextContinent: ContinentId) => {
    setContinent(nextContinent);
    if (nextContinent !== 'all') {
      setOrganizationId(null);
    }
    if (nextContinent === 'antarctica') {
      setScope('all');
    }
  }, []);

  // If the selected organization does not exist in the new timeline year, clear it smoothly
  useEffect(() => {
    if (organizationId && !activeOrgs.some((o) => o.id === organizationId)) {
      setOrganizationId(null);
    }
  }, [activeOrgs, organizationId]);

  const effectiveScope: SovereigntyScope = continent === 'antarctica' ? 'all' : scope;
  const effectiveOrgId: string | null = continent === 'all' ? organizationId : null;

  const pool = useMemo(
    () =>
      getResolvedEntitiesForYear(dataset, year, {
        continent,
        organizationId: effectiveOrgId,
        scope: effectiveScope,
      }),
    [year, continent, effectiveOrgId, effectiveScope],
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {showTimelineBar && (
          <TimelineBar
            year={year}
            minYear={dataset.minYear}
            maxYear={dataset.maxYear}
            onChangeYear={setYear}
            entityCount={pool.length}
            activeOrgCount={activeOrgs.length}
            historicalUnlockLabel={historicalUnlockLabel}
          />
        )}

        {activeTab === 'play' && (
          <PlayView
            dataset={dataset}
            year={year}
            pool={pool}
            activeOrgs={activeOrgs}
            continent={continent}
            onChangeContinent={handleChangeContinent}
            scope={effectiveScope}
            onChangeScope={setScope}
            organizationId={effectiveOrgId}
            onChangeOrganization={(orgId) => {
              if (orgId) setContinent('all');
              setOrganizationId(orgId);
            }}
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
            scope={effectiveScope}
            onChangeScope={setScope}
            organizationId={effectiveOrgId}
            onChangeOrganization={(orgId) => {
              if (orgId) setContinent('all');
              setOrganizationId(orgId);
            }}
            inspectedEntityId={inspectedEntityId}
            onInspectEntity={setInspectedEntityId}
            onLaunchCountryChrono={handleLaunchCountryChrono}
          />
        )}
      </main>

      <footer className="border-t-[1.5px] border-[#141923]/12 dark:border-slate-800/80 py-5 px-4 bg-[#FFFDF8]/70 dark:bg-[#090D16]/70 text-xs text-slate-600 dark:text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-mono">
            <strong className="font-display text-[#141923] dark:text-white tracking-tight">FLAGS.flags</strong> · SVGs en proporción oficial · {dataset.minYear}—{dataset.maxYear}
          </span>
          <span>
            Fuentes: Wikimedia Commons, Wikidata &amp; country-flags ·{' '}
            <a
              href="https://github.com/arixlariel/flags-flags"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D93829] dark:text-[#F04E3E] hover:underline font-bold"
            >
              GitHub ↗
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}

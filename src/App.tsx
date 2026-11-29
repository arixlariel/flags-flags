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

  // If the selected organization does not exist in the new timeline year, clear it smoothly
  useEffect(() => {
    if (organizationId && !activeOrgs.some((o) => o.id === organizationId)) {
      setOrganizationId(null);
    }
  }, [activeOrgs, organizationId]);

  const pool = useMemo(
    () =>
      getResolvedEntitiesForYear(dataset, year, {
        continent,
        organizationId,
        scope,
      }),
    [year, continent, organizationId, scope],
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
            onChangeContinent={setContinent}
            scope={scope}
            onChangeScope={setScope}
            organizationId={organizationId}
            onChangeOrganization={setOrganizationId}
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
            onChangeContinent={setContinent}
            scope={scope}
            onChangeScope={setScope}
            organizationId={organizationId}
            onChangeOrganization={setOrganizationId}
            inspectedEntityId={inspectedEntityId}
            onInspectEntity={setInspectedEntityId}
            onLaunchCountryChrono={handleLaunchCountryChrono}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-slate-700 dark:text-slate-200">flags.flags</strong> · Banderas vectoriales SVG en proporción oficial · Timeline {dataset.minYear}–{dataset.maxYear}
          </span>
          <span>
            Datos y SVGs: Wikimedia Commons, Wikidata &amp; country-flags ·{' '}
            <a
              href="https://github.com/arixlariel/flags-flags"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
            >
              GitHub ↗
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}

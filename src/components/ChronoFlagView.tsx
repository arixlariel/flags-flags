import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Globe2,
  History,
  RefreshCw,
  Target,
} from 'lucide-react';
import type { Dataset, FlagEntity, FlagEra, PlayerStats } from '../types';
import {
  CONTINENT_LABELS,
  flagUrl,
  getMultiFlagCountries,
  scoreChronoGuess,
  shuffle,
} from '../lib/timelineEngine';
import { FlagFrame } from './FlagFrame';

interface ChronoFlagViewProps {
  dataset: Dataset;
  preselectedCountryId: string | null;
  onClearPreselected: () => void;
  onFinishSession: (totalPoints: number) => void;
  stats: PlayerStats;
}

interface ChronoRound {
  entity: FlagEntity;
  flag: FlagEra;
}

interface ChronoLog {
  round: ChronoRound;
  guessedYear: number;
  points: number;
  yearsOff: number;
  exactWindow: boolean;
}

export const ChronoFlagView: React.FC<ChronoFlagViewProps> = ({
  dataset,
  preselectedCountryId,
  onClearPreselected,
  onFinishSession,
  stats,
}) => {
  const multiFlagCountries = useMemo(() => getMultiFlagCountries(dataset), [dataset]);

  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [sessionTitle, setSessionTitle] = useState('Mix Mundial Histórico');
  const [rounds, setRounds] = useState<ChronoRound[]>([]);
  const [idx, setIdx] = useState(0);
  const [sliderMin, setSliderMin] = useState(1850);
  const [sliderMax, setSliderMax] = useState(2026);
  const [guessYear, setGuessYear] = useState(1950);
  const [submitted, setSubmitted] = useState(false);
  const [lastScore, setLastScore] = useState<{
    points: number;
    yearsOff: number;
    exactWindow: boolean;
  } | null>(null);
  const [logs, setLogs] = useState<ChronoLog[]>([]);
  const [lastCountryId, setLastCountryId] = useState<string | null>(null);

  const startCountryChrono = useCallback(
    (country: FlagEntity) => {
      const picked = shuffle(country.flags).map((flag) => ({ entity: country, flag }));
      const earliest = Math.min(...country.flags.map((f) => f.from));
      const minBound = Math.max(1780, Math.floor((earliest - 15) / 10) * 10);
      setSliderMin(minBound);
      setSliderMax(dataset.maxYear);
      setGuessYear(Math.round((minBound + dataset.maxYear) / 2));
      setSessionTitle(`Historia de ${country.nameEs}`);
      setLastCountryId(country.id);
      setRounds(picked);
      setIdx(0);
      setSubmitted(false);
      setLastScore(null);
      setLogs([]);
      setPhase('playing');
    },
    [dataset.maxYear],
  );

  const startGlobalChrono = useCallback(
    (count = 10) => {
      const allHistoricalRounds: ChronoRound[] = [];
      for (const e of dataset.entities) {
        if (e.flags.length >= 2) {
          for (const f of e.flags) {
            if (f.from >= 1820) {
              allHistoricalRounds.push({ entity: e, flag: f });
            }
          }
        }
      }
      const picked = shuffle(allHistoricalRounds).slice(0, Math.min(count, allHistoricalRounds.length));
      setSliderMin(1850);
      setSliderMax(dataset.maxYear);
      setGuessYear(1955);
      setSessionTitle('Mix Mundial Histórico');
      setLastCountryId(null);
      setRounds(picked);
      setIdx(0);
      setSubmitted(false);
      setLastScore(null);
      setLogs([]);
      setPhase('playing');
    },
    [dataset.entities, dataset.maxYear],
  );

  useEffect(() => {
    if (!preselectedCountryId) return;
    const found = dataset.entities.find((e) => e.id === preselectedCountryId);
    if (found && found.flags.length >= 2) {
      startCountryChrono(found);
    }
    onClearPreselected();
  }, [preselectedCountryId, dataset.entities, startCountryChrono, onClearPreselected]);

  const currentRound = rounds[idx] || null;

  const handleConfirm = useCallback(() => {
    if (submitted || !currentRound) return;
    const res = scoreChronoGuess(guessYear, currentRound.flag, dataset.maxYear);
    setSubmitted(true);
    setLastScore(res);
    setLogs((prev) => [...prev, { round: currentRound, guessedYear: guessYear, ...res }]);
  }, [submitted, currentRound, guessYear, dataset.maxYear]);

  const handleNext = useCallback(() => {
    if (!submitted) return;
    if (idx + 1 >= rounds.length) {
      const total = logs.reduce((s, l) => s + l.points, 0);
      onFinishSession(total);
      setPhase('summary');
      return;
    }
    setIdx((i) => i + 1);
    setSubmitted(false);
    setLastScore(null);
    setGuessYear(Math.round((sliderMin + sliderMax) / 2));
  }, [submitted, idx, rounds.length, logs, onFinishSession, sliderMin, sliderMax]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (submitted) handleNext();
        else handleConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, submitted, handleConfirm, handleNext]);

  // =========================================================================
  // SETUP VIEW
  // =========================================================================
  if (phase === 'setup') {
    const richCountries = multiFlagCountries.filter((c) => c.flags.length >= 3);
    const pairCountries = multiFlagCountries.filter((c) => c.flags.length === 2);

    return (
      <div className="space-y-6">
        <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-[#10182B] to-slate-950 border border-slate-800 dark:border-white/10 shadow-xl overflow-hidden text-white">
          <div className="heraldic-ribbon w-full" aria-hidden="true" />
          <div className="p-8 sm:p-11 flex flex-col md:flex-row md:items-center justify-between gap-7">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-xs sm:text-sm font-bold bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35 mb-3.5">
                <Clock className="w-4 h-4" />
                <span>CHRONOFLAG</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                ¿En qué año ondeó esta bandera?
              </h1>
              <p className="text-base sm:text-lg text-slate-300 mt-3 leading-relaxed">
                Sitúa cada bandera histórica en su línea temporal. Dentro del periodo exacto de
                vigencia sumas entre <strong>850 y 1.000 puntos</strong>; cuanto más te acerques al
                año de adopción, mayor puntuación.
              </p>
              {stats.chronoBestScore > 0 && (
                <p className="text-sm font-mono text-amber-300 mt-3.5">
                  RÉCORD PERSONAL: {stats.chronoBestScore.toLocaleString('es-ES')} PTS
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 shrink-0">
              <button
                type="button"
                onClick={() => startGlobalChrono(10)}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-xl font-display font-bold text-base bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-lg shadow-[#E11D48]/30 transition-all hover:-translate-y-0.5"
              >
                <Globe2 className="w-5 h-5" />
                <span>Mix Mundial (10 rondas)</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => startGlobalChrono(20)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 transition-all"
              >
                <span>Maratón Mundial (20 rondas)</span>
              </button>
            </div>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white flex items-center gap-2.5">
              <History className="w-6 h-6 text-[#E11D48] dark:text-[#FB7185]" />
              <span>Especiales por país</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-1">
              Elige un país con varias banderas históricas y adivina en qué época se usó cada una.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {richCountries.map((country) => (
              <button
                key={country.id}
                type="button"
                onClick={() => startCountryChrono(country)}
                className="group p-4 sm:p-5 rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-[#E11D48]/60 dark:hover:border-[#FB7185]/60 hover:-translate-y-0.5 text-left flex items-center gap-4 transition-all"
              >
                <img
                  src={flagUrl(country.flags[country.flags.length - 1].svg)}
                  alt={country.nameEs}
                  loading="lazy"
                  className="h-10 sm:h-11 w-auto max-w-[4.25rem] object-contain shrink-0 group-hover:scale-105 transition-transform [filter:drop-shadow(0_1px_2.5px_rgba(15,23,42,0.28))]"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-base text-slate-950 dark:text-white truncate">
                    {country.nameEs}
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {country.flags.length} banderas · {country.flags[0].from}–{country.flags[country.flags.length - 1].to ?? 'hoy'}
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-[#E11D48] group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            ))}
          </div>

          {pairCountries.length > 0 && (
            <div className="mt-6 pt-6 border-t border-slate-900/8 dark:border-white/8">
              <h3 className="font-display text-base font-bold text-slate-700 dark:text-slate-300 mb-3">
                También con cambios históricos ({pairCountries.length})
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {pairCountries.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => startCountryChrono(c)}
                    className="px-3.5 py-2 rounded-xl text-sm font-bold border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:border-[#E11D48] transition-colors"
                  >
                    {c.nameEs} <span className="font-mono opacity-60">({c.flags.length})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // SUMMARY VIEW
  // =========================================================================
  if (phase === 'summary') {
    const totalPoints = logs.reduce((s, l) => s + l.points, 0);
    const maxPoints = logs.length * 1000;
    const pct = maxPoints > 0 ? Math.round((totalPoints / maxPoints) * 100) : 0;

    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="atelier-card rounded-2xl p-8 sm:p-11 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-xs sm:text-sm font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 mb-3.5">
            <Award className="w-4 h-4" />
            <span>CHRONOFLAG · {sessionTitle.toUpperCase()}</span>
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold text-slate-950 dark:text-white">
            {totalPoints.toLocaleString('es-ES')}{' '}
            <span className="text-2xl text-slate-400">/ {maxPoints.toLocaleString('es-ES')}</span>
          </div>
          <p className="text-base text-slate-600 dark:text-slate-400 mt-2.5">
            Precisión histórica del <strong className="text-slate-950 dark:text-white">{pct}%</strong>
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                if (lastCountryId) {
                  const found = dataset.entities.find((e) => e.id === lastCountryId);
                  if (found) startCountryChrono(found);
                } else {
                  startGlobalChrono(rounds.length);
                }
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm sm:text-base bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-md shadow-[#E11D48]/25"
            >
              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Repetir</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-6 py-3 rounded-xl font-bold text-sm sm:text-base border border-slate-900/15 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]"
            >
              Elegir otro país o mix
            </button>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-6 sm:p-7 space-y-3">
          {logs.map((entry, i) => (
            <div
              key={`${entry.round.entity.id}-${entry.round.flag.from}-${i}`}
              className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.02] dark:bg-white/[0.025]"
            >
              <img
                src={flagUrl(entry.round.flag.svg)}
                alt={entry.round.flag.title}
                loading="lazy"
                className="h-11 w-auto max-w-[4.5rem] object-contain shrink-0 [filter:drop-shadow(0_1px_2.5px_rgba(15,23,42,0.28))]"
              />
              <div className="flex-1 min-w-0">
                <div className="font-display font-bold text-base text-slate-950 dark:text-white">
                  {entry.round.entity.nameEs} · {entry.round.flag.title}
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Vigencia real:{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-200">
                    {entry.round.flag.from}–{entry.round.flag.to ?? 'hoy'}
                  </strong>{' '}
                  · Tu apuesta: <strong className="font-mono">{entry.guessedYear}</strong>
                  {entry.exactWindow ? ' (¡en ventana exacta!)' : ` (${entry.yearsOff} años de diferencia)`}
                </div>
              </div>
              <div className="font-mono text-base font-extrabold text-[#E11D48] dark:text-[#FB7185] shrink-0">
                +{entry.points} pts
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  // =========================================================================
  // PLAYING ARENA
  // =========================================================================
  if (!currentRound) return null;

  const runningTotal = logs.reduce((s, l) => s + l.points, 0);
  const eraEnd = currentRound.flag.to ?? dataset.maxYear;
  const spanRange = Math.max(1, sliderMax - sliderMin);
  const windowLeftPct = Math.max(0, Math.min(100, ((currentRound.flag.from - sliderMin) / spanRange) * 100));
  const windowWidthPct = Math.max(1.5, Math.min(100 - windowLeftPct, ((eraEnd - currentRound.flag.from) / spanRange) * 100));
  const guessPct = Math.max(0, Math.min(100, ((guessYear - sliderMin) / spanRange) * 100));

  return (
    <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="text-sm sm:text-base font-bold text-slate-600 dark:text-slate-400 hover:text-[#E11D48]"
        >
          ← Volver a ChronoFlag
        </button>
        <div className="flex items-center gap-3 font-mono text-xs sm:text-sm font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-slate-950 dark:bg-[#E11D48] text-white">
            {runningTotal.toLocaleString('es-ES')} pts
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 ring-1 ring-slate-900/8 dark:ring-white/10">
            {String(idx + 1).padStart(2, '0')} / {String(rounds.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      <div className="atelier-card rounded-3xl overflow-hidden">
        <div className="flag-canvas-surface px-6 sm:px-10 py-10 sm:py-14 flex flex-col items-center justify-center border-b border-slate-900/8 dark:border-white/8">
          <div className="mb-5 text-center">
            <span className="font-mono text-xs sm:text-sm font-bold uppercase tracking-widest text-[#E11D48] dark:text-[#FB7185]">
              {CONTINENT_LABELS[currentRound.entity.continent]}
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white mt-1">
              {currentRound.entity.nameEs}
            </h2>
          </div>
          <FlagFrame svg={currentRound.flag.svg} alt={currentRound.entity.nameEs} size="xl" eager priority="high" />
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                ¿En qué año estuvo vigente esta bandera?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Ajusta el selector al año aproximado (1.000 pts si aciertas el año de adopción).
              </p>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold px-4 py-1.5 rounded-xl bg-slate-950 dark:bg-[#E11D48] text-white">
              {guessYear}
            </div>
          </div>

          {!submitted ? (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className="font-mono text-sm font-bold text-slate-500 w-12">{sliderMin}</span>
                <input
                  type="range"
                  min={sliderMin}
                  max={sliderMax}
                  step={1}
                  value={guessYear}
                  onChange={(e) => setGuessYear(Number(e.target.value))}
                  className="timeline-slider flex-1"
                />
                <span className="font-mono text-sm font-bold text-slate-500 w-12 text-right">{sliderMax}</span>
              </div>

              <div className="flex items-center justify-between pt-2 flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  {[-10, -1, 1, 10].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        setGuessYear((y) => Math.max(sliderMin, Math.min(sliderMax, y + delta)))
                      }
                      className="px-3.5 py-2 rounded-xl font-mono text-sm font-bold border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:border-[#E11D48]"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-display font-bold text-base bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-md shadow-[#E11D48]/25 transition-colors"
                >
                  <Target className="w-5 h-5" />
                  <span>Confirmar {guessYear}</span>
                </button>
              </div>
            </div>
          ) : (
            lastScore && (
              <div className="space-y-5">
                <div>
                  <div className="relative h-5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-visible">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-emerald-500"
                      style={{ left: `${windowLeftPct}%`, width: `${windowWidthPct}%` }}
                      title={`Vigencia real: ${currentRound.flag.from}–${currentRound.flag.to ?? 'hoy'}`}
                    />
                    <div
                      className="absolute -top-1.5 w-4 h-8 rounded-full bg-[#E11D48] border-2 border-white dark:border-slate-950 shadow-md -translate-x-1/2"
                      style={{ left: `${guessPct}%` }}
                      title={`Tu apuesta: ${guessYear}`}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-xs sm:text-sm text-slate-500 mt-2">
                    <span>{sliderMin}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      Vigencia real: {currentRound.flag.from}–{currentRound.flag.to ?? 'hoy'}
                    </span>
                    <span>{sliderMax}</span>
                  </div>
                </div>

                <div
                  className={`rounded-2xl p-5 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    lastScore.exactWindow
                      ? 'border-emerald-500/50 bg-emerald-500/12'
                      : 'border-amber-500/50 bg-amber-500/12'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2.5 font-display font-bold text-lg sm:text-xl text-slate-950 dark:text-white flex-wrap">
                      <CheckCircle2
                        className={`w-6 h-6 shrink-0 ${
                          lastScore.exactWindow ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      />
                      <span>
                        {lastScore.points === 1000
                          ? '¡Pleno exacto en el año de adopción!'
                          : lastScore.exactWindow
                            ? '¡Dentro del periodo exacto!'
                            : `A ${lastScore.yearsOff} ${lastScore.yearsOff === 1 ? 'año' : 'años'} de la época real`}
                      </span>
                      <span className="font-mono text-base font-extrabold text-[#E11D48] dark:text-[#FB7185]">
                        +{lastScore.points} pts
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5">
                      <strong>{currentRound.flag.title}</strong> ({currentRound.flag.from}–
                      {currentRound.flag.to ?? 'Actualidad'})
                      {currentRound.flag.note ? ` — ${currentRound.flag.note}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-display font-bold text-base bg-slate-950 dark:bg-[#E11D48] hover:bg-slate-800 dark:hover:bg-[#BE123C] text-white shrink-0"
                  >
                    <span>{idx + 1 >= rounds.length ? 'Ver resultado' : 'Siguiente'}</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

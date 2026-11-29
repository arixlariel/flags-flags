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
      <div className="space-y-5">
        <section className="rounded-2xl bg-[#141923] dark:bg-[#111726] border-[1.5px] border-[#141923] dark:border-slate-700 shadow-stamp dark:shadow-stamp-dark overflow-hidden text-[#FFFDF8]">
          <div className="heraldic-ribbon w-full" aria-hidden="true" />
          <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-xs font-bold bg-[#E5A00D]/20 text-[#FCD34D] border border-[#E5A00D]/40 mb-3">
                <Clock className="w-3.5 h-3.5" />
                <span>CHRONOFLAG · ADIVINA LA ÉPOCA EXACTA</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                ¿En qué año ondeó esta bandera?
              </h1>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                Sitúa cada bandera histórica en su línea temporal. Si aciertas dentro del periodo
                exacto de vigencia te llevas entre <strong>850 y 1.000 puntos</strong>; cuanto más
                te acerques al año de adopción, mayor puntuación.
              </p>
              {stats.chronoBestScore > 0 && (
                <p className="text-xs font-mono text-[#FCD34D] mt-3">
                  RÉCORD PERSONAL: {stats.chronoBestScore.toLocaleString('es-ES')} PTS
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => startGlobalChrono(10)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-display font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] text-white border border-white/20 shadow-md transition-all"
              >
                <Globe2 className="w-4 h-4" />
                <span>Mix Mundial (10 rondas)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => startGlobalChrono(20)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-mono font-bold text-xs bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 transition-all"
              >
                <span>MARATÓN MUNDIAL (20 RONDAS)</span>
              </button>
            </div>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-[#141923] dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#D93829] dark:text-[#F04E3E]" />
              <span>Especiales por país (3 a 7 banderas históricas)</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Elige un país y adivina el año exacto de cada una de sus banderas a lo largo de la historia.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {richCountries.map((country) => (
              <button
                key={country.id}
                type="button"
                onClick={() => startCountryChrono(country)}
                className="group p-3.5 rounded-xl border-[1.5px] border-[#141923]/12 dark:border-slate-800 bg-[#F3EFE6]/55 dark:bg-slate-900/40 hover:border-[#141923] dark:hover:border-[#F04E3E] hover:-translate-y-0.5 text-left flex items-center gap-3.5 transition-all"
              >
                <div className="w-16 shrink-0 flex items-center justify-center">
                  <FlagFrame
                    svg={country.flags[country.flags.length - 1].svg}
                    alt={country.nameEs}
                    size="xs"
                    className="group-hover:scale-105 transition-transform"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-sm text-[#141923] dark:text-white truncate">
                    {country.nameEs}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {country.flags.length} banderas · {country.flags[0].from}–{country.flags[country.flags.length - 1].to ?? 'hoy'}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#D93829] group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            ))}
          </div>

          {pairCountries.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[#141923]/10 dark:border-slate-800">
              <h3 className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-2.5">
                También con cambios históricos ({pairCountries.length} países)
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {pairCountries.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => startCountryChrono(c)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold border border-[#141923]/12 dark:border-slate-800 bg-[#F3EFE6]/65 dark:bg-slate-900/60 text-[#141923] dark:text-slate-300 hover:border-[#D93829] transition-colors"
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
      <div className="max-w-3xl mx-auto space-y-5">
        <section className="atelier-card rounded-2xl p-6 sm:p-8 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-xs font-bold bg-[#E5A00D]/20 text-[#92400E] dark:text-amber-300 border border-[#C88212]/35 mb-3">
            <Award className="w-3.5 h-3.5" />
            <span>CHRONOFLAG · {sessionTitle.toUpperCase()}</span>
          </div>
          <div className="font-display text-4xl sm:text-5xl font-bold text-[#141923] dark:text-white">
            {totalPoints.toLocaleString('es-ES')}{' '}
            <span className="text-xl text-slate-400">/ {maxPoints.toLocaleString('es-ES')}</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Precisión histórica del <strong className="text-[#141923] dark:text-white">{pct}%</strong>
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] text-white border border-[#141923] shadow-stamp-sm dark:shadow-none"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Repetir</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-5 py-2.5 rounded-xl font-bold text-sm border-[1.5px] border-[#141923]/20 dark:border-slate-700 text-[#141923] dark:text-slate-200 hover:bg-[#F3EFE6] dark:hover:bg-slate-800"
            >
              Elegir otro país o mix
            </button>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-2.5">
          {logs.map((entry, i) => (
            <div
              key={`${entry.round.entity.id}-${entry.round.flag.from}-${i}`}
              className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-[#141923]/12 dark:border-slate-800 bg-[#F3EFE6]/55 dark:bg-slate-900/40"
            >
              <div className="w-20 shrink-0 flex items-center justify-center">
                <FlagFrame svg={entry.round.flag.svg} alt={entry.round.flag.title} size="xs" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display font-bold text-sm text-[#141923] dark:text-white">
                  {entry.round.entity.nameEs} · {entry.round.flag.title}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Vigencia real:{' '}
                  <strong className="font-mono text-[#141923] dark:text-slate-200">
                    {entry.round.flag.from}–{entry.round.flag.to ?? 'hoy'}
                  </strong>{' '}
                  · Tu apuesta: <strong className="font-mono">{entry.guessedYear}</strong>
                  {entry.exactWindow ? ' (¡en ventana exacta!)' : ` (${entry.yearsOff} años de diferencia)`}
                </div>
              </div>
              <div className="font-mono text-sm font-extrabold text-[#D93829] dark:text-[#F04E3E] shrink-0">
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
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-[#D93829]"
        >
          ← VOLVER A CHRONOFLAG
        </button>
        <div className="flex items-center gap-3 font-mono text-xs font-bold">
          <span className="text-slate-600 dark:text-slate-400">
            RONDA {idx + 1} / {rounds.length}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#141923] dark:bg-[#D93829] text-[#FFFDF8]">
            {runningTotal.toLocaleString('es-ES')} PTS
          </span>
        </div>
      </div>

      <div className="atelier-card rounded-2xl overflow-hidden">
        <div className="flag-canvas-surface px-6 py-8 flex flex-col items-center justify-center border-b border-[#141923]/10 dark:border-slate-800">
          <div className="mb-4 text-center">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#D93829] dark:text-[#F04E3E]">
              {CONTINENT_LABELS[currentRound.entity.continent]}
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#141923] dark:text-white">
              {currentRound.entity.nameEs}
            </h2>
          </div>
          <FlagFrame svg={currentRound.flag.svg} alt={currentRound.entity.nameEs} size="xl" eager />
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-slate-500 dark:text-slate-400">
                ¿En qué año estuvo vigente esta bandera?
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Mueve el selector hasta el año aproximado (1.000 pts si clavas el año de adopción).
              </p>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold px-3.5 py-1 rounded-xl bg-[#141923] dark:bg-[#D93829] text-[#FFFDF8] border border-[#141923] shadow-stamp-sm dark:shadow-none">
              {guessYear}
            </div>
          </div>

          {!submitted ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold text-slate-500 w-10">{sliderMin}</span>
                <input
                  type="range"
                  min={sliderMin}
                  max={sliderMax}
                  step={1}
                  value={guessYear}
                  onChange={(e) => setGuessYear(Number(e.target.value))}
                  className="timeline-slider flex-1"
                />
                <span className="font-mono text-xs font-bold text-slate-500 w-10 text-right">{sliderMax}</span>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-1.5">
                  {[-10, -1, 1, 10].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        setGuessYear((y) => Math.max(sliderMin, Math.min(sliderMax, y + delta)))
                      }
                      className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold border border-[#141923]/15 dark:border-slate-700 bg-[#F3EFE6] dark:bg-slate-900 text-[#141923] dark:text-slate-300 hover:border-[#D93829]"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] text-white border border-[#141923] shadow-stamp-sm dark:shadow-none transition-colors"
                >
                  <Target className="w-4 h-4" />
                  <span>Confirmar {guessYear}</span>
                </button>
              </div>
            </div>
          ) : (
            lastScore && (
              <div className="space-y-4">
                <div>
                  <div className="relative h-4 rounded-full bg-[#E2DDD0] dark:bg-slate-800 overflow-visible">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-[#15803D]"
                      style={{ left: `${windowLeftPct}%`, width: `${windowWidthPct}%` }}
                      title={`Vigencia real: ${currentRound.flag.from}–${currentRound.flag.to ?? 'hoy'}`}
                    />
                    <div
                      className="absolute -top-1.5 w-3.5 h-7 rounded-md bg-[#D93829] border-2 border-[#141923] dark:border-white shadow-md -translate-x-1/2"
                      style={{ left: `${guessPct}%` }}
                      title={`Tu apuesta: ${guessYear}`}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-[11px] text-slate-500 mt-1.5">
                    <span>{sliderMin}</span>
                    <span className="text-[#15803D] dark:text-emerald-400 font-bold">
                      Vigencia real: {currentRound.flag.from}–{currentRound.flag.to ?? 'hoy'}
                    </span>
                    <span>{sliderMax}</span>
                  </div>
                </div>

                <div
                  className={`rounded-xl p-4 border-[1.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    lastScore.exactWindow
                      ? 'border-[#15803D]/50 bg-emerald-50/90 dark:bg-emerald-500/10'
                      : 'border-[#C88212]/50 bg-amber-50/90 dark:bg-amber-500/10'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-display font-bold text-sm sm:text-base text-[#141923] dark:text-white flex-wrap">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 ${
                          lastScore.exactWindow ? 'text-[#15803D]' : 'text-[#C88212]'
                        }`}
                      />
                      <span>
                        {lastScore.points === 1000
                          ? '¡Pleno exacto en el año de adopción!'
                          : lastScore.exactWindow
                            ? '¡Dentro del periodo exacto!'
                            : `A ${lastScore.yearsOff} ${lastScore.yearsOff === 1 ? 'año' : 'años'} de la época real`}
                      </span>
                      <span className="font-mono text-sm font-extrabold text-[#D93829] dark:text-[#F04E3E]">
                        +{lastScore.points} pts
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                      <strong>{currentRound.flag.title}</strong> ({currentRound.flag.from}–
                      {currentRound.flag.to ?? 'Actualidad'})
                      {currentRound.flag.note ? ` — ${currentRound.flag.note}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl font-display font-bold text-sm bg-[#141923] dark:bg-[#D93829] hover:bg-slate-800 dark:hover:bg-[#B91C1C] text-white shrink-0"
                  >
                    <span>{idx + 1 >= rounds.length ? 'Ver resultado' : 'Siguiente'}</span>
                    <ArrowRight className="w-4 h-4" />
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

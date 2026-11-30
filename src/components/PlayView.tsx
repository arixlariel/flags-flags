import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Flame,
  Globe2,
  HelpCircle,
  Layers,
  ListChecks,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Unlock,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  ContinentId,
  Dataset,
  OrganizationDef,
  PlayerStats,
  QuizMode,
  ResolvedEntity,
  SovereigntyScope,
} from '../types';
import {
  CONTINENTS,
  CONTINENT_LABELS,
  type CompetitiveScoreResult,
  buildLetterMask,
  flagUrl,
  isTypingAnswerCorrect,
  pickQuizOptions,
  scoreCompetitiveAnswer,
  shuffle,
} from '../lib/timelineEngine';
import { FlagFrame } from './FlagFrame';

interface PlayViewProps {
  dataset: Dataset;
  year: number;
  pool: ResolvedEntity[];
  yearAllPool: ResolvedEntity[];
  activeOrgs: Array<OrganizationDef & { memberCount: number }>;
  continent: ContinentId;
  onChangeContinent: (c: ContinentId) => void;
  scope: SovereigntyScope;
  onChangeScope: (s: SovereigntyScope) => void;
  organizationId: string | null;
  onChangeOrganization: (orgId: string | null) => void;
  onRecordAnswer: (entityId: string, correct: boolean) => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onInspectEntity: (entityId: string) => void;
  stats: PlayerStats;
}

type RoundLengthMode = 'blitz' | 'standard' | 'complete';

interface AnswerLog {
  item: ResolvedEntity;
  correct: boolean;
  userAnswer: string;
  comp?: CompetitiveScoreResult & { hintsUsed: number; gaveUp: boolean };
}

const MODE_CARDS: Array<{
  id: QuizMode;
  title: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'multiple',
    title: 'Clásico',
    desc: 'Adivina el estado que representa una bandera entre seis opciones',
    icon: <ListChecks className="w-5 h-5 sm:w-6 sm:h-6" />,
  },
  {
    id: 'reverse',
    title: 'Inverso',
    desc: 'Adivina la bandera que representa un estado entre seis opciones',
    icon: <Layers className="w-5 h-5 sm:w-6 sm:h-6" />,
  },
  {
    id: 'typing',
    title: 'Competitivo',
    desc: 'Escribe el nombre del estado a ciegas y a contrarreloj; cada pista resta un 25%',
    icon: <Timer className="w-5 h-5 sm:w-6 sm:h-6" />,
  },
];

export const PlayView: React.FC<PlayViewProps> = ({
  dataset,
  year,
  pool,
  yearAllPool,
  activeOrgs,
  continent,
  onChangeContinent,
  scope,
  onChangeScope,
  organizationId,
  onChangeOrganization,
  onRecordAnswer,
  onPlayingChange,
  onInspectEntity,
}) => {
  const [mode, setMode] = useState<QuizMode>('multiple');
  const [lengthMode, setLengthMode] = useState<RoundLengthMode>('blitz');

  // Active quiz state
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [queue, setQueue] = useState<ResolvedEntity[]>([]);
  const [index, setIndex] = useState(0);
  const [options, setOptions] = useState<ResolvedEntity[]>([]);
  const [mainFlagLoaded, setMainFlagLoaded] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typingValue, setTypingValue] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [wrongAttempt, setWrongAttempt] = useState<string | null>(null);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [lastCompScore, setLastCompScore] = useState<
    (CompetitiveScoreResult & { hintsUsed: number; gaveUp: boolean }) | null
  >(null);
  const [streak, setStreak] = useState(0);
  const [bestRunStreak, setBestRunStreak] = useState(0);
  const [logs, setLogs] = useState<AnswerLog[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const questionStartRef = useRef<number | null>(null);

  const orgMap = useMemo(() => {
    const m = new Map<string, OrganizationDef>();
    for (const o of dataset.organizations) m.set(o.id, o);
    return m;
  }, [dataset.organizations]);

  const currentItem = queue[index] || null;
  const orgsLocked = continent !== 'all';

  const targetQuestionCount = useMemo(() => {
    if (lengthMode === 'blitz') return Math.min(15, pool.length);
    if (lengthMode === 'standard') return Math.min(40, pool.length);
    return pool.length;
  }, [lengthMode, pool.length]);

  useEffect(() => {
    onPlayingChange(phase === 'playing');
    return () => onPlayingChange(false);
  }, [phase, onPlayingChange]);

  // Safety fallback in case a cached main SVG finishes synchronously before React binds onLoad
  useEffect(() => {
    if (phase !== 'playing' || mode === 'reverse' || mainFlagLoaded) return;
    const timer = window.setTimeout(() => setMainFlagLoaded(true), 75);
    return () => window.clearTimeout(timer);
  }, [phase, mode, index, mainFlagLoaded]);

  // High-precision monotonic stopwatch for Competitivo (starts the exact instant main SVG is painted)
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'typing' || answered || !mainFlagLoaded) return;
    if (questionStartRef.current === null) {
      questionStartRef.current = performance.now();
    }
    const tick = () => {
      if (questionStartRef.current !== null) {
        setLiveElapsedMs(Math.max(0, performance.now() - questionStartRef.current));
      }
    };
    tick();
    const id = window.setInterval(tick, 40);
    return () => window.clearInterval(id);
  }, [phase, mode, answered, mainFlagLoaded, index]);

  // Right after the main flag paints, pre-fetch & decode all 6 option flags + next 3 main flags
  useEffect(() => {
    if (phase !== 'playing' || (!mainFlagLoaded && mode !== 'reverse')) return;

    for (const opt of options) {
      const img = new Image();
      img.decoding = 'async';
      img.src = flagUrl(opt.activeFlag.svg);
      img.decode?.().catch(() => {});
    }

    for (let offset = 1; offset <= 3; offset++) {
      const next = queue[index + offset];
      if (next) {
        const img = new Image();
        img.decoding = 'async';
        img.src = flagUrl(next.activeFlag.svg);
      }
    }
  }, [phase, mode, mainFlagLoaded, options, queue, index]);

  const setupRound = useCallback(
    (targetItem: ResolvedEntity, fullPool: ResolvedEntity[], activeMode: QuizMode) => {
      setAnswered(false);
      setWasCorrect(false);
      setSelectedId(null);
      setTypingValue('');
      setHintLevel(0);
      setWrongAttempt(null);
      setLiveElapsedMs(0);
      setLastCompScore(null);
      questionStartRef.current = null;
      setMainFlagLoaded(activeMode === 'reverse');
      if (activeMode !== 'typing') {
        const optCount = 6;
        const optPool = fullPool.length >= optCount ? fullPool : pool;
        setOptions(
          pickQuizOptions(targetItem, optPool, optCount, dataset.svgSignatures, yearAllPool),
        );
      } else {
        setOptions([]);
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    },
    [pool, yearAllPool, dataset.svgSignatures],
  );

  const startQuiz = useCallback(
    (customQueue?: ResolvedEntity[]) => {
      const source = customQueue && customQueue.length > 0 ? customQueue : pool;
      if (source.length === 0) return;
      const shuffled = shuffle(source);
      const count = customQueue
        ? shuffled.length
        : lengthMode === 'blitz'
          ? Math.min(15, shuffled.length)
          : lengthMode === 'standard'
            ? Math.min(40, shuffled.length)
            : shuffled.length;
      const picked = shuffled.slice(0, count);
      setQueue(picked);
      setIndex(0);
      setStreak(0);
      setBestRunStreak(0);
      setLogs([]);
      setPhase('playing');
      setupRound(picked[0], source, mode);
    },
    [pool, lengthMode, mode, setupRound],
  );

  const commitAnswer = useCallback(
    (
      correct: boolean,
      userAnswer: string,
      chosenId: string | null = null,
      comp?: CompetitiveScoreResult & { hintsUsed: number; gaveUp: boolean },
    ) => {
      if (answered || !currentItem) return;
      setAnswered(true);
      setWasCorrect(correct);
      setSelectedId(chosenId);
      setWrongAttempt(null);
      if (comp) {
        setLastCompScore(comp);
      }

      const nextStreak = correct ? streak + 1 : 0;
      setStreak(nextStreak);
      setBestRunStreak((b) => Math.max(b, nextStreak));
      setLogs((prev) => [...prev, { item: currentItem, correct, userAnswer, comp }]);
      onRecordAnswer(currentItem.entity.id, correct);
    },
    [answered, currentItem, streak, onRecordAnswer],
  );

  const handleOptionSelect = useCallback(
    (opt: ResolvedEntity) => {
      if (answered || !currentItem) return;
      const correct = opt.entity.id === currentItem.entity.id;
      commitAnswer(correct, opt.displayName, opt.entity.id);
    },
    [answered, currentItem, commitAnswer],
  );

  const handleTypingSubmit = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const trimmed = typingValue.trim();
      if (answered || !currentItem || !trimmed) return;
      const correct = isTypingAnswerCorrect(trimmed, currentItem, yearAllPool);
      if (!correct) {
        // Keep the clock running! Player can retry or spend hints.
        setWrongAttempt(trimmed);
        setTimeout(() => inputRef.current?.select(), 10);
        return;
      }
      const finalElapsed =
        questionStartRef.current !== null
          ? Math.max(0, performance.now() - questionStartRef.current)
          : liveElapsedMs;
      setLiveElapsedMs(finalElapsed);
      const scored = scoreCompetitiveAnswer(finalElapsed, hintLevel, false);
      commitAnswer(true, trimmed, null, { ...scored, hintsUsed: hintLevel, gaveUp: false });
    },
    [answered, currentItem, typingValue, yearAllPool, liveElapsedMs, hintLevel, commitAnswer],
  );

  const handleGiveUp = useCallback(() => {
    if (answered || !currentItem || hintLevel < 3) return;
    const finalElapsed =
      questionStartRef.current !== null
        ? Math.max(0, performance.now() - questionStartRef.current)
        : liveElapsedMs;
    setLiveElapsedMs(finalElapsed);
    const scored = scoreCompetitiveAnswer(finalElapsed, 3, true);
    commitAnswer(false, '(Respuesta mostrada)', null, { ...scored, hintsUsed: 3, gaveUp: true });
  }, [answered, currentItem, hintLevel, liveElapsedMs, commitAnswer]);

  const handleNext = useCallback(() => {
    if (!answered) return;
    if (index + 1 >= queue.length) {
      setPhase('summary');
      return;
    }
    const nextIdx = index + 1;
    setIndex(nextIdx);
    setupRound(queue[nextIdx], pool, mode);
  }, [answered, index, queue, setupRound, pool, mode]);

  // Keyboard shortcuts (1-6 for Clásico and Inverso, Enter for next)
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (answered && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
        return;
      }
      if (!answered && mode !== 'typing') {
        const num = Number(e.key);
        if (num >= 1 && num <= 6 && options[num - 1]) {
          e.preventDefault();
          handleOptionSelect(options[num - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, answered, mode, options, handleNext, handleOptionSelect]);

  const historicalOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category === 'historical'),
    [activeOrgs],
  );
  const regularOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category !== 'historical'),
    [activeOrgs],
  );

  // =========================================================================
  // SETUP VIEW (4 SEPARATE, SPACIOUS CARDS)
  // =========================================================================
  if (phase === 'setup') {
    const canStart = pool.length >= 1;
    const lengthLabel =
      lengthMode === 'blitz' ? 'Blitz' : lengthMode === 'standard' ? 'Estándar' : 'Completo';

    return (
      <div className="space-y-6">
        {/* CARD 1: Modo de juego */}
        <section className="atelier-card rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white mb-5">
            Modo de juego
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {MODE_CARDS.map((card) => {
              const active = mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`text-left p-5 sm:p-6 rounded-2xl border transition-all flex flex-col gap-2.5 ${
                    active
                      ? 'border-[#E11D48] dark:border-[#F43F5E] bg-slate-950 dark:bg-[#E11D48]/15 text-white shadow-lg shadow-slate-950/10 dark:shadow-[#E11D48]/10 ring-1 ring-[#E11D48]/30'
                      : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-slate-900/25 dark:hover:border-white/25 text-slate-950 dark:text-white'
                  }`}
                >
                  {/* Icon INLINE on the same horizontal row as title */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`shrink-0 ${
                        active
                          ? 'text-[#FB7185]'
                          : 'text-[#E11D48] dark:text-[#FB7185]'
                      }`}
                    >
                      {card.icon}
                    </span>
                    <span className="font-display font-bold text-lg sm:text-xl truncate">
                      {card.title}
                    </span>
                  </div>
                  <p
                    className={`text-sm leading-relaxed ${
                      active
                        ? 'text-slate-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {card.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* CARD 2: Alcance */}
        <section className="atelier-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              Alcance
            </h2>
            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
              {scope === 'un' ? 'Estándar ONU' : 'Catálogo Completo'} ·{' '}
              {CONTINENTS.find((c) => c.id === continent)?.label}
            </span>
          </div>

          {/* Scope Selector: ONU vs Completo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('un');
              }}
              className={`text-left p-5 sm:p-6 rounded-2xl border transition-all ${
                !organizationId && scope === 'un'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-lg sm:text-xl text-slate-950 dark:text-white">
                  ONU
                </span>
                <span
                  className={`font-mono text-xs sm:text-sm font-bold px-3 py-1 rounded-lg ${
                    !organizationId && scope === 'un'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  199 hoy
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                Estados soberanos con reconocimiento generalizado (193 miembros, Vaticano, Palestina, Islas Cook y Niue), más la Antártida y la Soberana Orden Militar de Malta.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('all');
              }}
              className={`text-left p-5 sm:p-6 rounded-2xl border transition-all ${
                !organizationId && scope === 'all'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-lg sm:text-xl text-slate-950 dark:text-white">
                  Completo
                </span>
                <span
                  className={`font-mono text-xs sm:text-sm font-bold px-3 py-1 rounded-lg ${
                    !organizationId && scope === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  261 hoy
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                Todo lo anterior más Estados de reconocimiento limitado (Kosovo, Taiwán, Somalilandia, Abjasia…), países constituyentes, territorios no soberanos y micronaciones.
              </p>
            </button>
          </div>

          {/* Continents */}
          <div className="pt-5 border-t border-slate-900/8 dark:border-white/8">
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Continente
            </div>
            <div className="flex flex-wrap gap-2.5">
              {CONTINENTS.map((c) => {
                const active = continent === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeContinent(c.id)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                      active
                        ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 border-transparent shadow-sm'
                        : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-slate-900/30 dark:hover:border-white/30'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CARD 3: Organizaciones */}
        <section className="atelier-card rounded-2xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                Organizaciones
              </h2>
              {orgsLocked ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Solo con «Todo el mundo»</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/25">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Desbloqueadas en {year}</span>
                </span>
              )}
            </div>

            {orgsLocked ? (
              <button
                type="button"
                onClick={() => onChangeContinent('all')}
                className="text-sm font-bold text-[#E11D48] dark:text-[#FB7185] hover:underline"
              >
                Cambiar a Todo el mundo para desbloquear →
              </button>
            ) : organizationId ? (
              <button
                type="button"
                onClick={() => onChangeOrganization(null)}
                className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Quitar filtro de organización
              </button>
            ) : null}
          </div>

          <div className={`space-y-4 transition-opacity ${orgsLocked ? 'opacity-45 select-none' : 'opacity-100'}`}>
            {historicalOrgs.length > 0 && (
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400 mb-2.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Históricas activas en {year}</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {historicalOrgs.map((org) => {
                    const active = !orgsLocked && organizationId === org.id;
                    return (
                      <button
                        key={org.id}
                        type="button"
                        disabled={orgsLocked}
                        onClick={() => onChangeOrganization(active ? null : org.id)}
                        title={orgsLocked ? 'Selecciona «Todo el mundo» en Alcance para desbloquear' : org.description}
                        className={`px-3.5 py-2 rounded-xl text-sm font-bold border transition-all inline-flex items-center gap-2 ${
                          orgsLocked
                            ? 'cursor-not-allowed bg-amber-500/5 text-amber-900/70 dark:text-amber-300/70 border-amber-500/20'
                            : active
                              ? 'bg-amber-500 text-slate-950 border-transparent shadow-sm'
                              : 'bg-amber-500/10 text-amber-900 dark:text-amber-300 border-amber-500/25 hover:border-amber-500'
                        }`}
                      >
                        {orgsLocked && <Lock className="w-3.5 h-3.5 opacity-70" />}
                        <span>{org.shortEs}</span>
                        <span className="font-mono text-xs opacity-75">{org.memberCount}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              {regularOrgs.map((org) => {
                const active = !orgsLocked && organizationId === org.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    disabled={orgsLocked}
                    onClick={() => onChangeOrganization(active ? null : org.id)}
                    title={orgsLocked ? 'Selecciona «Todo el mundo» en Alcance para desbloquear' : org.description}
                    className={`px-3.5 py-2 rounded-xl text-sm font-bold border transition-all inline-flex items-center gap-2 ${
                      orgsLocked
                        ? 'cursor-not-allowed bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 border-slate-900/10 dark:border-white/10'
                        : active
                          ? 'bg-[#E11D48] text-white border-transparent shadow-sm'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 border-slate-900/10 dark:border-white/10 hover:border-[#E11D48]/60'
                    }`}
                  >
                    {orgsLocked && <Lock className="w-3.5 h-3.5 opacity-60" />}
                    <span>{org.shortEs}</span>
                    <span className="font-mono text-xs opacity-70">{org.memberCount}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CARD 4: Duración del test */}
        <section className="atelier-card rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white mb-5">
            Duración del test
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                id: 'blitz' as const,
                title: 'Blitz',
                countLabel: `${Math.min(15, pool.length)} preg.`,
                desc: 'Partida ágil de hasta 15 banderas',
                icon: <Zap className="w-5 h-5" />,
              },
              {
                id: 'standard' as const,
                title: 'Estándar',
                countLabel: `${Math.min(40, pool.length)} preg.`,
                desc: 'Sesión equilibrada de hasta 40 banderas',
                icon: <Target className="w-5 h-5" />,
              },
              {
                id: 'complete' as const,
                title: 'Completo',
                countLabel: `Todas (${pool.length})`,
                desc: 'El repertorio entero sin omitir ninguna',
                icon: <Globe2 className="w-5 h-5" />,
              },
            ].map((preset) => {
              const active = lengthMode === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setLengthMode(preset.id)}
                  className={`p-5 sm:p-6 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                    active
                      ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                      : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 font-display font-bold text-lg sm:text-xl text-slate-950 dark:text-white">
                      <span className={active ? 'text-[#E11D48] dark:text-[#FB7185]' : 'text-slate-500'}>
                        {preset.icon}
                      </span>
                      <span>{preset.title}</span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                      {preset.desc}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-xs sm:text-sm font-bold px-3 py-1.5 rounded-lg ${
                      active
                        ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                        : 'bg-slate-900/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {preset.countLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Flagship Launch Bar */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-[#0F172A] to-slate-950 dark:from-[#0E1526] dark:via-[#161F36] dark:to-[#0E1526] border border-slate-800 dark:border-white/10 shadow-xl p-6 sm:p-8 text-white flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="relative z-10 text-center sm:text-left">
            <div className="font-display text-xl sm:text-2xl font-bold">
              {canStart
                ? `${lengthLabel} · ${targetQuestionCount} ${targetQuestionCount === 1 ? 'bandera' : 'banderas'} (${year})`
                : 'No hay banderas disponibles con esa combinación'}
            </div>
            <p className="text-sm sm:text-base text-slate-300 mt-1">
              {MODE_CARDS.find((m) => m.id === mode)?.title} ·{' '}
              {organizationId
                ? orgMap.get(organizationId)?.shortEs || organizationId
                : `${scope === 'un' ? 'ONU' : 'Completo'} · ${CONTINENTS.find((c) => c.id === continent)?.label}`}
            </p>
          </div>
          <button
            type="button"
            disabled={!canStart}
            onClick={() => startQuiz()}
            className="relative z-10 w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl font-display font-bold text-base sm:text-lg bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-[#E11D48]/30 transition-all hover:-translate-y-0.5"
          >
            <span>Empezar quiz</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUMMARY VIEW
  // =========================================================================
  if (phase === 'summary') {
    const correctCount = logs.filter((l) => l.correct).length;
    const pct = logs.length > 0 ? Math.round((correctCount / logs.length) * 100) : 0;
    const missedItems = logs.filter((l) => !l.correct).map((l) => l.item);
    const isComp = mode === 'typing';
    const totalCompPoints = logs.reduce((s, l) => s + (l.comp?.points ?? 0), 0);
    const maxCompPoints = logs.length * 1000;
    const totalCompSeconds = logs.reduce((s, l) => s + (l.comp?.elapsedSeconds ?? 0), 0);
    const avgCorrectSeconds =
      correctCount > 0
        ? logs.filter((l) => l.correct).reduce((s, l) => s + (l.comp?.elapsedSeconds ?? 0), 0) /
          correctCount
        : 0;

    return (
      <div className="space-y-6">
        <section className="atelier-card rounded-2xl p-8 sm:p-12 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-xs sm:text-sm font-bold bg-slate-950 dark:bg-[#E11D48] text-white mb-4">
            {year} · {MODE_CARDS.find((m) => m.id === mode)?.title.toUpperCase()}
          </div>

          {isComp ? (
            <>
              <div className="font-display text-5xl sm:text-7xl font-bold text-slate-950 dark:text-white tracking-tight">
                {totalCompPoints.toLocaleString('es-ES')}{' '}
                <span className="text-2xl sm:text-3xl font-semibold text-slate-400">
                  / {maxCompPoints.toLocaleString('es-ES')} pts
                </span>
              </div>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 mt-3">
                Aciertos: <strong className="text-slate-950 dark:text-white">{correctCount}/{logs.length} ({pct}%)</strong> ·
                Tiempo total: <strong className="font-mono text-slate-950 dark:text-white">{totalCompSeconds.toFixed(2)}s</strong>
                {correctCount > 0 && (
                  <>
                    {' '}· Media por acierto:{' '}
                    <strong className="font-mono text-blue-600 dark:text-blue-400">
                      {avgCorrectSeconds.toFixed(2)}s
                    </strong>
                  </>
                )}{' '}
                · Mejor racha: <strong className="text-amber-600 dark:text-amber-400">{bestRunStreak}</strong>
              </p>
            </>
          ) : (
            <>
              <div className="font-display text-6xl sm:text-7xl font-bold text-slate-950 dark:text-white tracking-tight">
                {pct}%
              </div>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 mt-3">
                Has acertado <strong className="text-slate-950 dark:text-white">{correctCount}</strong> de{' '}
                <strong className="text-slate-950 dark:text-white">{logs.length}</strong> · Mejor racha:{' '}
                <strong className="text-amber-600 dark:text-amber-400">{bestRunStreak}</strong>
              </p>
            </>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz(missedItems)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm sm:text-base bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-md shadow-[#E11D48]/25 transition-colors"
              >
                <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Repasar {missedItems.length} {missedItems.length === 1 ? 'fallo' : 'fallos'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startQuiz()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm sm:text-base bg-slate-950 dark:bg-white text-white dark:text-slate-950 transition-colors"
            >
              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Jugar otra ronda</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm sm:text-base border border-slate-900/15 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors"
            >
              <span>Cambiar filtros</span>
            </button>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-6 sm:p-8">
          <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white mb-5">
            Resumen de la partida
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {logs.map((entry, idx) => (
              <button
                key={`${entry.item.entity.id}-${idx}`}
                type="button"
                onClick={() => onInspectEntity(entry.item.entity.id)}
                className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-all hover:-translate-y-0.5 ${
                  entry.correct
                    ? 'border-emerald-500/35 bg-emerald-500/[0.07]'
                    : 'border-rose-500/35 bg-rose-500/[0.08]'
                }`}
              >
                <img
                  src={flagUrl(entry.item.activeFlag.svg)}
                  alt={entry.item.displayName}
                  loading="lazy"
                  className="h-9 w-auto max-w-[3.75rem] object-contain shrink-0 [filter:drop-shadow(0_1px_2.5px_rgba(15,23,42,0.28))]"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-950 dark:text-white truncate">
                    {entry.item.displayName}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {entry.comp
                      ? `${entry.comp.elapsedSeconds.toFixed(2)}s · ${
                          entry.comp.gaveUp
                            ? 'Respuesta mostrada (0 pts)'
                            : `+${entry.comp.points} pts${entry.comp.hintsUsed > 0 ? ` (${entry.comp.hintsUsed}p)` : ''}`
                        }`
                      : entry.correct
                        ? entry.item.activeFlag.title
                        : `Respondiste: ${entry.userAnswer}`}
                  </div>
                </div>
                {entry.correct ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // PLAYING ARENA (WIDE, SPACIOUS, INSTANT PRE-DECODED BOXLESS FLAGS)
  // =========================================================================
  if (!currentItem) return null;

  const progressPct = ((index + (answered ? 1 : 0)) / queue.length) * 100;
  const activeOrgNames = currentItem.activeOrgs
    .map((id) => orgMap.get(id)?.shortEs)
    .filter(Boolean)
    .slice(0, 4);

  return (
    <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-5">
      {/* Top Quiz Bar: Left = Back | Right = [1. Nº pregunta] -> [2. Racha (from 0, persistent icon)] -> [3. Año] */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="text-sm sm:text-base font-bold text-slate-600 dark:text-slate-400 hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
        >
          ← Salir del quiz
        </button>

        <div className="flex items-center gap-2.5 sm:gap-3 font-mono text-xs sm:text-sm font-bold">
          {/* 1. Número de pregunta */}
          <span className="px-3 py-1.5 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 ring-1 ring-slate-900/8 dark:ring-white/10">
            {String(index + 1).padStart(2, '0')} / {String(queue.length).padStart(2, '0')}
          </span>

          {/* 2. Racha (always visible starting at 0, icon never disappears) */}
          <span
            title="Racha actual"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors ${
              streak > 0
                ? 'bg-amber-500/18 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/35'
                : 'bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-slate-300 ring-1 ring-slate-900/10 dark:ring-white/10'
            }`}
          >
            <Flame
              className={`w-4 h-4 shrink-0 ${
                streak > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-amber-500/75 dark:text-amber-400/70'
              }`}
            />
            <span>{streak}</span>
          </span>

          {/* 3. Año */}
          <span className="px-3 py-1.5 rounded-xl bg-slate-950 dark:bg-white/10 text-white">
            {year}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#E11D48] to-[#2563EB] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Gallery Stage */}
      <div className="atelier-card rounded-3xl overflow-hidden">
        {mode === 'reverse' ? (
          <div className="p-8 sm:p-11 text-center border-b border-slate-900/8 dark:border-white/8">
            <span className="font-mono text-xs sm:text-sm font-bold uppercase tracking-widest text-[#E11D48] dark:text-[#FB7185]">
              ¿Cuál es la bandera de… ({year})?
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-950 dark:text-white mt-2.5">
              {currentItem.displayName}
            </h2>
            {answered && currentItem.entity.capitalEs && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                {CONTINENT_LABELS[currentItem.entity.continent]} · Capital: {currentItem.entity.capitalEs}
              </p>
            )}
          </div>
        ) : (
          <div className="relative flag-canvas-surface px-6 sm:px-10 py-10 sm:py-14 flex flex-col items-center justify-center border-b border-slate-900/8 dark:border-white/8">
            <span className="absolute top-4 left-5 font-mono text-xs font-bold uppercase tracking-widest text-slate-500/85 dark:text-slate-400">
              #{String(index + 1).padStart(2, '0')}
            </span>
            {answered && (
              <span className="absolute top-4 right-5 font-mono text-xs font-bold uppercase tracking-widest text-slate-500/85 dark:text-slate-400">
                {currentItem.activeFlag.ratio || currentItem.entity.ratio}
              </span>
            )}
            <FlagFrame
              key={currentItem.activeFlag.svg}
              svg={currentItem.activeFlag.svg}
              alt="Bandera por adivinar"
              size="xl"
              eager
              priority="high"
              onLoad={() => setMainFlagLoaded(true)}
            />
          </div>
        )}

        <div className="p-6 sm:p-8">
          {/* 6 Options Grid for Clásico (boxless pre-rasterized mini flags + high-impact answer states) */}
          {mode === 'multiple' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;

                let cardStyle =
                  'border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.025] dark:bg-white/[0.035] hover:border-slate-900/40 dark:hover:border-white/35 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.065] text-slate-950 dark:text-white';
                let badgeStyle =
                  'bg-white dark:bg-slate-900/90 border border-slate-900/12 dark:border-white/12 text-slate-600 dark:text-slate-400';

                if (answered) {
                  if (isTarget) {
                    cardStyle =
                      'border-2 border-emerald-500 dark:border-emerald-400 bg-emerald-500/20 dark:bg-emerald-500/25 text-emerald-950 dark:text-white ring-2 ring-emerald-500/35 shadow-lg shadow-emerald-500/20';
                    badgeStyle =
                      'bg-emerald-600 dark:bg-emerald-500 border border-emerald-600 dark:border-emerald-400 text-white shadow-sm';
                  } else if (isSelected) {
                    cardStyle =
                      'border-2 border-rose-600 dark:border-rose-500 bg-rose-500/20 dark:bg-rose-500/25 text-rose-950 dark:text-white ring-2 ring-rose-500/35 shadow-lg shadow-rose-500/20';
                    badgeStyle =
                      'bg-rose-600 dark:bg-rose-500 border border-rose-600 dark:border-rose-400 text-white shadow-sm';
                  } else {
                    cardStyle =
                      'border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.015] dark:bg-white/[0.02] opacity-55 text-slate-600 dark:text-slate-400';
                  }
                }

                return (
                  <button
                    key={opt.entity.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleOptionSelect(opt)}
                    className={`relative min-h-[4.25rem] flex items-center gap-3.5 px-4 sm:px-5 py-4 rounded-2xl font-bold text-base sm:text-lg text-left transition-all ${cardStyle}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg font-mono text-xs sm:text-sm font-extrabold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                    >
                      {i + 1}
                    </span>

                    {/* Pre-rendered directly after main flag loads; painted boxless straight onto button surface on answer */}
                    {(mainFlagLoaded || answered) && (
                      <img
                        src={flagUrl(opt.activeFlag.svg)}
                        alt=""
                        aria-hidden="true"
                        loading="eager"
                        decoding="sync"
                        draggable={false}
                        className={
                          answered
                            ? 'h-7 sm:h-8 w-auto max-w-[4rem] object-contain shrink-0 select-none [filter:drop-shadow(0_1px_2.5px_rgba(15,23,42,0.32))]'
                            : 'w-0 h-0 opacity-0 absolute pointer-events-none overflow-hidden'
                        }
                      />
                    )}

                    <span className="flex-1 leading-snug">{opt.displayName}</span>

                    {answered && isTarget && (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                    {answered && isSelected && !isTarget && (
                      <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* 6 Flags Grid for Inverso (same ultra-hard perceptual/twin engine + boxless natural aspect ratios) */}
          {mode === 'reverse' && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.025] dark:bg-white/[0.035] hover:border-slate-900/40 dark:hover:border-white/35 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.065]';
                let badgeStyle =
                  'bg-white/90 dark:bg-slate-900/90 border border-slate-900/12 dark:border-white/12 text-slate-600 dark:text-slate-400';

                if (answered) {
                  if (isTarget) {
                    style =
                      'border-2 border-emerald-500 dark:border-emerald-400 bg-emerald-500/20 dark:bg-emerald-500/25 ring-2 ring-emerald-500/35 shadow-lg shadow-emerald-500/20';
                    badgeStyle = 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-400 shadow-sm';
                  } else if (isSelected) {
                    style =
                      'border-2 border-rose-600 dark:border-rose-500 bg-rose-500/20 dark:bg-rose-500/25 ring-2 ring-rose-500/35 shadow-lg shadow-rose-500/20';
                    badgeStyle = 'bg-rose-600 dark:bg-rose-500 text-white border-rose-600 dark:border-rose-400 shadow-sm';
                  } else {
                    style = 'border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.015] dark:bg-white/[0.02] opacity-50';
                  }
                }
                return (
                  <button
                    key={opt.entity.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleOptionSelect(opt)}
                    className={`group relative min-h-[9.5rem] sm:min-h-[11.5rem] p-5 sm:p-6 rounded-2xl flex flex-col items-center justify-center gap-3 transition-all ${style}`}
                  >
                    <span
                      className={`absolute top-3 left-3 w-7 h-7 rounded-lg font-mono text-xs sm:text-sm font-extrabold flex items-center justify-center transition-colors ${badgeStyle}`}
                    >
                      {i + 1}
                    </span>
                    {answered && isTarget && (
                      <CheckCircle2 className="absolute top-3 right-3 w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {answered && isSelected && !isTarget && (
                      <XCircle className="absolute top-3 right-3 w-6 h-6 text-rose-600 dark:text-rose-400" />
                    )}
                    <img
                      src={flagUrl(opt.activeFlag.svg)}
                      alt={`Opción ${i + 1}`}
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      draggable={false}
                      className="h-20 sm:h-28 md:h-32 w-auto max-w-full object-contain select-none transition-transform duration-200 group-hover:scale-[1.03] [filter:drop-shadow(0_3px_8px_rgba(15,23,42,0.28))]"
                    />
                    {answered && (
                      <div className="text-center leading-tight">
                        <div className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                          {opt.displayName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {opt.activeFlag.ratio || opt.entity.ratio}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Competitivo Mode: Blind Manual Input + 0.01s Precision Timer + Hint Penalties */}
          {mode === 'typing' && (() => {
            const livePreview = scoreCompetitiveAnswer(liveElapsedMs, hintLevel, false);
            const runningCompTotal = logs.reduce((s, l) => s + (l.comp?.points ?? 0), 0);
            const canRevealAnswer = hintLevel >= 3;

            return (
              <div className="space-y-4">
                {/* Live Competitive Telemetry Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900/[0.035] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/10">
                  <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                    <span className="inline-flex items-center gap-2 font-mono text-base sm:text-lg font-extrabold tabular-nums text-slate-950 dark:text-white">
                      <Timer className="w-5 h-5 text-[#E11D48] dark:text-[#FB7185]" />
                      <span>{(liveElapsedMs / 1000).toFixed(2)}s</span>
                    </span>

                    {!answered && (
                      <span className="font-mono text-xs sm:text-sm font-bold tabular-nums px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/30">
                        Valor actual: {livePreview.points} pts
                        {hintLevel > 0 ? ` (-${livePreview.hintPenaltyPct}%)` : ''}
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1.5 font-mono text-xs sm:text-sm font-extrabold tabular-nums px-3 py-1 rounded-lg bg-slate-950 dark:bg-white/10 text-white">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>{runningCompTotal.toLocaleString('es-ES')} pts</span>
                  </span>
                </div>

                <form onSubmit={handleTypingSubmit} className="relative flex gap-3">
                  <input
                    ref={inputRef}
                    type="text"
                    disabled={answered}
                    value={typingValue}
                    onChange={(e) => {
                      setTypingValue(e.target.value);
                      if (wrongAttempt) setWrongAttempt(null);
                    }}
                    placeholder="Escribe el nombre del estado"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className={`flex-1 px-5 py-4 rounded-2xl border bg-white dark:bg-slate-950/60 text-base sm:text-lg font-semibold text-slate-950 dark:text-white focus:outline-none focus:ring-2 disabled:opacity-60 transition-colors ${
                      wrongAttempt
                        ? 'border-rose-500 ring-2 ring-rose-500/30 focus:border-rose-500 focus:ring-rose-500/35'
                        : 'border-slate-900/15 dark:border-white/15 focus:ring-[#E11D48]/40 focus:border-[#E11D48]'
                    }`}
                  />
                  {!answered && (
                    <button
                      type="submit"
                      disabled={!typingValue.trim()}
                      className="px-6 py-4 rounded-2xl font-display font-bold text-base bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-40 text-white transition-colors"
                    >
                      Comprobar
                    </button>
                  )}
                </form>

                {wrongAttempt && !answered && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>«{wrongAttempt}» no es correcto — el tiempo sigue corriendo</span>
                  </div>
                )}

                {!answered && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={hintLevel >= 3}
                      onClick={() => {
                        setHintLevel((h) => Math.min(3, h + 1));
                        inputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition-colors"
                    >
                      <HelpCircle className="w-4 h-4" />
                      <span>
                        {hintLevel === 0
                          ? 'Pedir pista 1/3 (-25%)'
                          : hintLevel === 1
                            ? 'Pedir pista 2/3 (-50%)'
                            : hintLevel === 2
                              ? 'Pedir pista 3/3 (-75%)'
                              : '3/3 pistas usadas (-75%)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!canRevealAnswer}
                      onClick={handleGiveUp}
                      title={
                        canRevealAnswer
                          ? 'Muestra la respuesta y deja esta pregunta en 0 puntos'
                          : 'Debes gastar antes las 3 pistas para poder mostrar la respuesta'
                      }
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                        canRevealAnswer
                          ? 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {canRevealAnswer ? <Eye className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      <span>
                        {canRevealAnswer
                          ? 'Mostrar respuesta (0 pts)'
                          : 'Mostrar respuesta (gasta las 3 pistas)'}
                      </span>
                    </button>
                  </div>
                )}

                {hintLevel > 0 && !answered && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 space-y-1.5 text-sm text-amber-950 dark:text-amber-200">
                    <div>
                      <strong>Pista 1 (-25%):</strong> {CONTINENT_LABELS[currentItem.entity.continent]}
                      {activeOrgNames.length > 0 ? ` · Organizaciones: ${activeOrgNames.join(', ')}` : ''}
                    </div>
                    {hintLevel >= 2 && (
                      <div>
                        <strong>Pista 2 (-50%):</strong> Capital: {currentItem.entity.capitalEs || 'Sin capital oficial'} ·
                        Bandera adoptada en {currentItem.activeFlag.from}
                      </div>
                    )}
                    {hintLevel >= 3 && (
                      <div className="font-mono tracking-widest text-base pt-1">
                        <strong>Pista 3 (-75%):</strong> {buildLetterMask(currentItem.displayName)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {answered && (
            <div
              className={`mt-6 rounded-2xl p-5 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                wasCorrect
                  ? 'border-emerald-500/50 bg-emerald-500/12'
                  : 'border-rose-500/50 bg-rose-500/12'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 font-display font-bold text-lg sm:text-xl text-slate-950 dark:text-white flex-wrap">
                  {wasCorrect ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{currentItem.displayName}</span>
                  <span className="font-mono text-xs sm:text-sm font-bold px-2.5 py-0.5 rounded-lg bg-white/85 dark:bg-slate-900/85 text-slate-700 dark:text-slate-300">
                    {currentItem.activeFlag.from}–{currentItem.activeFlag.to ?? 'hoy'}
                  </span>
                  {lastCompScore && (
                    <span
                      className={`font-mono text-xs sm:text-sm font-extrabold px-2.5 py-0.5 rounded-lg ${
                        lastCompScore.points > 0
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {lastCompScore.points > 0 ? `+${lastCompScore.points} pts` : '0 pts'} ·{' '}
                      {lastCompScore.elapsedSeconds.toFixed(2)}s
                      {lastCompScore.gaveUp
                        ? ' · Respuesta mostrada (-100%)'
                        : lastCompScore.hintsUsed > 0
                          ? ` · ${lastCompScore.hintsUsed} ${lastCompScore.hintsUsed === 1 ? 'pista' : 'pistas'} (-${lastCompScore.hintPenaltyPct}%)`
                          : ''}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {currentItem.activeFlag.title}
                  {currentItem.entity.capitalEs ? ` · Capital: ${currentItem.entity.capitalEs}` : ''}
                  {currentItem.activeFlag.note ? ` — ${currentItem.activeFlag.note}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {currentItem.entity.flags.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => onInspectEntity(currentItem.entity.id)}
                    className="px-4 py-2.5 rounded-xl text-sm font-bold border border-slate-900/15 dark:border-white/15 bg-white/85 dark:bg-slate-900/85 text-slate-900 dark:text-slate-200 hover:border-[#E11D48]"
                  >
                    Historia ({currentItem.entity.flags.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display font-bold text-base bg-slate-950 dark:bg-[#E11D48] hover:bg-slate-800 dark:hover:bg-[#BE123C] text-white transition-colors"
                >
                  <span>{index + 1 >= queue.length ? 'Ver resultado' : 'Siguiente'}</span>
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

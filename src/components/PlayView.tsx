import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Flame,
  HelpCircle,
  Keyboard,
  Layers,
  ListChecks,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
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
  buildLetterMask,
  flagUrl,
  isTypingAnswerCorrect,
  pickQuizOptions,
  shuffle,
} from '../lib/timelineEngine';
import { FlagFrame } from './FlagFrame';

interface PlayViewProps {
  dataset: Dataset;
  year: number;
  pool: ResolvedEntity[];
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

interface AnswerLog {
  item: ResolvedEntity;
  correct: boolean;
  userAnswer: string;
}

const MODE_CARDS: Array<{
  id: QuizMode;
  title: string;
  desc: string;
  badge?: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'multiple',
    title: 'Opciones múltiples',
    desc: '4 opciones clásicas rápidas con atajos 1–4.',
    icon: <ListChecks className="w-5 h-5" />,
  },
  {
    id: 'trap',
    title: 'Modo Trampa',
    desc: 'Te enfrenta a banderas gemelas o muy parecidas.',
    badge: 'Difícil',
    icon: <ShieldAlert className="w-5 h-5" />,
  },
  {
    id: 'reverse',
    title: 'Modo Inverso',
    desc: 'Te damos el país y eliges cuál es su bandera.',
    icon: <Layers className="w-5 h-5" />,
  },
  {
    id: 'typing',
    title: 'Escribir + Pistas',
    desc: 'Sin opciones: escribe el nombre (ES o EN) y pide pistas.',
    icon: <Keyboard className="w-5 h-5" />,
  },
];

export const PlayView: React.FC<PlayViewProps> = ({
  dataset,
  year,
  pool,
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
  const [questionLimit, setQuestionLimit] = useState<number | 'all'>(15);

  // Active quiz state
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [queue, setQueue] = useState<ResolvedEntity[]>([]);
  const [index, setIndex] = useState(0);
  const [options, setOptions] = useState<ResolvedEntity[]>([]);
  const [answered, setAnswered] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typingValue, setTypingValue] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestRunStreak, setBestRunStreak] = useState(0);
  const [logs, setLogs] = useState<AnswerLog[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const orgMap = useMemo(() => {
    const m = new Map<string, OrganizationDef>();
    for (const o of dataset.organizations) m.set(o.id, o);
    return m;
  }, [dataset.organizations]);

  const currentItem = queue[index] || null;

  useEffect(() => {
    onPlayingChange(phase === 'playing');
    return () => onPlayingChange(false);
  }, [phase, onPlayingChange]);

  // Preload upcoming 3 flag SVGs for 0ms transitions
  useEffect(() => {
    if (phase !== 'playing') return;
    for (let offset = 1; offset <= 3; offset++) {
      const next = queue[index + offset];
      if (next) {
        const img = new Image();
        img.src = flagUrl(next.activeFlag.svg);
      }
    }
  }, [phase, queue, index]);

  const setupRound = useCallback(
    (targetItem: ResolvedEntity, fullPool: ResolvedEntity[], activeMode: QuizMode) => {
      setAnswered(false);
      setWasCorrect(false);
      setSelectedId(null);
      setTypingValue('');
      setHintLevel(0);
      if (activeMode !== 'typing') {
        const optPool = fullPool.length >= 4 ? fullPool : pool;
        setOptions(pickQuizOptions(targetItem, optPool, 4, activeMode === 'trap'));
      } else {
        setOptions([]);
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    },
    [pool],
  );

  const startQuiz = useCallback(
    (customQueue?: ResolvedEntity[]) => {
      const source = customQueue && customQueue.length > 0 ? customQueue : pool;
      if (source.length === 0) return;
      const shuffled = shuffle(source);
      const count =
        customQueue || questionLimit === 'all'
          ? shuffled.length
          : Math.min(questionLimit, shuffled.length);
      const picked = shuffled.slice(0, count);
      setQueue(picked);
      setIndex(0);
      setStreak(0);
      setBestRunStreak(0);
      setLogs([]);
      setPhase('playing');
      setupRound(picked[0], source, mode);
    },
    [pool, questionLimit, mode, setupRound],
  );

  const commitAnswer = useCallback(
    (correct: boolean, userAnswer: string, chosenId: string | null = null) => {
      if (answered || !currentItem) return;
      setAnswered(true);
      setWasCorrect(correct);
      setSelectedId(chosenId);

      const nextStreak = correct ? streak + 1 : 0;
      setStreak(nextStreak);
      setBestRunStreak((b) => Math.max(b, nextStreak));
      setLogs((prev) => [...prev, { item: currentItem, correct, userAnswer }]);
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
      if (answered || !currentItem || !typingValue.trim()) return;
      const correct = isTypingAnswerCorrect(typingValue, currentItem);
      commitAnswer(correct, typingValue.trim());
    },
    [answered, currentItem, typingValue, commitAnswer],
  );

  const handleGiveUp = useCallback(() => {
    if (answered || !currentItem) return;
    commitAnswer(false, '(Sin respuesta)');
  }, [answered, currentItem, commitAnswer]);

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

  // Keyboard shortcuts (1-4 for options, Enter for next, H for hint)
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
        if (num >= 1 && num <= 4 && options[num - 1]) {
          e.preventDefault();
          handleOptionSelect(options[num - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, answered, mode, options, handleNext, handleOptionSelect]);

  // Typing autocomplete suggestions (up to 5 clean suggestions when >= 2 chars)
  const typingSuggestions = useMemo(() => {
    if (mode !== 'typing' || answered) return [];
    const q = typingValue.trim().toLowerCase();
    if (q.length < 2) return [];
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const nq = norm(q);
    return pool
      .filter(
        (item) =>
          norm(item.displayName).includes(nq) ||
          norm(item.entity.nameEn).includes(nq),
      )
      .slice(0, 5);
  }, [mode, answered, typingValue, pool]);

  // Split organizations into historical vs modern for clean UI grouping
  const historicalOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category === 'historical'),
    [activeOrgs],
  );
  const regularOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category !== 'historical'),
    [activeOrgs],
  );

  // =========================================================================
  // SETUP VIEW
  // =========================================================================
  if (phase === 'setup') {
    const canStart = pool.length >= (mode === 'typing' ? 1 : 2);
    const effectiveCount =
      questionLimit === 'all' ? pool.length : Math.min(questionLimit, pool.length);

    return (
      <div className="space-y-5">
        {/* Mode Picker */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 sm:p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            1. Modalidad de juego
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {MODE_CARDS.map((card) => {
              const active = mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all flex flex-col gap-1.5 ${
                    active
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`${
                        active
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {card.icon}
                    </span>
                    {card.badge && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                    {card.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Filters: Scope, Organizations & Continents */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 sm:p-5 shadow-sm space-y-5">
          {/* Sovereignty / Organizations */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Alcance u organización en {year}
              </h2>
              {organizationId && (
                <button
                  type="button"
                  onClick={() => onChangeOrganization(null)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Quitar filtro de organización
                </button>
              )}
            </div>

            {/* Base scope pills */}
            <div className="flex flex-wrap gap-2 mb-3">
              <button
                type="button"
                onClick={() => {
                  onChangeOrganization(null);
                  onChangeScope('un');
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                  !organizationId && scope === 'un'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                {year >= 1945 ? 'ONU + Observadores (195 hoy)' : `Estados soberanos (${year})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeOrganization(null);
                  onChangeScope('all');
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                  !organizationId && scope === 'all'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                Todos los territorios e ISO
              </button>
            </div>

            {/* Historical Unlocked Organizations */}
            {historicalOrgs.length > 0 && (
              <div className="mb-3">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Desbloqueadas en {year}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {historicalOrgs.map((org) => {
                    const active = organizationId === org.id;
                    return (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => onChangeOrganization(active ? null : org.id)}
                        title={org.description}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-transparent shadow-sm'
                            : 'bg-amber-50/70 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/25 hover:border-amber-400'
                        }`}
                      >
                        <span>{org.shortEs}</span>
                        <span className="font-mono text-[10px] opacity-75">{org.memberCount}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Regular Organizations */}
            <div className="flex flex-wrap gap-1.5">
              {regularOrgs.map((org) => {
                const active = organizationId === org.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => onChangeOrganization(active ? null : org.id)}
                    title={org.description}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-indigo-600 text-white border-transparent shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-400'
                    }`}
                  >
                    <span>{org.shortEs}</span>
                    <span className="font-mono text-[10px] opacity-70">{org.memberCount}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Continent & Round Length */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <div className="md:col-span-8">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                3. Continente
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {CONTINENTS.map((c) => {
                  const active = continent === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onChangeContinent(c.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent'
                          : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-slate-400'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                4. Preguntas
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {([10, 15, 25, 'all'] as const).map((opt) => {
                  const active = questionLimit === opt;
                  return (
                    <button
                      key={String(opt)}
                      type="button"
                      onClick={() => setQuestionLimit(opt)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all ${
                        active
                          ? 'bg-indigo-600 text-white border-transparent'
                          : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-400'
                      }`}
                    >
                      {opt === 'all' ? `Todas (${pool.length})` : opt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Launch Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-slate-900 dark:bg-indigo-600/20 border border-slate-800 dark:border-indigo-500/30 p-4 sm:p-5 text-white">
          <div>
            <div className="text-sm sm:text-base font-bold">
              {canStart
                ? `Listo para jugar · ${effectiveCount} ${effectiveCount === 1 ? 'bandera' : 'banderas'} de ${year}`
                : 'No hay suficientes banderas con esa combinación de filtros'}
            </div>
            <p className="text-xs text-slate-300 dark:text-indigo-200/80 mt-0.5">
              {organizationId
                ? `Organización: ${orgMap.get(organizationId)?.nameEs || organizationId}`
                : scope === 'un'
                  ? year >= 1945
                    ? 'ONU + Observadores'
                    : `Estados soberanos en ${year}`
                  : 'Todos los territorios'}
              {' · '}
              {CONTINENTS.find((c) => c.id === continent)?.label}
              {' · '}
              {MODE_CARDS.find((m) => m.id === mode)?.title}
            </p>
          </div>
          <button
            type="button"
            disabled={!canStart}
            onClick={() => startQuiz()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold text-sm bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-indigo-950/30 transition-all"
          >
            <span>Empezar quiz</span>
            <ArrowRight className="w-4 h-4" />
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

    return (
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] p-6 sm:p-8 text-center shadow-sm">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mb-3">
            Año {year} · {MODE_CARDS.find((m) => m.id === mode)?.title}
          </div>
          <div className="text-5xl sm:text-6xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {pct}%
          </div>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2">
            Has acertado <strong className="text-slate-900 dark:text-white">{correctCount}</strong> de{' '}
            <strong className="text-slate-900 dark:text-white">{logs.length}</strong> · Mejor racha:{' '}
            <strong className="text-amber-600 dark:text-amber-400">{bestRunStreak}</strong>
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz(missedItems)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-rose-600 hover:bg-rose-500 text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Repasar {missedItems.length} {missedItems.length === 1 ? 'fallo' : 'fallos'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startQuiz()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Jugar otra ronda</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <span>Cambiar filtros</span>
            </button>
          </div>
        </section>

        {/* Answer Review Grid */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 sm:p-5 shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Resumen de banderas (pulsa cualquiera para ver su historia)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {logs.map((entry, idx) => (
              <button
                key={`${entry.item.entity.id}-${idx}`}
                type="button"
                onClick={() => onInspectEntity(entry.item.entity.id)}
                className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all hover:scale-[1.01] ${
                  entry.correct
                    ? 'border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-500/5'
                    : 'border-rose-200/80 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10'
                }`}
              >
                <div className="w-16 shrink-0 flex items-center justify-center">
                  <FlagFrame svg={entry.item.activeFlag.svg} alt={entry.item.displayName} size="xs" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {entry.item.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {entry.correct ? entry.item.activeFlag.title : `Respondiste: ${entry.userAnswer}`}
                  </div>
                </div>
                {entry.correct ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // PLAYING ARENA
  // =========================================================================
  if (!currentItem) return null;

  const progressPct = ((index + (answered ? 1 : 0)) / queue.length) * 100;
  const activeOrgNames = currentItem.activeOrgs
    .map((id) => orgMap.get(id)?.shortEs)
    .filter(Boolean)
    .slice(0, 4);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Top Progress & Controls */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        >
          ← Salir del quiz
        </button>

        <div className="flex items-center gap-3 font-mono text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {year}
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            {index + 1} / {queue.length}
          </span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <Flame className="w-3.5 h-3.5" />
              {streak}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Prompt Stage */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] overflow-hidden shadow-sm">
        {mode === 'reverse' ? (
          <div className="p-6 sm:p-8 text-center border-b border-slate-100 dark:border-slate-800/80">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              ¿Cuál es la bandera de… ({year})?
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mt-2">
              {currentItem.displayName}
            </h2>
            {currentItem.entity.capitalEs && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {CONTINENT_LABELS[currentItem.entity.continent]} · Capital: {currentItem.entity.capitalEs}
              </p>
            )}
          </div>
        ) : (
          <div className="flag-canvas-surface px-6 py-8 sm:py-10 flex flex-col items-center justify-center border-b border-slate-100 dark:border-slate-800/80">
            <FlagFrame
              svg={currentItem.activeFlag.svg}
              alt="Bandera por adivinar"
              size="xl"
              eager
            />
          </div>
        )}

        {/* Answer Area */}
        <div className="p-5 sm:p-6">
          {/* Multiple Choice / Trap */}
          {(mode === 'multiple' || mode === 'trap') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 text-slate-900 dark:text-white';
                if (answered) {
                  if (isTarget) {
                    style =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/20';
                  } else if (isSelected) {
                    style =
                      'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200';
                  } else {
                    style =
                      'border-slate-200/60 dark:border-slate-800/60 opacity-45 text-slate-500 dark:text-slate-400';
                  }
                }
                return (
                  <button
                    key={opt.entity.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleOptionSelect(opt)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border font-semibold text-sm text-left transition-all ${style}`}
                  >
                    <span className="w-6 h-6 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400">
                      {i + 1}
                    </span>
                    <span className="flex-1 leading-snug">{opt.displayName}</span>
                    {answered && isTarget && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                    {answered && isSelected && !isTarget && (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Reverse Mode (4 Flags Grid) */}
          {mode === 'reverse' && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500';
                if (answered) {
                  if (isTarget) {
                    style = 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-500/15 ring-2 ring-emerald-500/25';
                  } else if (isSelected) {
                    style = 'border-rose-500 bg-rose-50/80 dark:bg-rose-500/15';
                  } else {
                    style = 'border-slate-200/50 dark:border-slate-800/50 opacity-40';
                  }
                }
                return (
                  <button
                    key={opt.entity.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleOptionSelect(opt)}
                    className={`relative p-4 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${style}`}
                  >
                    <span className="absolute top-2 left-2 w-5 h-5 rounded bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] font-bold flex items-center justify-center text-slate-500">
                      {i + 1}
                    </span>
                    <FlagFrame svg={opt.activeFlag.svg} alt={`Opción ${i + 1}`} size="sm" eager />
                    {answered && (
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 text-center">
                        {opt.displayName}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Typing Mode + Progressive Hints */}
          {mode === 'typing' && (
            <div className="space-y-3">
              <form onSubmit={handleTypingSubmit} className="relative flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  disabled={answered}
                  value={typingValue}
                  onChange={(e) => setTypingValue(e.target.value)}
                  placeholder="Escribe el nombre del país (en español o inglés)…"
                  autoComplete="off"
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-base font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                />
                {!answered && (
                  <button
                    type="submit"
                    disabled={!typingValue.trim()}
                    className="px-5 py-3 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
                  >
                    Comprobar
                  </button>
                )}
              </form>

              {/* Soft autocomplete suggestions */}
              {typingSuggestions.length > 0 && !answered && (
                <div className="flex flex-wrap gap-1.5">
                  {typingSuggestions.map((s) => (
                    <button
                      key={s.entity.id}
                      type="button"
                      onClick={() => {
                        setTypingValue(s.displayName);
                        inputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                    >
                      {s.displayName}
                    </button>
                  ))}
                </div>
              )}

              {/* Progressive Hints */}
              {!answered && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={hintLevel >= 3}
                      onClick={() => setHintLevel((h) => Math.min(3, h + 1))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-300/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 disabled:opacity-40 transition-colors"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>
                        {hintLevel === 0
                          ? 'Pedir pista (1/3)'
                          : hintLevel === 1
                            ? 'Siguiente pista (2/3)'
                            : hintLevel === 2
                              ? 'Última pista (3/3)'
                              : 'Todas las pistas mostradas'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGiveUp}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver respuesta</span>
                    </button>
                  </div>
                </div>
              )}

              {hintLevel > 0 && !answered && (
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 p-3 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                  <div>
                    <strong>Pista 1:</strong> {CONTINENT_LABELS[currentItem.entity.continent]}
                    {activeOrgNames.length > 0 ? ` · Organizaciones: ${activeOrgNames.join(', ')}` : ''}
                  </div>
                  {hintLevel >= 2 && (
                    <div>
                      <strong>Pista 2:</strong> Capital: {currentItem.entity.capitalEs || 'Sin capital oficial'} ·
                      Bandera adoptada en {currentItem.activeFlag.from}
                    </div>
                  )}
                  {hintLevel >= 3 && (
                    <div className="font-mono tracking-widest text-sm pt-0.5">
                      <strong>Pista 3:</strong> {buildLetterMask(currentItem.displayName)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Post-Answer Feedback Strip */}
          {answered && (
            <div
              className={`mt-5 rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                wasCorrect
                  ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10'
                  : 'border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  {wasCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{currentItem.displayName}</span>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                    {currentItem.activeFlag.from}–{currentItem.activeFlag.to ?? 'hoy'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {currentItem.activeFlag.title}
                  {currentItem.entity.capitalEs ? ` · Capital: ${currentItem.entity.capitalEs}` : ''}
                  {currentItem.activeFlag.note ? ` — ${currentItem.activeFlag.note}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {currentItem.entity.flags.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => onInspectEntity(currentItem.entity.id)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                  >
                    Historia ({currentItem.entity.flags.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-sm bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white transition-colors"
                >
                  <span>{index + 1 >= queue.length ? 'Ver resultado' : 'Siguiente'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

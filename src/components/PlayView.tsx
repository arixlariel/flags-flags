import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Flame,
  Globe2,
  HelpCircle,
  Keyboard,
  Layers,
  ListChecks,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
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
    title: 'Clásico',
    desc: 'Adivina el estado que representa una bandera entre seis opciones',
    badge: 'Difícil',
    icon: <ListChecks className="w-5 h-5" />,
  },
  {
    id: 'reverse',
    title: 'Modo Inverso',
    desc: 'Te damos el nombre del estado y eliges su bandera entre cuatro',
    icon: <Layers className="w-5 h-5" />,
  },
  {
    id: 'typing',
    title: 'Escribir + Pistas',
    desc: 'Sin opciones: escribe el nombre en español o inglés y pide pistas',
    icon: <Keyboard className="w-5 h-5" />,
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

  // Preload upcoming 3 SVGs for instant transitions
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
        const optCount = activeMode === 'reverse' ? 4 : 6;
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

  // Keyboard shortcuts (1-6 for Clásico, 1-4 for Inverso, Enter for next)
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
        const maxKey = mode === 'reverse' ? 4 : 6;
        if (num >= 1 && num <= maxKey && options[num - 1]) {
          e.preventDefault();
          handleOptionSelect(options[num - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, answered, mode, options, handleNext, handleOptionSelect]);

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

  const historicalOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category === 'historical'),
    [activeOrgs],
  );
  const regularOrgs = useMemo(
    () => activeOrgs.filter((o) => o.category !== 'historical'),
    [activeOrgs],
  );

  // =========================================================================
  // SETUP VIEW (4 SEPARATE, DISTINCT CARDS!)
  // =========================================================================
  if (phase === 'setup') {
    const canStart = pool.length >= 1;
    const lengthLabel =
      lengthMode === 'blitz' ? 'Blitz' : lengthMode === 'standard' ? 'Estándar' : 'Completo';

    return (
      <div className="space-y-5">
        {/* CARD 1: Modo de juego */}
        <section className="atelier-card rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white mb-4">
            Modo de juego
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {MODE_CARDS.map((card) => {
              const active = mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`text-left p-4 rounded-xl border transition-all flex flex-col gap-2 ${
                    active
                      ? 'border-[#E11D48] dark:border-[#F43F5E] bg-slate-950 dark:bg-[#E11D48]/15 text-white shadow-lg shadow-slate-950/10 dark:shadow-[#E11D48]/10 ring-1 ring-[#E11D48]/30'
                      : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-slate-900/25 dark:hover:border-white/25 text-slate-950 dark:text-white'
                  }`}
                >
                  {/* Icon INLINE on the same horizontal row as title */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 ${
                          active
                            ? 'text-[#FB7185]'
                            : 'text-[#E11D48] dark:text-[#FB7185]'
                        }`}
                      >
                        {card.icon}
                      </span>
                      <span className="font-display font-bold text-base truncate">
                        {card.title}
                      </span>
                    </div>
                    {card.badge && (
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          active
                            ? 'bg-[#E11D48] text-white'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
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

        {/* CARD 2: Alcance (ONU vs Completo + Continentes — recuadro propio!) */}
        <section className="atelier-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Alcance
            </h2>
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
              {scope === 'un' ? 'Estándar ONU' : 'Catálogo Completo'} ·{' '}
              {CONTINENTS.find((c) => c.id === continent)?.label}
            </span>
          </div>

          {/* Scope Selector: ONU vs Completo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('un');
              }}
              className={`text-left p-4 rounded-xl border transition-all ${
                !organizationId && scope === 'un'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-base text-slate-950 dark:text-white">
                  ONU
                </span>
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    !organizationId && scope === 'un'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  199 hoy
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Estados soberanos con reconocimiento generalizado (193 miembros, Vaticano, Palestina, Islas Cook y Niue), más la Antártida y la Soberana Orden Militar de Malta.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('all');
              }}
              className={`text-left p-4 rounded-xl border transition-all ${
                !organizationId && scope === 'all'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-base text-slate-950 dark:text-white">
                  Completo
                </span>
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    !organizationId && scope === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  261 hoy
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Todo lo anterior más Estados de reconocimiento limitado (Kosovo, Taiwán, Somalilandia, Abjasia…), países constituyentes, territorios no soberanos y micronaciones.
              </p>
            </button>
          </div>

          {/* Continents */}
          <div className="pt-4 border-t border-slate-900/8 dark:border-white/8">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
              Continente
            </div>
            <div className="flex flex-wrap gap-2">
              {CONTINENTS.map((c) => {
                const active = continent === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeContinent(c.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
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

        {/* CARD 3: Organizaciones (recuadro propio separado!) */}
        <section className="atelier-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                Organizaciones
              </h2>
              {orgsLocked ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Solo con «Todo el mundo»</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/25">
                  <Unlock className="w-3 h-3" />
                  <span>Desbloqueadas en {year}</span>
                </span>
              )}
            </div>

            {orgsLocked ? (
              <button
                type="button"
                onClick={() => onChangeContinent('all')}
                className="text-xs font-bold text-[#E11D48] dark:text-[#FB7185] hover:underline"
              >
                Cambiar a Todo el mundo para desbloquear →
              </button>
            ) : organizationId ? (
              <button
                type="button"
                onClick={() => onChangeOrganization(null)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Quitar filtro de organización
              </button>
            ) : null}
          </div>

          <div className={`space-y-3.5 transition-opacity ${orgsLocked ? 'opacity-45 select-none' : 'opacity-100'}`}>
            {historicalOrgs.length > 0 && (
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400 mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Históricas activas en {year}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {historicalOrgs.map((org) => {
                    const active = !orgsLocked && organizationId === org.id;
                    return (
                      <button
                        key={org.id}
                        type="button"
                        disabled={orgsLocked}
                        onClick={() => onChangeOrganization(active ? null : org.id)}
                        title={orgsLocked ? 'Selecciona «Todo el mundo» en Alcance para desbloquear' : org.description}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                          orgsLocked
                            ? 'cursor-not-allowed bg-amber-500/5 text-amber-900/70 dark:text-amber-300/70 border-amber-500/20'
                            : active
                              ? 'bg-amber-500 text-slate-950 border-transparent shadow-sm'
                              : 'bg-amber-500/10 text-amber-900 dark:text-amber-300 border-amber-500/25 hover:border-amber-500'
                        }`}
                      >
                        {orgsLocked && <Lock className="w-3 h-3 opacity-70" />}
                        <span>{org.shortEs}</span>
                        <span className="font-mono text-[10px] opacity-75">{org.memberCount}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {regularOrgs.map((org) => {
                const active = !orgsLocked && organizationId === org.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    disabled={orgsLocked}
                    onClick={() => onChangeOrganization(active ? null : org.id)}
                    title={orgsLocked ? 'Selecciona «Todo el mundo» en Alcance para desbloquear' : org.description}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                      orgsLocked
                        ? 'cursor-not-allowed bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 border-slate-900/10 dark:border-white/10'
                        : active
                          ? 'bg-[#E11D48] text-white border-transparent shadow-sm'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 border-slate-900/10 dark:border-white/10 hover:border-[#E11D48]/60'
                    }`}
                  >
                    {orgsLocked && <Lock className="w-3 h-3 opacity-60" />}
                    <span>{org.shortEs}</span>
                    <span className="font-mono text-[10px] opacity-70">{org.memberCount}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CARD 4: Duración del test (recuadro propio separado!) */}
        <section className="atelier-card rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white mb-4">
            Duración del test
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                id: 'blitz' as const,
                title: 'Blitz',
                countLabel: `${Math.min(15, pool.length)} preg.`,
                desc: 'Partida ágil de hasta 15 banderas',
                icon: <Zap className="w-4 h-4" />,
              },
              {
                id: 'standard' as const,
                title: 'Estándar',
                countLabel: `${Math.min(40, pool.length)} preg.`,
                desc: 'Sesión equilibrada de hasta 40 banderas',
                icon: <Target className="w-4 h-4" />,
              },
              {
                id: 'complete' as const,
                title: 'Completo',
                countLabel: `Todas (${pool.length})`,
                desc: 'El repertorio entero sin omitir ninguna',
                icon: <Globe2 className="w-4 h-4" />,
              },
            ].map((preset) => {
              const active = lengthMode === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setLengthMode(preset.id)}
                  className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                    active
                      ? 'border-blue-600 dark:border-blue-400 bg-blue-600/[0.08] dark:bg-blue-500/15 ring-1 ring-blue-600/25'
                      : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-blue-500/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-display font-bold text-base text-slate-950 dark:text-white">
                      <span className={active ? 'text-[#E11D48] dark:text-[#FB7185]' : 'text-slate-500'}>
                        {preset.icon}
                      </span>
                      <span>{preset.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {preset.desc}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-xs font-bold px-2.5 py-1 rounded-lg ${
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
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-[#0F172A] to-slate-950 dark:from-[#0E1526] dark:via-[#161F36] dark:to-[#0E1526] border border-slate-800 dark:border-white/10 shadow-xl p-5 sm:p-6 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative z-10 text-center sm:text-left">
            <div className="font-display text-lg sm:text-xl font-bold">
              {canStart
                ? `${lengthLabel} · ${targetQuestionCount} ${targetQuestionCount === 1 ? 'bandera' : 'banderas'} (${year})`
                : 'No hay banderas disponibles con esa combinación'}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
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
            className="relative z-10 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl font-display font-bold text-sm sm:text-base bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-[#E11D48]/30 transition-all hover:-translate-y-0.5"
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
        <section className="atelier-card rounded-2xl p-6 sm:p-10 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg font-mono text-xs font-bold bg-slate-950 dark:bg-[#E11D48] text-white mb-4">
            {year} · {MODE_CARDS.find((m) => m.id === mode)?.title.toUpperCase()}
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold text-slate-950 dark:text-white tracking-tight">
            {pct}%
          </div>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2">
            Has acertado <strong className="text-slate-950 dark:text-white">{correctCount}</strong> de{' '}
            <strong className="text-slate-950 dark:text-white">{logs.length}</strong> · Mejor racha:{' '}
            <strong className="text-amber-600 dark:text-amber-400">{bestRunStreak}</strong>
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz(missedItems)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-md shadow-[#E11D48]/25 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Repasar {missedItems.length} {missedItems.length === 1 ? 'fallo' : 'fallos'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startQuiz()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-slate-950 dark:bg-white text-white dark:text-slate-950 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Jugar otra ronda</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm border border-slate-900/15 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors"
            >
              <span>Cambiar filtros</span>
            </button>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-5 sm:p-6">
          <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white mb-4">
            Resumen de la partida
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {logs.map((entry, idx) => (
              <button
                key={`${entry.item.entity.id}-${idx}`}
                type="button"
                onClick={() => onInspectEntity(entry.item.entity.id)}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all hover:-translate-y-0.5 ${
                  entry.correct
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                    : 'border-rose-500/30 bg-rose-500/[0.07]'
                }`}
              >
                <div className="w-16 shrink-0 flex items-center justify-center">
                  <FlagFrame svg={entry.item.activeFlag.svg} alt={entry.item.displayName} size="xs" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-950 dark:text-white truncate">
                    {entry.item.displayName}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    {entry.correct ? entry.item.activeFlag.title : `Respondiste: ${entry.userAnswer}`}
                  </div>
                </div>
                {entry.correct ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // PLAYING ARENA (6 ULTRA-HARD OPTIONS FOR CLÁSICO!)
  // =========================================================================
  if (!currentItem) return null;

  const progressPct = ((index + (answered ? 1 : 0)) / queue.length) * 100;
  const activeOrgNames = currentItem.activeOrgs
    .map((id) => orgMap.get(id)?.shortEs)
    .filter(Boolean)
    .slice(0, 4);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-[#E11D48] dark:hover:text-[#FB7185] transition-colors"
        >
          ← Salir del quiz
        </button>

        <div className="flex items-center gap-2.5 font-mono text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 dark:bg-white/10 text-white">
            {year}
          </span>
          <span className="text-slate-700 dark:text-slate-300">
            {String(index + 1).padStart(2, '0')} / {String(queue.length).padStart(2, '0')}
          </span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
              <Flame className="w-3.5 h-3.5" />
              {streak}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#E11D48] to-[#2563EB] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Gallery Stage */}
      <div className="atelier-card rounded-2xl overflow-hidden">
        {mode === 'reverse' ? (
          <div className="p-6 sm:p-9 text-center border-b border-slate-900/8 dark:border-white/8">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#E11D48] dark:text-[#FB7185]">
              ¿Cuál es la bandera de… ({year})?
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-950 dark:text-white mt-2">
              {currentItem.displayName}
            </h2>
            {answered && currentItem.entity.capitalEs && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {CONTINENT_LABELS[currentItem.entity.continent]} · Capital: {currentItem.entity.capitalEs}
              </p>
            )}
          </div>
        ) : (
          <div className="relative flag-canvas-surface px-6 py-9 sm:py-11 flex flex-col items-center justify-center border-b border-slate-900/8 dark:border-white/8">
            <span className="absolute top-3.5 left-4 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500/80 dark:text-slate-500">
              #{String(index + 1).padStart(2, '0')}
            </span>
            {answered && (
              <span className="absolute top-3.5 right-4 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500/80 dark:text-slate-500">
                {currentItem.activeFlag.ratio || currentItem.entity.ratio}
              </span>
            )}
            <FlagFrame
              svg={currentItem.activeFlag.svg}
              alt="Bandera por adivinar"
              size="xl"
              eager
            />
          </div>
        )}

        <div className="p-5 sm:p-6">
          {/* 6 Options Grid for Clásico (ultra-hard perceptual & twin distractors) */}
          {mode === 'multiple' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-slate-900/12 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.035] hover:border-slate-900/40 dark:hover:border-white/35 hover:bg-slate-900/[0.045] dark:hover:bg-white/[0.06] text-slate-950 dark:text-white';
                if (answered) {
                  if (isTarget) {
                    style =
                      'border-emerald-600 dark:border-emerald-400 bg-emerald-500/12 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500/30';
                  } else if (isSelected) {
                    style =
                      'border-rose-600 dark:border-rose-400 bg-rose-500/12 text-rose-950 dark:text-rose-200';
                  } else {
                    style =
                      'border-slate-900/8 dark:border-white/8 opacity-75 text-slate-600 dark:text-slate-300';
                  }
                }
                return (
                  <button
                    key={opt.entity.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleOptionSelect(opt)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border font-bold text-sm text-left transition-all ${style}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/12 font-mono text-xs flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400">
                      {i + 1}
                    </span>
                    {answered && (
                      <img
                        src={flagUrl(opt.activeFlag.svg)}
                        alt=""
                        aria-hidden="true"
                        className="w-7 h-5 object-contain rounded-[3px] ring-1 ring-slate-900/15 dark:ring-white/15 bg-white/80 dark:bg-slate-900/80 shrink-0"
                      />
                    )}
                    <span className="flex-1 leading-snug">{opt.displayName}</span>
                    {answered && isTarget && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                    {answered && isSelected && !isTarget && (
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* 4 Flags Grid for Modo Inverso */}
          {mode === 'reverse' && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-slate-900/12 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-slate-900/40 dark:hover:border-white/35';
                if (answered) {
                  if (isTarget) {
                    style = 'border-emerald-600 dark:border-emerald-400 bg-emerald-500/12 ring-1 ring-emerald-500/30';
                  } else if (isSelected) {
                    style = 'border-rose-600 dark:border-rose-400 bg-rose-500/12';
                  } else {
                    style = 'border-slate-900/5 dark:border-white/5 opacity-35';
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
                    <span className="absolute top-2 left-2 w-5 h-5 rounded-md bg-white/90 dark:bg-slate-900 border border-slate-900/12 dark:border-white/12 font-mono text-[10px] font-bold flex items-center justify-center text-slate-600 dark:text-slate-400">
                      {i + 1}
                    </span>
                    <FlagFrame svg={opt.activeFlag.svg} alt={`Opción ${i + 1}`} size="sm" eager />
                    {answered && (
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-200 text-center">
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
                  placeholder="Escribe el nombre del estado (en español o inglés)…"
                  autoComplete="off"
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-950/60 text-sm sm:text-base font-semibold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E11D48]/40 focus:border-[#E11D48] disabled:opacity-60"
                />
                {!answered && (
                  <button
                    type="submit"
                    disabled={!typingValue.trim()}
                    className="px-5 py-3 rounded-xl font-display font-bold text-sm bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-40 text-white transition-colors"
                  >
                    Comprobar
                  </button>
                )}
              </form>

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
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-900/[0.06] dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-[#E11D48] hover:text-white transition-colors"
                    >
                      {s.displayName}
                    </button>
                  ))}
                </div>
              )}

              {!answered && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={hintLevel >= 3}
                    onClick={() => setHintLevel((h) => Math.min(3, h + 1))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition-colors"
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
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#E11D48]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ver respuesta</span>
                  </button>
                </div>
              )}

              {hintLevel > 0 && !answered && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1 text-xs text-amber-950 dark:text-amber-200">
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

          {answered && (
            <div
              className={`mt-5 rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                wasCorrect
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-display font-bold text-base text-slate-950 dark:text-white flex-wrap">
                  {wasCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{currentItem.displayName}</span>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300">
                    {currentItem.activeFlag.from}–{currentItem.activeFlag.to ?? 'hoy'}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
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
                    className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/80 text-slate-900 dark:text-slate-200 hover:border-[#E11D48]"
                  >
                    Historia ({currentItem.entity.flags.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-display font-bold text-sm bg-slate-950 dark:bg-[#E11D48] hover:bg-slate-800 dark:hover:bg-[#BE123C] text-white transition-colors"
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

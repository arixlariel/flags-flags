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
  ShieldAlert,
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
    desc: 'Sin opciones: escribe el nombre (ES/EN) y pide pistas.',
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
  const isAntarctica = continent === 'antarctica';

  const targetQuestionCount = useMemo(() => {
    if (lengthMode === 'blitz') return Math.min(15, pool.length);
    if (lengthMode === 'standard') return Math.min(40, pool.length);
    return pool.length;
  }, [lengthMode, pool.length]);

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
  // SETUP VIEW
  // =========================================================================
  if (phase === 'setup') {
    const canStart = pool.length >= (mode === 'typing' ? 1 : 2);
    const lengthLabel =
      lengthMode === 'blitz' ? 'Blitz' : lengthMode === 'standard' ? 'Estándar' : 'Completo';

    return (
      <div className="space-y-5">
        {/* 1. Mode Picker */}
        <section className="atelier-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              01 · Modalidad de juego
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {MODE_CARDS.map((card) => {
              const active = mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`text-left p-3.5 rounded-xl border-[1.5px] transition-all flex flex-col gap-1.5 ${
                    active
                      ? 'border-[#141923] dark:border-[#F04E3E] bg-[#141923] dark:bg-[#D93829]/15 text-[#FFFDF8] dark:text-white shadow-stamp-sm dark:shadow-none'
                      : 'border-[#141923]/12 dark:border-slate-800 bg-[#F3EFE6]/55 dark:bg-slate-900/40 hover:border-[#D93829]/60 text-[#141923] dark:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`${
                        active
                          ? 'text-[#E5A00D] dark:text-[#F04E3E]'
                          : 'text-[#D93829] dark:text-slate-400'
                      }`}
                    >
                      {card.icon}
                    </span>
                    {card.badge && (
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          active
                            ? 'bg-[#D93829] text-white'
                            : 'bg-[#D93829]/12 text-[#B91C1C] dark:text-rose-300'
                        }`}
                      >
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <div className="font-display font-bold text-sm">{card.title}</div>
                  <p
                    className={`text-xs leading-relaxed ${
                      active
                        ? 'text-slate-300 dark:text-slate-300'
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

        {/* 2. Continents & Sovereignty Scope (ABOVE Organizations!) */}
        <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                02 · Continente y alcance
              </h2>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {continent === 'all'
                  ? 'Organizaciones desbloqueadas'
                  : 'Modo continental activo'}
              </span>
            </div>

            {/* Continent Pills */}
            <div className="flex flex-wrap gap-2">
              {CONTINENTS.map((c) => {
                const active = continent === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeContinent(c.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border-[1.5px] transition-all ${
                      active
                        ? 'bg-[#141923] dark:bg-[#F3EFE6] text-[#FFFDF8] dark:text-[#141923] border-[#141923] dark:border-[#F3EFE6] shadow-stamp-sm dark:shadow-none'
                        : 'bg-[#F3EFE6]/60 dark:bg-slate-900/60 text-[#141923] dark:text-slate-300 border-[#141923]/12 dark:border-slate-800 hover:border-[#D93829]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            {/* Base Sovereignty Scope */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isAntarctica}
                onClick={() => {
                  onChangeOrganization(null);
                  onChangeScope('un');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  isAntarctica
                    ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800'
                    : !organizationId && scope === 'un'
                      ? 'bg-[#1D4ED8] text-white border-[#141923] dark:border-blue-400 shadow-stamp-sm dark:shadow-none'
                      : 'bg-[#FFFDF8] dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-[#141923]/15 dark:border-slate-800 hover:border-[#1D4ED8]'
                }`}
              >
                {isAntarctica && <Lock className="w-3 h-3" />}
                <span>
                  {year >= 1945 ? 'ONU + Observadores (195 hoy)' : `Estados soberanos (${year})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeOrganization(null);
                  onChangeScope('all');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  !organizationId && scope === 'all'
                    ? 'bg-[#1D4ED8] text-white border-[#141923] dark:border-blue-400 shadow-stamp-sm dark:shadow-none'
                    : 'bg-[#FFFDF8] dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-[#141923]/15 dark:border-slate-800 hover:border-[#1D4ED8]'
                }`}
              >
                Todos los territorios e ISO
              </button>

              {isAntarctica && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-50 dark:bg-sky-500/10 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/25">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Sin países ONU (Tratado Antártico 1959) · 5 territorios antárticos ISO</span>
                </span>
              )}
            </div>
          </div>

          {/* 3. Organizations (BELOW Continents — LOCKED with padlock unless "Todo el mundo" is active!) */}
          <div className="pt-4 border-t border-[#141923]/10 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  03 · Organizaciones en {year}
                </h2>
                {orgsLocked ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100/90 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-300/80 dark:border-amber-500/30">
                    <Lock className="w-3 h-3" />
                    <span>Bloqueado · Solo disponible con «Todo el mundo»</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                    <Unlock className="w-3 h-3" />
                    <span>Disponible</span>
                  </span>
                )}
              </div>

              {orgsLocked ? (
                <button
                  type="button"
                  onClick={() => onChangeContinent('all')}
                  className="text-xs font-bold text-[#D93829] dark:text-[#F04E3E] hover:underline"
                >
                  Cambiar a Todo el mundo para desbloquear →
                </button>
              ) : organizationId ? (
                <button
                  type="button"
                  onClick={() => onChangeOrganization(null)}
                  className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  Quitar organización
                </button>
              ) : null}
            </div>

            <div className={`transition-opacity ${orgsLocked ? 'opacity-45 select-none' : 'opacity-100'}`}>
              {/* Historical Unlocked Organizations */}
              {historicalOrgs.length > 0 && (
                <div className="mb-3">
                  <div className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#B45309] dark:text-amber-400 mb-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Históricas activas en {year}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {historicalOrgs.map((org) => {
                      const active = !orgsLocked && organizationId === org.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          disabled={orgsLocked}
                          onClick={() => onChangeOrganization(active ? null : org.id)}
                          title={orgsLocked ? 'Selecciona «Todo el mundo» arriba para desbloquear organizaciones' : org.description}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                            orgsLocked
                              ? 'cursor-not-allowed bg-amber-50/50 dark:bg-amber-500/5 text-amber-900/70 dark:text-amber-300/70 border-amber-200/70 dark:border-amber-500/20'
                              : active
                                ? 'bg-[#E5A00D] text-[#141923] border-[#141923] shadow-stamp-sm dark:shadow-none'
                                : 'bg-amber-50/90 dark:bg-amber-500/10 text-amber-900 dark:text-amber-300 border-amber-300/70 dark:border-amber-500/25 hover:border-[#141923]'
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

              {/* Regular Organizations */}
              <div className="flex flex-wrap gap-1.5">
                {regularOrgs.map((org) => {
                  const active = !orgsLocked && organizationId === org.id;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      disabled={orgsLocked}
                      onClick={() => onChangeOrganization(active ? null : org.id)}
                      title={orgsLocked ? 'Selecciona «Todo el mundo» arriba para desbloquear organizaciones' : org.description}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                        orgsLocked
                          ? 'cursor-not-allowed bg-[#F3EFE6]/50 dark:bg-slate-900/40 text-slate-500 border-[#141923]/10 dark:border-slate-800'
                          : active
                            ? 'bg-[#D93829] text-white border-[#141923] dark:border-rose-400 shadow-stamp-sm dark:shadow-none'
                            : 'bg-[#F3EFE6]/70 dark:bg-slate-900/60 text-[#141923] dark:text-slate-300 border-[#141923]/12 dark:border-slate-800 hover:border-[#D93829]'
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
          </div>

          {/* 4. Round Length: Blitz (15) · Estándar (40) · Completo (Todas) */}
          <div className="pt-4 border-t border-[#141923]/10 dark:border-slate-800">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-2.5">
              04 · Duración del test
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'blitz' as const,
                  title: 'Blitz',
                  countLabel: `${Math.min(15, pool.length)} preg.`,
                  desc: 'Partida rápida de hasta 15 banderas',
                  icon: <Zap className="w-4 h-4" />,
                },
                {
                  id: 'standard' as const,
                  title: 'Estándar',
                  countLabel: `${Math.min(40, pool.length)} preg.`,
                  desc: 'Reto equilibrado de hasta 40 banderas',
                  icon: <Target className="w-4 h-4" />,
                },
                {
                  id: 'complete' as const,
                  title: 'Completo',
                  countLabel: `Todas (${pool.length})`,
                  desc: 'El set entero sin dejar ni una bandera',
                  icon: <Globe2 className="w-4 h-4" />,
                },
              ].map((preset) => {
                const active = lengthMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setLengthMode(preset.id)}
                    className={`p-3 rounded-xl border-[1.5px] text-left transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'border-[#141923] dark:border-blue-400 bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 shadow-stamp-sm dark:shadow-none'
                        : 'border-[#141923]/12 dark:border-slate-800 bg-[#F3EFE6]/50 dark:bg-slate-900/40 hover:border-[#1D4ED8]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-display font-bold text-sm text-[#141923] dark:text-white">
                        <span className={active ? 'text-[#D93829] dark:text-[#F04E3E]' : 'text-slate-500'}>
                          {preset.icon}
                        </span>
                        <span>{preset.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                        {preset.desc}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg ${
                        active
                          ? 'bg-[#141923] dark:bg-[#F3EFE6] text-[#FFFDF8] dark:text-[#141923]'
                          : 'bg-[#FFFDF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-[#141923]/10 dark:border-slate-700'
                      }`}
                    >
                      {preset.countLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Signature Launch Strip */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-[#141923] dark:bg-[#111726] border-[1.5px] border-[#141923] dark:border-slate-700 shadow-stamp dark:shadow-stamp-dark p-4 sm:p-5 text-[#FFFDF8]">
          <div>
            <div className="font-display text-base sm:text-lg font-bold flex items-center gap-2 flex-wrap">
              <span>
                {canStart
                  ? `${lengthLabel} · ${targetQuestionCount} ${targetQuestionCount === 1 ? 'bandera' : 'banderas'} de ${year}`
                  : 'No hay suficientes banderas con esa combinación'}
              </span>
            </div>
            <p className="font-mono text-xs text-slate-300 mt-1">
              {organizationId
                ? `ORG: ${orgMap.get(organizationId)?.shortEs || organizationId}`
                : `${CONTINENTS.find((c) => c.id === continent)?.label.toUpperCase()} · ${
                    scope === 'un'
                      ? year >= 1945
                        ? 'ONU + OBS.'
                        : 'SOBERANOS'
                      : 'TODOS LOS TERRITORIOS'
                  }`}
              {' · '}
              {MODE_CARDS.find((m) => m.id === mode)?.title.toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            disabled={!canStart}
            onClick={() => startQuiz()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-display font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed text-white border-[1.5px] border-white/20 shadow-md transition-all"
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
        <section className="atelier-card rounded-2xl p-6 sm:p-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg font-mono text-xs font-bold bg-[#141923] dark:bg-[#D93829] text-[#FFFDF8] mb-3">
            AÑO {year} · {MODE_CARDS.find((m) => m.id === mode)?.title.toUpperCase()}
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold text-[#141923] dark:text-white tracking-tight">
            {pct}%
          </div>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2">
            Has acertado <strong className="text-[#141923] dark:text-white">{correctCount}</strong> de{' '}
            <strong className="text-[#141923] dark:text-white">{logs.length}</strong> · Mejor racha:{' '}
            <strong className="text-[#C88212] dark:text-amber-400">{bestRunStreak}</strong>
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz(missedItems)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] text-white border-[1.5px] border-[#141923] shadow-stamp-sm dark:shadow-none transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Repasar {missedItems.length} {missedItems.length === 1 ? 'fallo' : 'fallos'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startQuiz()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-[#141923] dark:bg-[#F3EFE6] text-[#FFFDF8] dark:text-[#141923] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Jugar otra ronda</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm border-[1.5px] border-[#141923]/20 dark:border-slate-700 text-[#141923] dark:text-slate-200 hover:bg-[#F3EFE6] dark:hover:bg-slate-800 transition-colors"
            >
              <span>Cambiar filtros</span>
            </button>
          </div>
        </section>

        <section className="atelier-card rounded-2xl p-4 sm:p-5">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-3">
            Resumen de especímenes (pulsa cualquiera para ver su historia)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {logs.map((entry, idx) => (
              <button
                key={`${entry.item.entity.id}-${idx}`}
                type="button"
                onClick={() => onInspectEntity(entry.item.entity.id)}
                className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all hover:scale-[1.01] ${
                  entry.correct
                    ? 'border-emerald-300/80 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/5'
                    : 'border-rose-300/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10'
                }`}
              >
                <div className="w-16 shrink-0 flex items-center justify-center">
                  <FlagFrame svg={entry.item.activeFlag.svg} alt={entry.item.displayName} size="xs" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#141923] dark:text-white truncate">
                    {entry.item.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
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
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-[#D93829] dark:hover:text-[#F04E3E]"
        >
          ← SALIR DEL QUIZ
        </button>

        <div className="flex items-center gap-2.5 font-mono text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-[#141923] dark:bg-slate-800 text-[#FFFDF8]">
            {year}
          </span>
          <span className="text-slate-700 dark:text-slate-300">
            {String(index + 1).padStart(2, '0')} / {String(queue.length).padStart(2, '0')}
          </span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/15 text-[#B45309] dark:text-amber-400">
              <Flame className="w-3.5 h-3.5" />
              {streak}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-[#E2DDD0] dark:bg-slate-800 overflow-hidden border border-[#141923]/10">
        <div
          className="h-full bg-[#D93829] dark:bg-[#F04E3E] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Specimen Stage */}
      <div className="atelier-card rounded-2xl overflow-hidden">
        {mode === 'reverse' ? (
          <div className="p-6 sm:p-8 text-center border-b border-[#141923]/10 dark:border-slate-800">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#D93829] dark:text-[#F04E3E]">
              ¿Cuál es la bandera de… ({year})?
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#141923] dark:text-white mt-2">
              {currentItem.displayName}
            </h2>
            {currentItem.entity.capitalEs && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {CONTINENT_LABELS[currentItem.entity.continent]} · Capital: {currentItem.entity.capitalEs}
              </p>
            )}
          </div>
        ) : (
          <div className="relative flag-canvas-surface px-6 py-9 sm:py-11 flex flex-col items-center justify-center border-b border-[#141923]/10 dark:border-slate-800">
            {/* Editorial Specimen Registration Marks */}
            <span className="absolute top-3 left-3.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500/80 dark:text-slate-500">
              SPECIMEN #{String(index + 1).padStart(2, '0')}
            </span>
            <span className="absolute top-3 right-3.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500/80 dark:text-slate-500">
              RATIO {currentItem.activeFlag.ratio || currentItem.entity.ratio}
            </span>
            <FlagFrame
              svg={currentItem.activeFlag.svg}
              alt="Bandera por adivinar"
              size="xl"
              eager
            />
          </div>
        )}

        <div className="p-5 sm:p-6">
          {(mode === 'multiple' || mode === 'trap') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-[#141923]/15 dark:border-slate-800 bg-[#F3EFE6]/65 dark:bg-slate-900/50 hover:border-[#141923] dark:hover:border-[#F04E3E] text-[#141923] dark:text-white';
                if (answered) {
                  if (isTarget) {
                    style =
                      'border-[#15803D] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-200 shadow-stamp-sm dark:shadow-none';
                  } else if (isSelected) {
                    style =
                      'border-[#D93829] bg-rose-50 dark:bg-rose-500/15 text-rose-950 dark:text-rose-200';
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
                    className={`flex items-center gap-3 p-3.5 rounded-xl border-[1.5px] font-bold text-sm text-left transition-all ${style}`}
                  >
                    <span className="w-6 h-6 rounded-md bg-[#FFFDF8] dark:bg-slate-800 border border-[#141923]/15 dark:border-slate-700 font-mono text-xs flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-400">
                      {i + 1}
                    </span>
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

          {mode === 'reverse' && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {options.map((opt, i) => {
                const isTarget = opt.entity.id === currentItem.entity.id;
                const isSelected = selectedId === opt.entity.id;
                let style =
                  'border-[#141923]/15 dark:border-slate-800 bg-[#F3EFE6]/65 dark:bg-slate-900/50 hover:border-[#141923] dark:hover:border-[#F04E3E]';
                if (answered) {
                  if (isTarget) {
                    style = 'border-[#15803D] bg-emerald-50/80 dark:bg-emerald-500/15 shadow-stamp-sm dark:shadow-none';
                  } else if (isSelected) {
                    style = 'border-[#D93829] bg-rose-50/80 dark:bg-rose-500/15';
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
                    className={`relative p-4 rounded-xl border-[1.5px] flex flex-col items-center justify-center gap-2 transition-all ${style}`}
                  >
                    <span className="absolute top-2 left-2 w-5 h-5 rounded bg-[#FFFDF8] dark:bg-slate-800 border border-[#141923]/15 dark:border-slate-700 font-mono text-[10px] font-bold flex items-center justify-center text-slate-600">
                      {i + 1}
                    </span>
                    <FlagFrame svg={opt.activeFlag.svg} alt={`Opción ${i + 1}`} size="sm" eager />
                    {answered && (
                      <span className="text-xs font-bold text-[#141923] dark:text-slate-200 text-center">
                        {opt.displayName}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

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
                  className="flex-1 px-4 py-3 rounded-xl border-[1.5px] border-[#141923]/20 dark:border-slate-700 bg-[#FFFDF8] dark:bg-slate-900 text-sm sm:text-base font-semibold text-[#141923] dark:text-white focus:outline-none focus:border-[#D93829] disabled:opacity-60"
                />
                {!answered && (
                  <button
                    type="submit"
                    disabled={!typingValue.trim()}
                    className="px-5 py-3 rounded-xl font-display font-bold text-sm bg-[#D93829] hover:bg-[#B91C1C] disabled:opacity-40 text-white transition-colors"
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
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#EBE6DA] dark:bg-slate-800 text-[#141923] dark:text-slate-200 hover:bg-[#D93829] hover:text-white transition-colors"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-amber-400/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 disabled:opacity-40 transition-colors"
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
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#D93829]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ver respuesta</span>
                  </button>
                </div>
              )}

              {hintLevel > 0 && !answered && (
                <div className="rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/25 p-3 space-y-1 text-xs text-amber-950 dark:text-amber-200">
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
              className={`mt-5 rounded-xl p-4 border-[1.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                wasCorrect
                  ? 'border-[#15803D]/50 bg-emerald-50/90 dark:bg-emerald-500/10'
                  : 'border-[#D93829]/50 bg-rose-50/90 dark:bg-rose-500/10'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-display font-bold text-sm sm:text-base text-[#141923] dark:text-white flex-wrap">
                  {wasCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[#D93829] dark:text-rose-400 shrink-0" />
                  )}
                  <span>{currentItem.displayName}</span>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#FFFDF8] dark:bg-slate-900/60 border border-[#141923]/10 text-slate-700 dark:text-slate-300">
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
                    className="px-3 py-2 rounded-xl text-xs font-bold border-[1.5px] border-[#141923]/20 dark:border-slate-700 bg-[#FFFDF8] dark:bg-slate-900 text-[#141923] dark:text-slate-200 hover:border-[#D93829]"
                  >
                    Historia ({currentItem.entity.flags.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-display font-bold text-sm bg-[#141923] dark:bg-[#D93829] hover:bg-slate-800 dark:hover:bg-[#B91C1C] text-white transition-colors"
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

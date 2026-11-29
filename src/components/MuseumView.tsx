import React, { useMemo, useState } from 'react';
import { Clock, Globe2, History, Lock, Search, Sparkles, X } from 'lucide-react';
import type {
  ContinentId,
  Dataset,
  FlagEntity,
  FlagEra,
  OrganizationDef,
  ResolvedEntity,
  SovereigntyScope,
} from '../types';
import {
  CONTINENTS,
  CONTINENT_LABELS,
  LEGAL_STATUS_LABELS,
  normalizeText,
} from '../lib/timelineEngine';
import { FlagFrame } from './FlagFrame';

interface MuseumViewProps {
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
  inspectedEntityId: string | null;
  onInspectEntity: (entityId: string | null) => void;
  onLaunchCountryChrono: (entityId: string) => void;
}

export const MuseumView: React.FC<MuseumViewProps> = ({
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
  inspectedEntityId,
  onInspectEntity,
  onLaunchCountryChrono,
}) => {
  const [search, setSearch] = useState('');
  const [onlyMultiFlag, setOnlyMultiFlag] = useState(false);

  const orgsLocked = continent !== 'all';

  const orgMap = useMemo(() => {
    const m = new Map<string, OrganizationDef>();
    for (const o of dataset.organizations) m.set(o.id, o);
    return m;
  }, [dataset.organizations]);

  const filtered = useMemo(() => {
    const nq = normalizeText(search);
    return pool.filter((item) => {
      if (onlyMultiFlag && item.entity.flags.length < 2) return false;
      if (!nq) return true;
      return (
        normalizeText(item.displayName).includes(nq) ||
        normalizeText(item.entity.nameEs).includes(nq) ||
        normalizeText(item.entity.nameEn).includes(nq) ||
        normalizeText(item.entity.capitalEs).includes(nq) ||
        item.entity.aliases.some((a) => normalizeText(a).includes(nq))
      );
    });
  }, [pool, search, onlyMultiFlag]);

  const multiFlagCount = useMemo(
    () => pool.filter((item) => item.entity.flags.length >= 2).length,
    [pool],
  );

  const inspectedEntity: FlagEntity | null = useMemo(() => {
    if (!inspectedEntityId) return null;
    return dataset.entities.find((e) => e.id === inspectedEntityId) || null;
  }, [dataset.entities, inspectedEntityId]);

  return (
    <div className="space-y-5">
      {/* Search & Scope Card */}
      <section className="atelier-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            Museo &amp; Alcance
          </h2>
          <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
            {filtered.length} {filtered.length === 1 ? 'bandera' : 'banderas'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Buscar estado, territorio o capital en ${year}…`}
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-950/60 text-sm font-medium text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E11D48]/35 focus:border-[#E11D48]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyMultiFlag((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all shrink-0 ${
              onlyMultiFlag
                ? 'bg-amber-500 text-slate-950 border-transparent shadow-sm'
                : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 border-slate-900/12 dark:border-white/12 hover:border-amber-500'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Con varias banderas ({multiFlagCount})</span>
          </button>
        </div>

        {/* Scope (ONU vs Completo) + Continents */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChangeOrganization(null);
              onChangeScope('un');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              !organizationId && scope === 'un'
                ? 'bg-blue-600 text-white border-transparent shadow-sm'
                : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
            }`}
          >
            ONU
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeOrganization(null);
              onChangeScope('all');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              !organizationId && scope === 'all'
                ? 'bg-blue-600 text-white border-transparent shadow-sm'
                : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
            }`}
          >
            Completo
          </button>

          <span className="h-4 w-px bg-slate-900/15 dark:bg-white/15 mx-1 hidden sm:inline-block" />

          {CONTINENTS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeContinent(c.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                continent === c.id
                  ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 border-transparent shadow-sm'
                  : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-slate-900/30 dark:hover:border-white/30'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      {/* Separate Organizations Card in Museum */}
      <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
              Organizaciones
            </h3>
            {orgsLocked && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/25">
                <Lock className="w-3 h-3" />
                <span>Solo con «Todo el mundo»</span>
              </span>
            )}
          </div>
          {orgsLocked && (
            <button
              type="button"
              onClick={() => onChangeContinent('all')}
              className="text-xs font-bold text-[#E11D48] dark:text-[#FB7185] hover:underline"
            >
              Desbloquear →
            </button>
          )}
        </div>

        <div
          className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 ${
            orgsLocked ? 'opacity-45' : ''
          }`}
        >
          {activeOrgs.map((org) => {
            const active = !orgsLocked && organizationId === org.id;
            const isHist = org.category === 'historical';
            return (
              <button
                key={org.id}
                type="button"
                disabled={orgsLocked}
                onClick={() => onChangeOrganization(active ? null : org.id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                  orgsLocked
                    ? 'cursor-not-allowed bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 border-slate-900/10 dark:border-white/10'
                    : active
                      ? isHist
                        ? 'bg-amber-500 text-slate-950 border-transparent'
                        : 'bg-[#E11D48] text-white border-transparent'
                      : isHist
                        ? 'bg-amber-500/10 text-amber-900 dark:text-amber-300 border-amber-500/25'
                        : 'bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
                }`}
              >
                {orgsLocked ? (
                  <Lock className="w-2.5 h-2.5 opacity-60" />
                ) : (
                  isHist && <Sparkles className="w-3 h-3" />
                )}
                <span>{org.shortEs}</span>
                <span className="font-mono text-[10px] opacity-70">{org.memberCount}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Flag Specimen Grid */}
      {filtered.length === 0 ? (
        <div className="atelier-card rounded-2xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No se encontraron banderas con esos filtros. Prueba a limpiar la búsqueda o cambiar de año.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {filtered.map((item) => {
            const historyCount = item.entity.flags.length;
            const specimenCode = (item.entity.iso2 || item.entity.id.replace(/^hist-/, '')).toUpperCase().slice(0, 6);
            return (
              <button
                key={item.entity.id}
                type="button"
                onClick={() => onInspectEntity(item.entity.id)}
                className="group atelier-card rounded-2xl hover:border-[#E11D48]/60 dark:hover:border-[#FB7185]/60 hover:-translate-y-1 p-3.5 flex flex-col items-center text-center transition-all duration-200"
              >
                <div className="w-full flex items-center justify-between mb-2 px-0.5">
                  <span className="font-mono text-[10px] font-bold text-slate-400 dark:text-slate-500">
                    {specimenCode}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {item.activeFlag.ratio || item.entity.ratio}
                  </span>
                </div>
                <div className="w-full h-24 sm:h-28 flex items-center justify-center rounded-xl flag-canvas-surface px-2.5 py-2 overflow-hidden ring-1 ring-slate-900/5 dark:ring-white/5">
                  <FlagFrame
                    svg={item.activeFlag.svg}
                    alt={item.displayName}
                    size="sm"
                    className="group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="mt-3 w-full">
                  <div className="font-display font-bold text-xs sm:text-sm text-slate-950 dark:text-white leading-snug line-clamp-2">
                    {item.displayName}
                  </div>
                  {historyCount >= 2 && (
                    <div className="mt-1.5 flex items-center justify-center">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
                        <History className="w-2.5 h-2.5" />
                        <span>{historyCount} épocas</span>
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Country Flag History Drawer/Modal */}
      {inspectedEntity && (
        <FlagHistoryModal
          entity={inspectedEntity}
          initialYear={year}
          orgMap={orgMap}
          onClose={() => onInspectEntity(null)}
          onPlayChrono={() => {
            const id = inspectedEntity.id;
            onInspectEntity(null);
            onLaunchCountryChrono(id);
          }}
        />
      )}
    </div>
  );
};

interface FlagHistoryModalProps {
  entity: FlagEntity;
  initialYear: number;
  orgMap: Map<string, OrganizationDef>;
  onClose: () => void;
  onPlayChrono: () => void;
}

const FlagHistoryModal: React.FC<FlagHistoryModalProps> = ({
  entity,
  initialYear,
  orgMap,
  onClose,
  onPlayChrono,
}) => {
  const initialIndex = useMemo(() => {
    for (let i = entity.flags.length - 1; i >= 0; i--) {
      const f = entity.flags[i];
      if (initialYear >= f.from && (f.to === null || initialYear <= f.to)) return i;
    }
    return entity.flags.length - 1;
  }, [entity.flags, initialYear]);

  const [selectedEraIdx, setSelectedEraIdx] = useState(initialIndex);
  const selectedEra: FlagEra = entity.flags[selectedEraIdx] || entity.flags[entity.flags.length - 1];

  const allOrgs = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ def: OrganizationDef; from: number; to: number | null }> = [];
    for (const m of entity.memberships) {
      const def = orgMap.get(m.org);
      if (def && !seen.has(m.org)) {
        seen.add(m.org);
        list.push({ def, from: m.from, to: m.to });
      }
    }
    return list;
  }, [entity.memberships, orgMap]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-[#0E1422] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="heraldic-ribbon w-full" aria-hidden="true" />

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-900/8 dark:border-white/8 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                {entity.nameEs}
              </h2>
              <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-md bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 ring-1 ring-blue-600/20">
                {LEGAL_STATUS_LABELS[entity.legalStatus] || entity.legalStatus}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {entity.nameEn} · {CONTINENT_LABELS[entity.continent]}
              {entity.capitalEs ? ` · Capital: ${entity.capitalEs}` : ''} · Proporción:{' '}
              <span className="font-mono font-bold">{selectedEra.ratio || entity.ratio}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl border border-slate-900/12 dark:border-white/12 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-[#E11D48]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Flag Stage */}
        <div className="flag-canvas-surface px-6 py-8 flex flex-col items-center justify-center border-b border-slate-900/8 dark:border-white/8">
          <FlagFrame svg={selectedEra.svg} alt={selectedEra.title} size="lg" eager />
          <div className="mt-4 text-center max-w-xl">
            <div className="inline-flex items-center gap-2 flex-wrap justify-center">
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-950 dark:bg-[#E11D48] text-white">
                {selectedEra.from} – {selectedEra.to ?? 'Actualidad'}
              </span>
              <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                {selectedEra.title}
              </span>
            </div>
            {selectedEra.note && (
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                {selectedEra.note}
              </p>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[45vh] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Evolución histórica ({entity.flags.length})
              </h3>
              {entity.flags.length >= 2 && (
                <button
                  type="button"
                  onClick={onPlayChrono}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-md shadow-[#E11D48]/25 transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Jugar ChronoFlag de {entity.nameEs}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {entity.flags.map((era, idx) => {
                const active = idx === selectedEraIdx;
                return (
                  <button
                    key={`${era.svg}-${era.from}-${idx}`}
                    type="button"
                    onClick={() => setSelectedEraIdx(idx)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col items-center text-center gap-2 ${
                      active
                        ? 'border-[#E11D48] dark:border-[#FB7185] bg-rose-500/[0.07] ring-1 ring-[#E11D48]/30'
                        : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.025] hover:border-slate-900/30'
                    }`}
                  >
                    <FlagFrame svg={era.svg} alt={era.title} size="xs" />
                    <div className="w-full">
                      <div className="font-mono text-[11px] font-bold text-slate-950 dark:text-white">
                        {era.from}–{era.to ?? 'hoy'}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-tight mt-0.5">
                        {era.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {allOrgs.length > 0 && (
            <div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white mb-2.5 inline-flex items-center gap-1.5">
                <Globe2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Organizaciones</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {allOrgs.map(({ def, from, to }) => (
                  <span
                    key={def.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200"
                  >
                    <span>{def.shortEs}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {from}–{to ?? 'hoy'}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

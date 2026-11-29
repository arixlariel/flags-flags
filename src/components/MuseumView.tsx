import React, { useMemo, useState } from 'react';
import { Clock, Globe2, History, Search, Sparkles, X } from 'lucide-react';
import type {
  ContinentId,
  Dataset,
  FlagEntity,
  FlagEra,
  OrganizationDef,
  ResolvedEntity,
  SovereigntyScope,
} from '../types';
import { CONTINENTS, CONTINENT_LABELS, normalizeText } from '../lib/timelineEngine';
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
      {/* Search & Filter Toolbar */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Buscar país, estado histórico o capital en ${year}…`}
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyMultiFlag((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all shrink-0 ${
              onlyMultiFlag
                ? 'bg-amber-500 text-slate-950 border-transparent shadow-sm'
                : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Con varias banderas ({multiFlagCount})</span>
          </button>
        </div>

        {/* Scope + Continents */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 mr-2">
            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('un');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
                !organizationId && scope === 'un'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-transparent'
                  : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {year >= 1945 ? 'ONU + Obs.' : 'Soberanos'}
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeOrganization(null);
                onChangeScope('all');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
                !organizationId && scope === 'all'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-transparent'
                  : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              Todos
            </button>
          </div>

          <span className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:inline-block" />

          {CONTINENTS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeContinent(c.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                continent === c.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent'
                  : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Organization quick chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {activeOrgs.map((org) => {
            const active = organizationId === org.id;
            const isHist = org.category === 'historical';
            return (
              <button
                key={org.id}
                type="button"
                onClick={() => onChangeOrganization(active ? null : org.id)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all inline-flex items-center gap-1 ${
                  active
                    ? isHist
                      ? 'bg-amber-500 text-slate-950 border-transparent'
                      : 'bg-indigo-600 text-white border-transparent'
                    : isHist
                      ? 'bg-amber-50/70 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/25'
                      : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {isHist && <Sparkles className="w-3 h-3" />}
                <span>{org.shortEs}</span>
                <span className="font-mono text-[10px] opacity-70">{org.memberCount}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Result Counter */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
        <span>
          Mostrando <strong className="text-slate-800 dark:text-slate-200">{filtered.length}</strong>{' '}
          {filtered.length === 1 ? 'bandera' : 'banderas'} en <strong>{year}</strong> · Pulsa cualquier tarjeta para explorar su historia
        </span>
      </div>

      {/* Museum Flag Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No se encontraron banderas con esos filtros. Prueba a limpiar la búsqueda o cambiar de año.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
          {filtered.map((item) => {
            const historyCount = item.entity.flags.length;
            return (
              <button
                key={item.entity.id}
                type="button"
                onClick={() => onInspectEntity(item.entity.id)}
                className="group rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111622] hover:border-indigo-400 dark:hover:border-indigo-500 p-3 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all"
              >
                <div className="w-full h-24 sm:h-28 flex items-center justify-center rounded-xl flag-canvas-surface px-2 py-2 overflow-hidden">
                  <FlagFrame
                    svg={item.activeFlag.svg}
                    alt={item.displayName}
                    size="sm"
                    className="group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="mt-2.5 w-full">
                  <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                    {item.displayName}
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {item.activeFlag.ratio || item.entity.ratio}
                    </span>
                    {historyCount >= 2 && (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
                        <History className="w-2.5 h-2.5" />
                        {historyCount}
                      </span>
                    )}
                  </div>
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
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                {entity.nameEs}
              </h2>
              {entity.unObserver && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  Observador ONU
                </span>
              )}
              {entity.historicalOnly && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  Estado histórico ({entity.existFrom}–{entity.existTo})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {entity.nameEn} · {CONTINENT_LABELS[entity.continent]}
              {entity.capitalEs ? ` · Capital: ${entity.capitalEs}` : ''} · Proporción oficial:{' '}
              <span className="font-mono font-semibold">{selectedEra.ratio || entity.ratio}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Flag Hero Stage */}
        <div className="flag-canvas-surface px-6 py-7 flex flex-col items-center justify-center border-b border-slate-100 dark:border-slate-800">
          <FlagFrame svg={selectedEra.svg} alt={selectedEra.title} size="lg" eager />
          <div className="mt-4 text-center max-w-xl">
            <div className="inline-flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-900 dark:bg-indigo-600 text-white">
                {selectedEra.from} – {selectedEra.to ?? 'Actualidad'}
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {selectedEra.title}
              </span>
            </div>
            {selectedEra.note && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                {selectedEra.note}
              </p>
            )}
          </div>
        </div>

        {/* Body: Timeline of Flags + Organizations + ChronoFlag CTA */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[45vh] overflow-y-auto">
          {/* Flag History Strip */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Evolución histórica de banderas ({entity.flags.length})
              </h3>
              {entity.flags.length >= 2 && (
                <button
                  type="button"
                  onClick={onPlayChrono}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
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
                        ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-500/15 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <FlagFrame svg={era.svg} alt={era.title} size="xs" />
                    <div className="w-full">
                      <div className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                        {era.from}–{era.to ?? 'hoy'}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-tight mt-0.5">
                        {era.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Organizations */}
          {allOrgs.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5" />
                <span>Organizaciones históricas y actuales</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {allOrgs.map(({ def, from, to }) => (
                  <span
                    key={def.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200"
                  >
                    <span>{def.shortEs}</span>
                    <span className="font-mono text-[10px] text-slate-400">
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

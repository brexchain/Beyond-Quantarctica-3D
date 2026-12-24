/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Compass, Eye, EyeOff, Globe2, Mountain, Sparkles, Trees, X } from 'lucide-react';
import {
  LANDS_BEYOND_FEATURES,
  LANDS_BEYOND_GROUP_LABELS,
  type LandsBeyondFeature,
  type LandsBeyondGroup,
} from '../data/landsBeyondData';

interface LandsBeyondModalProps {
  isOpen: boolean;
  initialFeatureId?: string | null;
  onClose: () => void;
  layersVisible: boolean;
  onToggleLayers: () => void;
  rupesTreeMode: boolean;
  onToggleRupesTree: () => void;
  secondDomeVisible: boolean;
  onToggleSecondDome: () => void;
  onOverviewCamera: () => void;
  onFlyToFeature: (feat: LandsBeyondFeature) => void;
}

const GROUPS: Array<'all' | LandsBeyondGroup> = [
  'all',
  'portals',
  'celestial',
  'passages',
  'primeval',
  'tartaria',
  'boundary',
];

export function LandsBeyondModal({
  isOpen,
  initialFeatureId,
  onClose,
  layersVisible,
  onToggleLayers,
  rupesTreeMode,
  onToggleRupesTree,
  secondDomeVisible,
  onToggleSecondDome,
  onOverviewCamera,
  onFlyToFeature,
}: LandsBeyondModalProps) {
  const [selectedId, setSelectedId] = useState<string>(LANDS_BEYOND_FEATURES[0].id);
  const [activeGroup, setActiveGroup] = useState<'all' | LandsBeyondGroup>('all');

  useEffect(() => {
    if (isOpen && initialFeatureId) {
      setSelectedId(initialFeatureId);
      setActiveGroup('all');
    }
  }, [isOpen, initialFeatureId]);

  if (!isOpen) return null;

  const visibleFeatures =
    activeGroup === 'all'
      ? LANDS_BEYOND_FEATURES
      : LANDS_BEYOND_FEATURES.filter((f) => f.group === activeGroup);

  const currentFeat =
    LANDS_BEYOND_FEATURES.find((f) => f.id === selectedId) ?? LANDS_BEYOND_FEATURES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/82 p-3 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="The Lands Beyond Antarctica"
        className="bg-[#091120] border border-slate-700/80 rounded-xl w-full max-w-4xl max-h-[88vh] shadow-2xl flex flex-col overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800 bg-[#0c1628]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-50 truncate">
              The Lands Beyond Antarctica
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              Speculative outer-ring cartography · Second Dome realms & mythical continents
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Lands Beyond atlas"
            className="w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* World Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-[#070d18] border-b border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleLayers}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                layersVisible
                  ? 'bg-emerald-500/18 text-emerald-200 border-emerald-400/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700/80 hover:text-slate-200'
              }`}
            >
              {layersVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {layersVisible ? 'Outer Ring Shown' : 'Outer Ring Hidden'}
            </button>

            <button
              type="button"
              onClick={onToggleRupesTree}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                rupesTreeMode
                  ? 'bg-emerald-500/18 text-emerald-200 border-emerald-400/40'
                  : 'bg-slate-900 text-slate-200 border-slate-700/80 hover:border-slate-500'
              }`}
            >
              {rupesTreeMode ? <Trees className="w-3.5 h-3.5" /> : <Mountain className="w-3.5 h-3.5" />}
              {rupesTreeMode ? 'Rupes Nigra: Ancient Tree' : 'Rupes Nigra: Black Mountain'}
            </button>

            <button
              type="button"
              onClick={onToggleSecondDome}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                secondDomeVisible
                  ? 'bg-sky-500/18 text-sky-200 border-sky-400/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700/80 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {secondDomeVisible ? 'Second Dome On' : 'Second Dome Off'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onOverviewCamera();
              onClose();
            }}
            className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-[11px] font-medium text-slate-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Globe2 className="w-3.5 h-3.5" />
            Full Ring Overview
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 px-5 py-2 bg-[#080f1d] border-b border-slate-800/70 overflow-x-auto no-scrollbar">
          {GROUPS.map((g) => {
            const active = activeGroup === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setActiveGroup(g)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {g === 'all' ? 'All Realms' : LANDS_BEYOND_GROUP_LABELS[g]}
              </button>
            );
          })}
        </div>

        {/* Split Content */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* Realm Directory */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-800 overflow-y-auto p-3 space-y-1 bg-[#080e1a]">
            {visibleFeatures.map((feat) => {
              const active = feat.id === currentFeat.id;
              return (
                <button
                  key={feat.id}
                  type="button"
                  onClick={() => setSelectedId(feat.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex flex-col gap-0.5 cursor-pointer ${
                    active
                      ? 'bg-slate-800/95 text-slate-50 border border-slate-600/80'
                      : 'hover:bg-slate-900/80 text-slate-300 border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{feat.name}</span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                      {feat.angleDeg}°
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 truncate">{feat.subtitle}</span>
                </button>
              );
            })}
          </div>

          {/* Realm Detail Pane */}
          <div className="md:col-span-7 p-5 sm:p-6 overflow-y-auto flex flex-col justify-between bg-[#060b14]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
                <span style={{ color: currentFeat.accentColor }}>{currentFeat.category}</span>
                <span aria-hidden="true">·</span>
                <span>Azimuth {currentFeat.angleDeg}°</span>
                <span aria-hidden="true">·</span>
                <span>Ring {currentFeat.radiusScene.toFixed(1)}</span>
              </div>

              <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50 text-balance">
                {currentFeat.name}
              </h3>

              <p className="text-sm text-slate-200 leading-relaxed">{currentFeat.summary}</p>

              <div className="pt-4 border-t border-slate-800/80 space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">
                  Cartographic Origins & Lore
                </div>
                <p className="text-[13px] text-slate-400 leading-relaxed">{currentFeat.lore}</p>
              </div>

              {/* Clean unboxed metadata row */}
              <div className="pt-2 text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                {currentFeat.tags.map((tag, idx) => (
                  <span key={tag} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                    )}
                    <span>{tag}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-5 mt-6 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              {currentFeat.id === 'rupes-nigra' ? (
                <button
                  type="button"
                  onClick={onToggleRupesTree}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-xs font-medium text-slate-100 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  {rupesTreeMode ? (
                    <>
                      <Mountain className="w-3.5 h-3.5" />
                      Transform to Black Mountain
                    </>
                  ) : (
                    <>
                      <Trees className="w-3.5 h-3.5" />
                      Transform to Ancient Tree
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Tip: click any glowing landmark on the outer ring to inspect it directly.
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  onFlyToFeature(currentFeat);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                Fly to Realm
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

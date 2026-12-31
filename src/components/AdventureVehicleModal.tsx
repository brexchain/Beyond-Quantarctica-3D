/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Crown, Plane, Play, Truck, X } from 'lucide-react';
import type { VehicleKind } from '../types';

interface AdventureVehicleModalProps {
  selectedKind: VehicleKind;
  onSelectKind: (kind: VehicleKind) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AdventureVehicleModal({
  selectedKind,
  onSelectKind,
  onConfirm,
  onCancel,
}: AdventureVehicleModalProps) {
  return (
    <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[440px] max-w-[94vw] pointer-events-auto">
      <div className="rounded-xl border border-amber-300/45 bg-[#08111f]/95 shadow-2xl p-3.5 sm:p-4 text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              Crown of the Two Skies
            </div>
            <h2 className="text-sm sm:text-base font-bold text-white mt-0.5 leading-tight">
              Choose your ride at Deception Island
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Low-altitude start overlooking the South Shetland stations &amp; Drake Passage toward South America.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel adventure launch"
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <button
            type="button"
            onClick={() => onSelectKind('twin-otter')}
            className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
              selectedKind === 'twin-otter'
                ? 'bg-sky-500/22 border-sky-300 text-white shadow'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-xs sm:text-sm">
              <Plane className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Twin Otter</span>
            </div>
            <p className="text-[10.5px] text-slate-300/90 mt-1 leading-snug">
              Agile bush plane for island-hopping, sea &amp; ice views, and sky battles.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectKind('snowcat')}
            className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
              selectedKind === 'snowcat'
                ? 'bg-amber-500/22 border-amber-300 text-white shadow'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-xs sm:text-sm">
              <Truck className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Snowcat</span>
            </div>
            <p className="text-[10.5px] text-slate-300/90 mt-1 leading-snug">
              All-terrain crawler built for volcanic shores, ridges, and polar trails.
            </p>
          </button>
        </div>

        <button
          type="button"
          onClick={onConfirm}
          className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-slate-950" />
          <span>Start as {selectedKind === 'twin-otter' ? 'Twin Otter' : 'Snowcat'}</span>
        </button>
      </div>
    </div>
  );
}

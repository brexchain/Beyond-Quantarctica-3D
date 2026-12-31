/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Compass, LogOut, Plane, Play, RefreshCw, Truck, X } from 'lucide-react';
import type { VehicleKind } from '../types';

interface ExitGameModalProps {
  vehicleKind: VehicleKind;
  diskSide: 'south' | 'north';
  onResume: () => void;
  onSwitchVehicle: (kind: VehicleKind) => void;
  onRespawnDeception: () => void;
  onFlipDisk: () => void;
  onExitToAtlas: () => void;
}

export function ExitGameModal({
  vehicleKind,
  diskSide,
  onResume,
  onSwitchVehicle,
  onRespawnDeception,
  onFlipDisk,
  onExitToAtlas,
}: ExitGameModalProps) {
  const otherKind: VehicleKind = vehicleKind === 'twin-otter' ? 'snowcat' : 'twin-otter';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 pointer-events-auto"
      onClick={onResume}
    >
      <div
        className="w-full max-w-[380px] rounded-xl border border-slate-600/80 bg-[#091222]/98 p-4 shadow-2xl text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white leading-tight">Pause &amp; Exit Options</h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Progress auto-saves locally. Exiting returns to the Atlas and leaves fullscreen.
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Resume game"
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Resume Adventure</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSwitchVehicle(otherKind)}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600/70 text-slate-100 text-[11px] font-medium cursor-pointer transition-colors"
            >
              {otherKind === 'twin-otter' ? (
                <Plane className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              ) : (
                <Truck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span>Use {otherKind === 'twin-otter' ? 'Twin Otter' : 'Snowcat'}</span>
            </button>

            <button
              type="button"
              onClick={onRespawnDeception}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600/70 text-slate-100 text-[11px] font-medium cursor-pointer transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span>Deception Island</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onFlipDisk}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/32 border border-indigo-400/45 text-indigo-100 text-[11.5px] font-medium cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-indigo-300" />
            <span>Flip Realm ({diskSide === 'south' ? 'to North AE World' : 'to Antarctica'})</span>
          </button>

          <button
            type="button"
            onClick={onExitToAtlas}
            className="mt-1 w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-red-600 hover:bg-red-500 border border-red-400 text-white font-bold text-xs cursor-pointer transition-colors shadow"
          >
            <LogOut className="w-4 h-4" />
            <span>Exit to Polar Atlas (Exit Fullscreen)</span>
          </button>
        </div>
      </div>
    </div>
  );
}

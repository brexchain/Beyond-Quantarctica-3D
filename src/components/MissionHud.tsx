/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Compass, Flag, Home, RotateCcw, Sparkles, Trophy, Zap } from 'lucide-react';
import { formatMissionTime } from '../data/relicMissionData';
import type { VehicleTelemetry } from '../types';

interface MissionHudProps {
  vehicle: VehicleTelemetry;
  onStartMission: () => void;
  onWarpMorrisStrait: () => void;
  onWarpHome: () => void;
}

export function MissionHud({
  vehicle,
  onStartMission,
  onWarpMorrisStrait,
  onWarpHome,
}: MissionHudProps) {
  const m = vehicle.mission;
  const relAngle = ((m.nearestTargetBearingDeg - vehicle.headingDeg + 540) % 360) - 180;
  const showToast = Boolean(m.lastEventText) && performance.now() - m.lastEventTs < 4200;

  return (
    <>
      {/* Compact Quest Tracker Card positioned cleanly at top-right */}
      <div className="fixed top-2 sm:top-3 right-2 sm:right-4 z-30 pointer-events-auto flex flex-col items-end gap-1.5 max-w-[310px]">
        <div className="w-full rounded-lg bg-[#08101f]/95 border border-slate-700/85 shadow-2xl px-3 py-2 text-slate-100">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
            <div className="flex items-center gap-1.5 min-w-0">
              {m.completed ? (
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span className="text-[11px] font-semibold tracking-tight truncate">
                {m.completed ? 'Relic Run Complete!' : 'Outer-World Relic Run'}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[10.5px] text-sky-300 shrink-0">
              {formatMissionTime(m.elapsedSec)}
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-3 text-[10.5px] font-mono tabular-nums">
            <span className="text-slate-300">
              Delivered{' '}
              <strong className="text-emerald-300">
                {m.deliveredIds.length}/{m.totalRelics}
              </strong>
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-300">
              Cargo{' '}
              <strong className={m.carryingIds.length > 0 ? 'text-amber-300' : 'text-slate-400'}>
                {m.carryingIds.length}
              </strong>
            </span>
            {m.boostRemainingSec > 0.05 && (
              <>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-0.5 text-sky-300 font-semibold">
                  <Zap className="w-3 h-3" />
                  TURBO
                </span>
              </>
            )}
          </div>

          {/* Live directional target indicator */}
          {!m.completed && (
            <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10.5px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 border border-slate-700 shrink-0"
                  title="Bearing relative to vehicle heading"
                >
                  <Compass
                    className="w-3.5 h-3.5 transition-transform duration-100"
                    style={{
                      color: m.nearestTargetColor,
                      transform: `rotate(${relAngle}deg)`,
                    }}
                  />
                </span>
                <div className="min-w-0">
                  <div className="text-[9px] font-mono uppercase text-slate-400 leading-none">
                    {m.nearestTargetIsHome ? 'Return to Base' : 'Nearest Relic'}
                  </div>
                  <div
                    className="text-[11px] font-semibold truncate leading-tight"
                    style={{ color: m.nearestTargetColor }}
                  >
                    {m.nearestTargetLabel}
                  </div>
                </div>
              </div>
              <span className="font-mono tabular-nums text-[10.5px] text-slate-200 shrink-0">
                {m.nearestTargetDistKm.toLocaleString()} km
              </span>
            </div>
          )}

          {/* Quick Expedition Jump Actions */}
          <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center gap-1">
            {!vehicle.isOuterWorld ? (
              <button
                type="button"
                onClick={onWarpMorrisStrait}
                className="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/45 text-sky-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                title="Jump straight outside Antarctica through Morris Strait"
              >
                <Flag className="w-3 h-3 shrink-0" />
                Exit Morris Strait
              </button>
            ) : (
              <button
                type="button"
                onClick={onWarpHome}
                className="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/32 border border-emerald-400/45 text-emerald-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                title="Warp straight back to Union Glacier Base"
              >
                <Home className="w-3 h-3 shrink-0" />
                Union Glacier
              </button>
            )}
            <button
              type="button"
              onClick={onStartMission}
              className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-slate-200 text-[10px] font-medium cursor-pointer whitespace-nowrap transition-colors"
              title="Restart the 8-relic run"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              {m.completed ? 'Play Again' : 'Reset'}
            </button>
          </div>
        </div>

        {/* Transient event toast */}
        {showToast && m.lastEventText && (
          <div className="w-full rounded-md bg-[#0a1426]/96 border border-amber-400/55 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-100 shadow-lg text-right">
            {m.lastEventText}
          </div>
        )}
      </div>

      {/* Victory Banner when all 8 relics are delivered */}
      {m.completed && (
        <div className="fixed top-[20%] left-1/2 -translate-x-1/2 z-40 pointer-events-auto w-[340px] max-w-[92vw] rounded-xl bg-[#081221]/97 border-2 border-amber-400/75 shadow-2xl p-5 text-center text-slate-100">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-400/20 border border-amber-300/60 mx-auto">
            <Trophy className="w-5 h-5 text-amber-300" />
          </div>
          <h3 className="text-lg font-semibold mt-2 text-slate-50">Expedition Complete!</h3>
          <p className="text-xs text-slate-300 mt-1">
            All {m.totalRelics} relics from the Lands Beyond are safely home at Union Glacier.
          </p>
          <div className="mt-3 flex items-center justify-center gap-4 text-xs font-mono tabular-nums text-slate-200">
            <span>
              Time <strong className="text-sky-300">{formatMissionTime(m.elapsedSec)}</strong>
            </span>
            {m.bestTimeSec !== null && (
              <span>
                Best <strong className="text-emerald-300">{formatMissionTime(m.bestTimeSec)}</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onStartMission}
            className="mt-4 w-full px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs cursor-pointer transition-colors"
          >
            Play Again
          </button>
        </div>
      )}
    </>
  );
}

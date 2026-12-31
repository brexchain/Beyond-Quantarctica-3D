/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  Compass,
  Crosshair,
  Crown,
  Gem,
  Heart,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { STORY_CHAPTERS, UPGRADE_SPECS, type UpgradeKey } from '../data/adventureData';
import { formatMissionTime } from '../data/relicMissionData';
import type { AdventureHudState, ProjectedEnemyReticle } from '../types';

interface AdventureHudProps {
  hud: AdventureHudState;
  reticles: ProjectedEnemyReticle[];
  vehicleHeadingDeg: number;
  onFireLaser: () => void;
  onFireMissiles: () => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onAdvanceDialogue: () => void;
  onToggleMute: () => void;
  onResetProgress: () => void;
  onFlipDisk: () => void;
  onExitAdventure: () => void;
}

export function AdventureHud({
  hud,
  reticles,
  vehicleHeadingDeg,
  onFireLaser,
  onFireMissiles,
  onPurchaseUpgrade,
  onAdvanceDialogue,
  onToggleMute,
  onResetProgress,
  onFlipDisk,
  onExitAdventure,
}: AdventureHudProps) {
  const [workshopOpen, setWorkshopOpen] = useState(false);

  const chapter = STORY_CHAPTERS[Math.min(STORY_CHAPTERS.length - 1, hud.storyChapterIndex)];
  const showDialogue = hud.dialogueDismissedChapter < hud.storyChapterIndex && !hud.adventureCompleted;
  const showToast = Boolean(hud.toastText) && performance.now() - hud.toastTs < 3800;
  const relAngle = ((hud.targetBearingDeg - vehicleHeadingDeg + 540) % 360) - 180;
  const missileReady = hud.missileCooldownFrac <= 0.02;

  return (
    <>
      {/* Screen-Space Target Lock-On Diamond Reticles */}
      <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
        {reticles.map((r) => (
          <div
            key={r.id}
            style={{
              transform: `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`,
            }}
            className="absolute top-0 left-0 flex flex-col items-center gap-0.5"
          >
            <div
              className={`w-7 h-7 border-2 rotate-45 transition-colors duration-100 ${
                r.locked
                  ? r.isBoss
                    ? 'border-pink-400 shadow-[0_0_12px_rgba(244,114,182,0.85)]'
                    : 'border-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.75)]'
                  : 'border-sky-300/60'
              }`}
            />
            <div className="w-10 h-1 bg-slate-950/85 overflow-hidden mt-1">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.round(r.hpRatio * 100)}%`,
                  backgroundColor: r.isBoss ? '#f472b6' : '#38bdf8',
                }}
              />
            </div>
            {r.locked && (
              <span className="text-[8px] font-mono tracking-wider text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                LOCK
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Top-Center Active Mini-Boss Health Bar */}
      {hud.activeBoss && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-25 pointer-events-none w-[290px] sm:w-[340px]">
          <div className="rounded bg-[#091222]/94 border border-pink-400/50 px-3 py-1.5 shadow-xl">
            <div className="flex items-center justify-between text-[10.5px] font-semibold text-pink-100">
              <span>{hud.activeBoss.name}</span>
              <span className="font-mono tabular-nums text-pink-300">
                {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
              </span>
            </div>
            <div className="mt-1 w-full h-2 bg-slate-900 rounded-sm overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 transition-all duration-150"
                style={{
                  width: `${Math.max(0, Math.round((hud.activeBoss.hp / hud.activeBoss.maxHp) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Compact Adventure Tracker */}
      <div className="fixed top-2 sm:top-3 right-2 sm:right-4 z-40 pointer-events-auto flex flex-col items-end gap-1.5 w-[268px] max-w-[84vw]">
        <div className="w-full rounded-md bg-[#08101f]/95 border border-slate-700/80 px-2.5 py-2 shadow-xl text-slate-100">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
            <div className="flex items-center gap-1.5 min-w-0">
              <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="text-[11px] font-semibold tracking-tight truncate">
                Crown of the Two Skies
              </span>
            </div>
            <button
              type="button"
              onClick={onExitAdventure}
              title="Pause & Exit Options"
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-600/90 hover:bg-red-500 text-white border border-red-400/80 text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Exit</span>
            </button>
          </div>

          {/* Unboxed clean tabular loot & relic counters */}
          <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 text-amber-300" title="Gold Coins">
              <Sparkles className="w-3 h-3" />
              {hud.goldCoins}
            </span>
            <span className="inline-flex items-center gap-1 text-sky-300" title="Gems">
              <Gem className="w-3 h-3" />
              {hud.gems}
            </span>
            <span className="inline-flex items-center gap-1 text-pink-300" title="Rainbow Shards">
              <Crown className="w-3 h-3" />
              {hud.shardCount}/{hud.totalShards}
            </span>
            <span className="inline-flex items-center gap-1" title="Sun & Moon Relics">
              <Sun className={`w-3 h-3 ${hud.sunRelicFound ? 'text-yellow-300' : 'text-slate-600'}`} />
              <Moon className={`w-3 h-3 ${hud.moonRelicFound ? 'text-sky-200' : 'text-slate-600'}`} />
            </span>
          </div>

          {/* Active Objective Compass */}
          <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Compass
                className="w-3.5 h-3.5 shrink-0 transition-transform duration-100"
                style={{
                  color: hud.targetColor,
                  transform: `rotate(${relAngle}deg)`,
                }}
              />
              <span className="font-medium truncate text-slate-200">{hud.targetLabel}</span>
            </div>
            <span className="font-mono tabular-nums text-slate-400 shrink-0">
              {hud.targetIsOtherSide ? 'Press F' : `${hud.targetDistKm.toLocaleString()} km`}
            </span>
          </div>

          {/* Quick Actions */}
          <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWorkshopOpen((o) => !o)}
              className="flex-1 flex items-center justify-center gap-1 py-1 rounded bg-amber-400/20 hover:bg-amber-400/32 border border-amber-300/45 text-amber-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <Wrench className="w-3 h-3" />
              Workshop
            </button>
            <button
              type="button"
              onClick={onFlipDisk}
              className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-slate-200 text-[10px] font-medium cursor-pointer whitespace-nowrap"
              title="Flip to other side of the world (F)"
            >
              <RefreshCw className="w-3 h-3" />
              {hud.activeSide === 'north' ? 'South' : 'AE'}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute Sound' : 'Mute Sound'}
              className="flex items-center justify-center px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-slate-200 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
            </button>
          </div>
        </div>

        {showToast && hud.toastText && (
          <div className="w-full rounded bg-[#0a1426]/95 border border-amber-400/45 px-2.5 py-1 text-[10px] font-medium text-amber-100 shadow-lg text-right">
            {hud.toastText}
          </div>
        )}
      </div>

      {/* Bottom-Left Shield Hearts & Combat Controls (great for desktop + tablets!) */}
      <div className="fixed bottom-3 left-3 z-25 pointer-events-auto flex flex-col gap-1.5">
        <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#08101f]/92 border border-slate-700/80 shadow-lg">
          {Array.from({ length: hud.maxHearts }).map((_, i) => (
            <Heart
              key={i}
              className={`w-3.5 h-3.5 ${
                i < hud.hearts ? 'fill-rose-500 text-rose-400' : 'text-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFireLaser}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-sky-500/24 hover:bg-sky-500/38 active:scale-95 border border-sky-400/55 text-sky-100 text-[10.5px] font-semibold cursor-pointer shadow-lg whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-sky-300" />
            <span>Laser</span>
            <span className="text-[9px] font-mono text-sky-300/80">Space</span>
          </button>
          <button
            type="button"
            onClick={onFireMissiles}
            disabled={!missileReady}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-md border text-[10.5px] font-semibold shadow-lg whitespace-nowrap transition-transform active:scale-95 ${
              missileReady
                ? 'bg-pink-500/26 hover:bg-pink-500/40 border-pink-400/60 text-pink-100 cursor-pointer'
                : 'bg-slate-900/90 border-slate-700 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {missileReady
                ? `Rainbow (${hud.lockedCount}/${hud.maxLocks})`
                : `${Math.round((1 - hud.missileCooldownFrac) * 100)}%`}
            </span>
            <span className="text-[9px] font-mono opacity-75">E</span>
          </button>
        </div>

        {/* Laser Heat Bar */}
        <div className="w-[218px] h-1 bg-slate-950/90 rounded-sm overflow-hidden border border-slate-800">
          <div
            className="h-full transition-all duration-100"
            style={{
              width: `${Math.round(hud.laserHeat * 100)}%`,
              backgroundColor: hud.laserHeat > 0.78 ? '#fb7185' : '#38bdf8',
            }}
          />
        </div>
      </div>

      {/* Dismissible Zelda-Style Story Dialogue Card along lower center */}
      {showDialogue && !workshopOpen && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[420px] max-w-[92vw] rounded-lg bg-[#081221]/95 border border-amber-400/50 px-4 py-3 shadow-2xl text-slate-100">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-amber-300">
            <span>{chapter.speaker}</span>
            <span>{chapter.title}</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-100">{chapter.text}</p>
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span className="text-[10px] text-slate-400 truncate">{chapter.goalSummary}</span>
            <button
              type="button"
              onClick={onAdvanceDialogue}
              className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Vehicle Workshop Upgrade Modal */}
      {workshopOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 pointer-events-auto">
          <div className="w-full max-w-[430px] rounded-lg bg-[#081120] border border-slate-700 shadow-2xl p-5 text-slate-100">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-50">Union Glacier Workshop</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Upgrades apply to both Snowcat and Twin Otter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWorkshopOpen(false)}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                {hud.goldCoins} Gold Coins
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <Gem className="w-3.5 h-3.5" />
                {hud.gems} Gems
              </span>
            </div>

            <div className="mt-3.5 flex flex-col gap-2">
              {UPGRADE_SPECS.map((spec) => {
                const lvl = hud.upgrades[spec.key];
                const isMax = lvl >= 4;
                const cost = isMax ? null : spec.costs[lvl - 1];
                const canAfford =
                  cost !== null && hud.goldCoins >= cost.coins && hud.gems >= cost.gems;
                return (
                  <div
                    key={spec.key}
                    className="flex items-center justify-between gap-3 py-2 border-b border-slate-800/80 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-100">{spec.label}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          Lv {lvl}/4 · {spec.effectLabel(lvl)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        {[1, 2, 3, 4].map((p) => (
                          <span
                            key={p}
                            className="w-5 h-1 rounded-sm"
                            style={{
                              backgroundColor: p <= lvl ? spec.accentColor : '#1e293b',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    {isMax ? (
                      <span className="text-[10.5px] font-mono text-emerald-300 shrink-0">MAX</span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onPurchaseUpgrade(spec.key)}
                        className={`px-3 py-1.5 rounded text-[10.5px] font-semibold font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          canAfford
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {cost!.coins}g{cost!.gems > 0 ? ` · ${cost!.gems}♦` : ''}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setWorkshopOpen(false);
                }}
                className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Progress
              </button>
              <button
                type="button"
                onClick={() => setWorkshopOpen(false)}
                className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rainbow Crown Restored Victory Finale */}
      {hud.adventureCompleted && (
        <div className="fixed top-[18%] left-1/2 -translate-x-1/2 z-40 pointer-events-auto w-[360px] max-w-[92vw] rounded-lg bg-[#081221]/96 border-2 border-amber-400/80 shadow-2xl p-5 text-center text-slate-100">
          <Trophy className="w-8 h-8 text-amber-300 mx-auto" />
          <h3 className="text-lg font-semibold mt-2 text-slate-50">Rainbow Crown Restored!</h3>
          <p className="text-xs text-slate-300 mt-1">
            Look up at Union Glacier — the giant rainbow arch is shining across both worlds!
          </p>
          <div className="mt-3 flex items-center justify-center gap-4 text-xs font-mono tabular-nums text-slate-200">
            <span>Time {formatMissionTime(hud.elapsedSec)}</span>
            <span>·</span>
            <span>{hud.goldCoins}g</span>
            <span>·</span>
            <span>{hud.totalEnemiesDefeated} popped</span>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onResetProgress}
              className="flex-1 px-3 py-2 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onExitAdventure}
              className="flex-1 px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer"
            >
              Free Roam
            </button>
          </div>
        </div>
      )}
    </>
  );
}

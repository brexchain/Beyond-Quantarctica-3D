/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  Compass,
  Crown,
  Flag,
  Gamepad2,
  MapPin,
  Plane,
  RefreshCw,
  Sparkles,
  Truck,
} from 'lucide-react';

interface LoadingSplashProps {
  visible: boolean;
  progress: number;
  stage: string;
}

const EXPEDITION_TIPS = [
  'Collect gold coins and gems across Deception Island and the South Shetland stations to upgrade your lasers, shields, and rainbow missiles.',
  'Fly the Twin Otter for agile island-hopping and sky battles, or switch to the Snowcat to roll across volcanic beaches and ice ridges.',
  'Click any research station flag label to inspect its country, altitude, founding year, live weather, and scientific mission.',
  'Look for glowing Rift Portals to flip the entire world disk upside down and explore the North-Polar AE Plane with real Sun and Moon orbits.',
  'Switch between Chase, Orbit, FPV Cockpit, and Overview cameras anytime from the top vehicle bar.',
  'Watch out for penguins! The Antarctic Treaty protects wildlife colonies—give them plenty of breathing room.',
];

export function LoadingSplash({ visible, progress, stage }: LoadingSplashProps) {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % EXPEDITION_TIPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [visible]);

  const clamped = Math.max(4, Math.min(100, Math.round(progress)));

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-[#040914] p-4 transition-opacity duration-300 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
    >
      {/* Subtle radial horizon glow without backdrop-blur */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 28%, rgba(56, 189, 248, 0.16), rgba(4, 9, 20, 0.96) 62%)',
        }}
      />

      <div className="relative w-full max-w-[680px] rounded-2xl border border-slate-700/80 bg-[#081224]/95 shadow-2xl p-5 sm:p-7 text-slate-100">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/90">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              Crown of the Two Skies
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
              Antarctica &amp; Outer Realms 3D
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Starting at Deception Island · Drake Passage &amp; South Shetland Islands
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-sky-300 bg-sky-500/10 border border-sky-400/30 rounded-lg px-3 py-1.5">
            <Compass className="w-4 h-4 shrink-0" />
            <span>{clamped}%</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
            <span className="text-slate-200">{stage}</span>
            <span className="text-slate-400">{clamped < 100 ? 'Loading terrain…' : 'Ready!'}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden border border-slate-700/70">
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${clamped}%`,
                background:
                  'linear-gradient(90deg, #38bdf8 0%, #34d399 52%, #fbbf24 100%)',
              }}
            />
          </div>
        </div>

        {/* Goal & Controls Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Mission Goal */}
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/6 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              Your Quest
            </div>
            <p className="text-xs text-slate-200 leading-relaxed mt-1.5">
              Restore the shattered <span className="text-amber-200 font-semibold">Rainbow Crown</span> across both sides of the world!
            </p>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
                Gather gold coins, gems &amp; Rainbow Shards
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-300 shrink-0" />
                Defend the skies with lasers &amp; rainbow missiles
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                Flip through Rift Portals to explore the AE plane
              </li>
            </ul>
          </div>

          {/* Controls */}
          <div className="rounded-xl border border-sky-400/25 bg-sky-500/6 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <Gamepad2 className="w-3.5 h-3.5" />
              How to Move &amp; Play
            </div>
            <div className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Fly / Drive</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] text-white">
                  W A S D / Arrows
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Climb / Dive (Twin Otter)</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] text-white">
                  E / Q
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Turbo Boost</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] text-white">
                  Shift
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Laser / Rainbow Missiles</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] text-white">
                  Space / M
                </kbd>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Chips Row */}
        <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] text-slate-300">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 px-2.5 py-1.5">
            <Plane className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span className="truncate">Twin Otter</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 px-2.5 py-1.5">
            <Truck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">Snowcat</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 px-2.5 py-1.5">
            <Flag className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="truncate">Station Research</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 px-2.5 py-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span className="truncate">Dual-Sided Disk</span>
          </div>
        </div>

        {/* Rotating Tip */}
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-700/60 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-300">
          <MapPin className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
          <p className="leading-snug">
            <span className="font-semibold text-cyan-200 mr-1">Tip:</span>
            {EXPEDITION_TIPS[tipIndex]}
          </p>
        </div>
      </div>
    </div>
  );
}

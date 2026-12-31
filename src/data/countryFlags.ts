/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { StationInfo } from '../types';

export interface CountryVisual {
  flag: string;
  code: string;
  primaryHex: number;
  secondaryHex: number;
  cssPrimary: string;
}

export const COUNTRY_VISUALS: Record<string, CountryVisual> = {
  Argentina: { flag: '🇦🇷', code: 'AR', primaryHex: 0x74acdf, secondaryHex: 0xf6b40e, cssPrimary: '#74acdf' },
  Australia: { flag: '🇦🇺', code: 'AU', primaryHex: 0x1d4ed8, secondaryHex: 0xef4444, cssPrimary: '#3b82f6' },
  Belgium: { flag: '🇧🇪', code: 'BE', primaryHex: 0xfacc15, secondaryHex: 0xef4444, cssPrimary: '#facc15' },
  Brazil: { flag: '🇧🇷', code: 'BR', primaryHex: 0x22c55e, secondaryHex: 0xfacc15, cssPrimary: '#22c55e' },
  Bulgaria: { flag: '🇧🇬', code: 'BG', primaryHex: 0x22c55e, secondaryHex: 0xef4444, cssPrimary: '#4ade80' },
  Chile: { flag: '🇨🇱', code: 'CL', primaryHex: 0xdc2626, secondaryHex: 0x2563eb, cssPrimary: '#f87171' },
  China: { flag: '🇨🇳', code: 'CN', primaryHex: 0xef4444, secondaryHex: 0xfbbf24, cssPrimary: '#ef4444' },
  Czechia: { flag: '🇨🇿', code: 'CZ', primaryHex: 0x2563eb, secondaryHex: 0xdc2626, cssPrimary: '#60a5fa' },
  Finland: { flag: '🇫🇮', code: 'FI', primaryHex: 0x1d4ed8, secondaryHex: 0xf8fafc, cssPrimary: '#60a5fa' },
  France: { flag: '🇫🇷', code: 'FR', primaryHex: 0x2563eb, secondaryHex: 0xef4444, cssPrimary: '#60a5fa' },
  'France / Italy': { flag: '🇫🇷🇮🇹', code: 'FR/IT', primaryHex: 0x2563eb, secondaryHex: 0x22c55e, cssPrimary: '#38bdf8' },
  Germany: { flag: '🇩🇪', code: 'DE', primaryHex: 0xfbbf24, secondaryHex: 0xdc2626, cssPrimary: '#fbbf24' },
  India: { flag: '🇮🇳', code: 'IN', primaryHex: 0xf97316, secondaryHex: 0x22c55e, cssPrimary: '#fb923c' },
  Italy: { flag: '🇮🇹', code: 'IT', primaryHex: 0x16a34a, secondaryHex: 0xef4444, cssPrimary: '#4ade80' },
  Japan: { flag: '🇯🇵', code: 'JP', primaryHex: 0xef4444, secondaryHex: 0xf8fafc, cssPrimary: '#f87171' },
  'New Zealand': { flag: '🇳🇿', code: 'NZ', primaryHex: 0x1e40af, secondaryHex: 0xef4444, cssPrimary: '#60a5fa' },
  Norway: { flag: '🇳🇴', code: 'NO', primaryHex: 0xdc2626, secondaryHex: 0x1d4ed8, cssPrimary: '#f87171' },
  Peru: { flag: '🇵🇪', code: 'PE', primaryHex: 0xef4444, secondaryHex: 0xf8fafc, cssPrimary: '#f87171' },
  Poland: { flag: '🇵🇱', code: 'PL', primaryHex: 0xef4444, secondaryHex: 0xf1f5f9, cssPrimary: '#f87171' },
  'Private / ALE': { flag: '🧭', code: 'ALE', primaryHex: 0xf59e0b, secondaryHex: 0x38bdf8, cssPrimary: '#fbbf24' },
  Romania: { flag: '🇷🇴', code: 'RO', primaryHex: 0xfacc15, secondaryHex: 0x2563eb, cssPrimary: '#facc15' },
  Russia: { flag: '🇷🇺', code: 'RU', primaryHex: 0x2563eb, secondaryHex: 0xef4444, cssPrimary: '#60a5fa' },
  'South Africa': { flag: '🇿🇦', code: 'ZA', primaryHex: 0x16a34a, secondaryHex: 0xfacc15, cssPrimary: '#4ade80' },
  'South Korea': { flag: '🇰🇷', code: 'KR', primaryHex: 0x38bdf8, secondaryHex: 0xef4444, cssPrimary: '#38bdf8' },
  Spain: { flag: '🇪🇸', code: 'ES', primaryHex: 0xfacc15, secondaryHex: 0xdc2626, cssPrimary: '#facc15' },
  Sweden: { flag: '🇸🇪', code: 'SE', primaryHex: 0x2563eb, secondaryHex: 0xfacc15, cssPrimary: '#60a5fa' },
  UK: { flag: '🇬🇧', code: 'UK', primaryHex: 0x2563eb, secondaryHex: 0xef4444, cssPrimary: '#60a5fa' },
  Ukraine: { flag: '🇺🇦', code: 'UA', primaryHex: 0x2563eb, secondaryHex: 0xfacc15, cssPrimary: '#60a5fa' },
  Uruguay: { flag: '🇺🇾', code: 'UY', primaryHex: 0x38bdf8, secondaryHex: 0xfacc15, cssPrimary: '#38bdf8' },
  USA: { flag: '🇺🇸', code: 'US', primaryHex: 0x3b82f6, secondaryHex: 0xef4444, cssPrimary: '#60a5fa' },
};

const FALLBACK_COUNTRY: CountryVisual = {
  flag: '🏳️',
  code: 'ANT',
  primaryHex: 0xf59e0b,
  secondaryHex: 0x38bdf8,
  cssPrimary: '#fbbf24',
};

export function getCountryVisual(country: string): CountryVisual {
  return COUNTRY_VISUALS[country] ?? FALLBACK_COUNTRY;
}

/**
 * Infers concise research discipline tags & a clear purpose summary from station metadata.
 */
export function getStationResearchProfile(st: StationInfo): {
  disciplines: string[];
  purpose: string;
} {
  const n = st.notes.toLowerCase();
  const disciplines: string[] = [];

  if (n.includes('volcan')) disciplines.push('Volcanology');
  if (n.includes('ice-cor') || n.includes('ice cor') || n.includes('dome') || n.includes('climate'))
    disciplines.push('Ice Cores & Paleoclimate');
  if (n.includes('ocean') || n.includes('marine') || n.includes('sea'))
    disciplines.push('Oceanography');
  if (n.includes('bio') || n.includes('penguin') || n.includes('seal') || n.includes('ecolog'))
    disciplines.push('Polar Biology');
  if (n.includes('meteor') || n.includes('weather') || n.includes('atmospher') || n.includes('ozone'))
    disciplines.push('Atmosphere & Weather');
  if (n.includes('glaci')) disciplines.push('Glaciology');
  if (n.includes('geomag') || n.includes('aurora') || n.includes('magnet') || n.includes('space'))
    disciplines.push('Magnetosphere & Space');
  if (n.includes('airfield') || n.includes('runway') || n.includes('logistics') || n.includes('hub') || n.includes('skiway') || n.includes('aviation'))
    disciplines.push('Aviation & Logistics');
  if (n.includes('astro') || n.includes('neutrino') || n.includes('telescope'))
    disciplines.push('Astrophysics');
  if (n.includes('permafrost') || n.includes('geolog') || n.includes('deglaciation'))
    disciplines.push('Geology & Permafrost');

  if (disciplines.length === 0) {
    disciplines.push(
      st.type === 'Camp' ? 'Field Logistics' : st.type === 'Seasonal' ? 'Summer Field Science' : 'Multi-Disciplinary Science'
    );
  }

  const roleDesc =
    st.type === 'Camp'
      ? `Serves as a ${st.country} field camp and traverse/aviation support station operating at ${st.elevationM.toLocaleString()} m elevation.`
      : st.type === 'Seasonal'
        ? `Operated during the Antarctic summer by ${st.country} (founded ${st.established}) for targeted fieldwork at ${st.elevationM.toLocaleString()} m elevation.`
        : `Permanent year-round ${st.country} research observatory (founded ${st.established}) maintaining continuous polar monitoring at ${st.elevationM.toLocaleString()} m elevation.`;

  return {
    disciplines: disciplines.slice(0, 4),
    purpose: roleDesc,
  };
}

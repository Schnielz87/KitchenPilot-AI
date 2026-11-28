import type { WizardStep } from '@kitchenpilot/core';
import { go } from '../router';
import { goStep, useStore } from '../lib/store';

export const STEPS: [WizardStep, string, string][] = [
  ['room', '1 Raum', '/raum'], ['measures', '2 Maße prüfen', '/raum?tab=pruefen'], ['wishes', '3 Wünsche & Budget', '/wuensche'], ['variants', '4 Varianten', '/planung'],
  ['check', '5 Prüfung', '/pruefung'], ['offers', '6 Angebote', '/angebote'], ['costs', '7 Kosten', '/kosten'], ['export', '8 Export', '/export'],
];

/** Geführter Ablauf: jederzeit zurückspringen, Fortschritt bleibt erhalten. */
export function StepBar({ current }: { current: WizardStep }) {
  const visited = useStore((s) => s.current?.steps.visited ?? []);
  return <nav className="steps" aria-label="Planungsschritte">
    {STEPS.map(([k, l, path]) => <button key={k} className={`step ${k === current ? 'current' : visited.includes(k) ? 'done' : ''}`} onClick={() => { goStep(k); go(path); }}>{l}</button>)}
  </nav>;
}

export function useStepMark(step: WizardStep) {
  const cur = useStore((s) => s.current?.steps.current);
  if (cur !== step) queueMicrotask(() => goStep(step));
}

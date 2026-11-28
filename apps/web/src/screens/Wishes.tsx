import { useState } from 'react';
import { euroToCents, newId, recommendedWorktopHeight, type ApplianceCategory, type BrandWish, type StyleId, type Wishes } from '@kitchenpilot/core';
import { StepBar } from '../components/Steps';
import { toast, update, useStore } from '../lib/store';
import { aiTurn } from '../lib/ai';
import { blobToBase64, resizeJpeg } from '../lib/image';

export const STYLES: [StyleId, string][] = [['modern', 'Modern'], ['minimal', 'Minimalistisch'], ['scandi', 'Skandinavisch'], ['country', 'Landhaus'], ['industrial', 'Industrial'], ['mediterranean', 'Mediterran'], ['classic', 'Klassisch'], ['luxury', 'Luxus'], ['natural-wood', 'Naturholz'], ['handleless', 'Grifflos']];
export const APPLIANCES: [ApplianceCategory, string][] = [['sink', 'Spüle'], ['dishwasher', 'Geschirrspüler'], ['cooktop', 'Kochfeld'], ['oven', 'Backofen'], ['fridge', 'Kühlschrank'], ['freezer', 'Gefrierschrank'], ['hood', 'Dunstabzug'], ['microwave', 'Mikrowelle'], ['coffee', 'Kaffeevollautomat'], ['steamer', 'Dampfgarer']];
const BRANDS = ['Miele', 'Siemens', 'Bosch', 'AEG', 'Neff', 'Samsung', 'LG', 'Beko', 'Bauknecht', 'Liebherr', 'Blanco', 'Franke', 'Grohe', 'Hansgrohe'];

const setW = (label: string, patch: Partial<Wishes>) => update(label, (p) => ({ ...p, wishes: { ...p.wishes, ...patch } }));

export function WishesScreen() {
  const p = useStore((s) => s.current)!;
  const w = p.wishes;
  const [bw, setBw] = useState<BrandWish>({ category: 'oven', brand: 'Miele', strength: 'must' });
  const [busy, setBusy] = useState(false);
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const analyzeStyle = async (files: FileList | null) => {
    const f = files?.[0]; if (!f) return;
    setBusy(true);
    try {
      const blob = await resizeJpeg(f, 1200);
      const r = await aiTurn({ system: 'Du bist Innenarchitekt. Antworte nur mit JSON.', task: 'vision', messages: [{ role: 'user', images: [{ mime: 'image/jpeg', base64: await blobToBase64(blob) }],
        content: `Analysiere den Stil dieser Küche. JSON: {"styles":[aus ${STYLES.map((s) => s[0]).join('|')}],"colors":["..."],"materials":["..."],"worktop":"...","handles":"...","notes":"..."}` }] }, 'style-analysis', true);
      const j = JSON.parse(r.text.replace(/^[^{]*/, '').replace(/[^}]*$/, ''));
      const styles = (j.styles ?? []).filter((s: string) => STYLES.some(([k]) => k === s));
      setW('Stil aus Bild übernehmen', { styles: [...new Set([...w.styles, ...styles])], colors: [...new Set([...w.colors, ...(j.colors ?? []).slice(0, 4)])], materials: [...new Set([...w.materials, ...(j.materials ?? []).slice(0, 4)])] });
      toast('Stilmerkmale übernommen – bitte prüfen und ggf. anpassen.', 'ok');
    } catch (e) { toast(`Stilanalyse nicht möglich: ${(e as Error).message}`, 'error'); }
    setBusy(false);
  };

  return <>
    <div className="topbar"><h1>Wünsche & Budget</h1></div>
    <StepBar current="wishes" />
    <div className="grid-2">
      <div className="card">
        <h2>Budget</h2>
        <div className="inline-fields">
          <div className="field"><label>Maximales Gesamtbudget (€, brutto)</label>
            <input inputMode="numeric" defaultValue={p.budget.maxTotalCents === null ? '' : p.budget.maxTotalCents / 100} placeholder="z. B. 10000" onBlur={(e) => { const v = Number(e.target.value.replace(/\./g, '').replace(',', '.')); update('Budget', (x) => ({ ...x, budget: { ...x.budget, maxTotalCents: e.target.value.trim() === '' ? null : Number.isFinite(v) && v > 0 ? euroToCents(v) : x.budget.maxTotalCents } })); }} /></div>
          <div className="field"><label>Reserve für Unvorhergesehenes (%)</label>
            <input type="number" min={0} max={50} value={p.budget.reservePercent} onChange={(e) => update('Reserve', (x) => ({ ...x, budget: { ...x.budget, reservePercent: Math.max(0, Math.min(50, Number(e.target.value))) } }))} /></div>
        </div>
        <label className="check"><input type="checkbox" checked={p.budget.includesServices} onChange={(e) => update('Budgetumfang', (x) => ({ ...x, budget: { ...x.budget, includesServices: e.target.checked } }))} />Budget gilt inklusive Lieferung, Montage und Anschluss</label>
        <h2 style={{ marginTop: 18 }}>Haushalt & Ergonomie</h2>
        <div className="inline-fields">
          <div className="field"><label>Personen im Haushalt</label><input type="number" min={1} max={20} value={w.householdSize ?? ''} onChange={(e) => setW('Haushalt', { householdSize: e.target.value ? Number(e.target.value) : undefined })} /></div>
          <div className="field"><label>Körpergröße Hauptnutzer (cm)</label><input type="number" min={120} max={220} value={w.bodyHeightCm ?? ''} onChange={(e) => setW('Körpergröße', { bodyHeightCm: e.target.value ? Number(e.target.value) : undefined })} />
            <small>Empfohlene Arbeitshöhe: {recommendedWorktopHeight(w.bodyHeightCm)} mm</small></div>
          <div className="field"><label>Sitzplätze in der Küche</label><input type="number" min={0} max={12} value={w.seating ?? ''} onChange={(e) => setW('Sitzplätze', { seating: e.target.value ? Number(e.target.value) : undefined })} /></div>
          <div className="field"><label>Stauraumbedarf</label><select value={w.storageNeed ?? 'normal'} onChange={(e) => setW('Stauraum', { storageNeed: e.target.value as Wishes['storageNeed'] })}><option value="low">gering</option><option value="normal">normal</option><option value="high">hoch</option></select></div>
          <div className="field"><label>Arbeitsflächenbedarf</label><select value={w.worktopNeed ?? 'normal'} onChange={(e) => setW('Arbeitsfläche', { worktopNeed: e.target.value as Wishes['worktopNeed'] })}><option value="low">gering</option><option value="normal">normal</option><option value="high">hoch</option></select></div>
          <div className="field"><label>Postleitzahl (Lieferung)</label><input inputMode="numeric" maxLength={5} value={w.postalCode ?? ''} onChange={(e) => setW('PLZ', { postalCode: e.target.value.replace(/\D/g, '').slice(0, 5) || undefined })} /></div>
          <div className="field"><label>Bevorzugte Küchenform</label><select value={w.layoutPreference ?? ''} onChange={(e) => setW('Küchenform', { layoutPreference: (e.target.value || undefined) as Wishes['layoutPreference'] })}><option value="">automatisch</option><option value="single">einzeilig</option><option value="galley">zweizeilig</option><option value="L">L-Form</option><option value="U">U-Form</option><option value="island">mit Insel</option></select></div>
        </div>
        <div className="row">{([['accessibility', 'Barrierefrei'], ['familyFriendly', 'Familienfreundlich'], ['easyCare', 'Pflegeleicht'], ['reuseExisting', 'Vorhandene Geräte weiterverwenden'], ['sustainability', 'Nachhaltig'], ['energyEfficiency', 'Energieeffizient'], ['deliveryAndAssembly', 'Lieferung & Montage gewünscht']] as const).map(([k, l]) =>
          <label key={k} className="check"><input type="checkbox" checked={!!w[k]} onChange={(e) => setW(l, { [k]: e.target.checked })} />{l}</label>)}</div>
        <div className="field" style={{ marginTop: 10 }}><label>Kochgewohnheiten / weitere Wünsche</label><textarea value={w.freeText ?? ''} onChange={(e) => setW('Freitext', { freeText: e.target.value })} placeholder="z. B. Wir kochen täglich frisch, backen oft, brauchen Platz für die Küchenmaschine." /></div>
      </div>
      <div className="card">
        <h2>Stil</h2>
        <div className="row">{STYLES.map(([k, l]) => <button key={k} className={`btn small ${w.styles.includes(k) ? 'primary' : ''}`} onClick={() => setW('Stil', { styles: toggle(w.styles, k) })}>{l}</button>)}</div>
        <label className="btn" style={{ margin: '10px 0' }}>{busy ? 'Analysiere …' : 'Lieblingsküche als Bild hochladen (KI-Stilanalyse)'}<input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { void analyzeStyle(e.target.files); e.target.value = ''; }} /></label>
        <TagInput label="Bevorzugte Farben" values={w.colors} onChange={(v) => setW('Farben', { colors: v })} placeholder="z. B. Anthrazit matt" />
        <TagInput label="Materialien" values={w.materials} onChange={(v) => setW('Materialien', { materials: v })} placeholder="z. B. Holzarbeitsplatte" />
        <h2 style={{ marginTop: 18 }}>Elektrogeräte & Ausstattung</h2>
        <div className="row">{APPLIANCES.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={w.appliances.includes(k)} onChange={() => setW('Geräte', { appliances: toggle(w.appliances, k) })} />{l}</label>)}</div>
        {!w.appliances.length && <p className="help">Ohne Auswahl plant KitchenPilot Spüle, Geschirrspüler, Kochfeld, Backofen, Kühlschrank und Dunstabzug.</p>}
        <h3 style={{ marginTop: 14 }}>Markenwünsche</h3>
        <p className="help"><b>Verbindlich</b> = wird nie automatisch ausgetauscht; Angebote ohne diese Marke werden ausgeschlossen. <b>Präferenz</b> = fließt in die Bewertung ein.</p>
        {w.brandWishes.map((b, i) => <div key={i} className="row" style={{ marginBottom: 6 }}><span className={`chip ${b.strength === 'must' ? 'bad' : 'info'}`}>{b.strength === 'must' ? 'verbindlich' : 'Präferenz'}</span>{APPLIANCES.find((a) => a[0] === b.category)?.[1]}: <b>{b.brand}</b>
          <button className="btn small danger" onClick={() => setW('Markenwunsch entfernen', { brandWishes: w.brandWishes.filter((_, j) => j !== i) })}>×</button></div>)}
        <div className="row">
          <select value={bw.category} onChange={(e) => setBw({ ...bw, category: e.target.value as ApplianceCategory })} style={{ maxWidth: 170 }}>{APPLIANCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input list="brands" value={bw.brand} onChange={(e) => setBw({ ...bw, brand: e.target.value })} style={{ maxWidth: 150 }} /><datalist id="brands">{BRANDS.map((b) => <option key={b} value={b} />)}</datalist>
          <select value={bw.strength} onChange={(e) => setBw({ ...bw, strength: e.target.value as BrandWish['strength'] })} style={{ maxWidth: 140 }}><option value="must">verbindlich</option><option value="prefer">Präferenz</option></select>
          <button className="btn" onClick={() => { if (!bw.brand.trim()) return; setW('Markenwunsch', { brandWishes: [...w.brandWishes.filter((x) => x.category !== bw.category), { ...bw, brand: bw.brand.trim() }] }); }}>Hinzufügen</button>
        </div>
        <h2 style={{ marginTop: 18 }}>Kitchen DNA</h2>
        <p className="help">Ihr persönliches Küchenprofil fasst alle Angaben zusammen und wird bei Planungsvorschlägen berücksichtigt. Sie können es jederzeit einsehen, ändern oder löschen.</p>
        <details><summary>Profil anzeigen</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: '.8rem' }}>{JSON.stringify(w, null, 2)}</pre></details>
        <button className="btn danger small" style={{ marginTop: 8 }} onClick={() => { if (confirm('Kitchen DNA (alle Wünsche) löschen?')) setW('Kitchen DNA gelöscht', { styles: [], colors: [], materials: [], appliances: [], brandWishes: [], householdSize: undefined, bodyHeightCm: undefined, freeText: undefined }); }}>Kitchen DNA löschen</button>
      </div>
    </div>
  </>;
}

function TagInput({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [t, setT] = useState('');
  const add = () => { const v = t.trim(); if (v && !values.includes(v)) onChange([...values, v]); setT(''); };
  return <div className="field"><label>{label}</label>
    <div className="row" style={{ marginBottom: 6 }}>{values.map((v) => <span key={v} className="chip">{v}<button className="btn ghost small" style={{ minHeight: 0, padding: 0 }} aria-label={`${v} entfernen`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button></span>)}</div>
    <div className="row"><input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={placeholder} style={{ maxWidth: 260 }} /><button className="btn small" onClick={add}>＋</button></div>
  </div>;
}

export { newId };

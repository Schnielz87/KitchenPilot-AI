// Erzeugt MASTER-ROADMAP.md und MASTER-TODO.md aus docs/roadmap.json (Einzige Quelle der Wahrheit).
import { readFileSync, writeFileSync } from 'node:fs';
const r = JSON.parse(readFileSync('docs/roadmap.json', 'utf8'));
const n = (x) => `#${String(x).padStart(3, '0')}`;
const counts = {};
for (const i of r.items) counts[i.status] = (counts[i.status] ?? 0) + 1;
let md = `# MASTER-ROADMAP – KitchenPilot AI\n\n> Erzeugt aus \`docs/roadmap.json\` (\`npm run docs:roadmap\`). Statuskategorien: Offen, Geplant, In Bearbeitung, Implementiert, Teilweise getestet, Erfolgreich getestet, Abgenommen, Blockiert, Optional.\n> „Abgenommen“ vergibt ausschließlich der Auftraggeber.\n\n**Stand:** ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ')} (gesamt ${r.items.length})\n\n## Übersicht\n\n| Nr. | Titel | Phase | Status |\n|---|---|---|---|\n`;
for (const i of r.items) md += `| ${n(i.nr)} | ${i.title} | ${i.phase} ${r.phases[i.phase]} | ${i.status} |\n`;
for (const [ph, name] of Object.entries(r.phases)) {
  md += `\n## Phase ${ph}: ${name}\n`;
  for (const i of r.items.filter((x) => String(x.phase) === ph)) {
    md += `\n### Master ${n(i.nr)}: ${i.title}\n\n- **Status:** ${i.status}\n- **Zielsetzung:** ${i.goal}\n- **Beschreibung:** ${i.description}\n- **Abhängigkeiten:** ${i.depends.length ? i.depends.map(n).join(', ') : '–'}\n- **Benötigte Ressourcen:** ${i.resources}\n- **Externe Schnittstellen:** ${i.external}\n- **Technische Risiken:** ${i.risks}\n- **Kostenauswirkungen:** ${i.cost}\n- **Geschätzter Aufwand:** ${i.effort}\n- **Abnahmekriterien:** ${i.acceptance}\n- **Testanforderungen:** ${i.tests}\n- **Aktueller Stand:** ${i.state}\n`;
  }
}
writeFileSync('MASTER-ROADMAP.md', md);
const order = ['In Bearbeitung', 'Blockiert', 'Offen', 'Geplant', 'Implementiert', 'Teilweise getestet', 'Optional'];
let todo = `# MASTER-TODO – KitchenPilot AI\n\n> Erzeugt aus \`docs/roadmap.json\`. Erledigt = „Erfolgreich getestet“ (Abnahme durch Auftraggeber steht aus).\n`;
for (const st of order) {
  const l = r.items.filter((i) => i.status === st);
  if (!l.length) continue;
  todo += `\n## ${st} (${l.length})\n\n`;
  for (const i of l) todo += `- [ ] **${n(i.nr)} ${i.title}** – ${i.state}. Abnahme: ${i.acceptance}\n`;
}
todo += `\n## Erfolgreich getestet (${counts['Erfolgreich getestet'] ?? 0})\n\n` + r.items.filter((i) => i.status === 'Erfolgreich getestet').map((i) => `- [x] ${n(i.nr)} ${i.title}`).join('\n') + '\n';
writeFileSync('MASTER-TODO.md', todo);
console.log('Roadmap und TODO erzeugt:', counts);

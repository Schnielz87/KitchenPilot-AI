import { describe, expect, it } from 'vitest';
import { answer, createProject, nextQuestion, parsePhotoSurvey, photoSurveyPrompt, progress } from '../src';

const AI_TEXT = `Hier das Ergebnis:
{"walls":{"A":358,"B":"301","C":null,"D":null},"heightCm":252,
 "door":{"wall":"d","offsetCm":40,"widthCm":88,"inward":true},
 "windows":[{"wall":"C","offsetCm":120,"widthCm":118,"sillCm":95},{"wall":"X","offsetCm":1}],
 "water":{"wall":"A","offsetCm":150},"stove":null,"radiator":"none","notes":["Herdanschluss nicht sichtbar"]}`;

describe('Raumerfassung per Fotos', () => {
  it('liest die KI-Antwort robust und verwirft Unplausibles', () => {
    const s = parsePhotoSurvey(AI_TEXT);
    expect(s.walls).toEqual({ A: 358, B: 301, C: null, D: null });
    expect(s.door).toMatchObject({ wall: 'D', offsetCm: 40, widthCm: 88 });
    expect(s.windows).toHaveLength(1);
    expect(s.stove).toBeNull();
    expect(() => parsePhotoSurvey('keine Ahnung')).toThrow();
    expect(photoSurveyPrompt(['A', 'B'], { A: 360 })).toContain('Wand A = 360 cm');
  });

  it('füllt die Raumfragen als Schätzung vor, Referenzmaß bleibt bestätigt, nur Fehlendes wird gefragt', () => {
    let p = createProject('Foto');
    p = answer(p, 'room.shape', 'rect');
    expect(nextQuestion(p)?.id).toBe('room.method');
    p = answer(p, 'room.method', 'photos');
    expect(nextQuestion(p)?.id).toBe('room.photos');
    p = answer(p, 'room.photos', { survey: parsePhotoSurvey(AI_TEXT), reference: { A: 360 }, photographed: ['A', 'B', 'C', 'D'] });
    const wall = (id: string) => p.room.walls.find((w) => w.id === id)!.lengthMm;
    expect(wall('w1')).toMatchObject({ valueMm: 3600, status: 'confirmed' });
    expect(wall('w2')).toMatchObject({ valueMm: 3010, status: 'estimated', method: 'ai-estimate', confirmed: false });
    const door = p.room.openings.find((o) => o.id === 'ia-door')!;
    expect(door.wallId).toBe('w4');
    expect(door.offsetMm.status).toBe('estimated');
    expect(p.room.obstacles.some((o) => o.id === 'ia-radiator')).toBe(false);
    expect(p.interview?.fromPhotos).toEqual(expect.arrayContaining(['room.walls', 'room.height', 'room.door', 'room.window', 'room.window2', 'room.water', 'room.radiator']));
    // als Nächstes: Prüfseite, dann nur noch der Herdanschluss
    expect(nextQuestion(p)?.id).toBe('room.photoCheck');
    p = answer(p, 'room.photoCheck', 'ok');
    expect(nextQuestion(p)?.id).toBe('room.stove');
    // Korrektur einer Schätzung → bestätigt, nicht mehr „aus Fotos“
    p = answer(p, 'room.door', { wall: 'w4', offset: 45, width: 90, inward: true });
    expect(p.room.openings.find((o) => o.id === 'ia-door')!.offsetMm.status).toBe('confirmed');
    expect(p.interview?.fromPhotos).not.toContain('room.door');
    expect(p.interview?.method).toBe('photos');
    expect(progress(p).done).toBeGreaterThan(8);
  });

  it('„doch selbst eintragen“ führt zu den normalen Fragen', () => {
    let p = answer(answer(createProject('x'), 'room.shape', 'rect'), 'room.method', 'photos');
    p = answer(p, 'room.photos', null);
    expect(p.interview?.method).toBe('manual');
    expect(nextQuestion(p)?.id).toBe('room.walls');
  });
});

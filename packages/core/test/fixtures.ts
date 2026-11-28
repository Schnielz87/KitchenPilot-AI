import { manualMeasure, detectedMeasure, type Measurement } from '../src/measure';
import type { Project, Room } from '../src/model';
import { createProject, rectangularRoom } from '../src/project';

export const M = (v: number) => manualMeasure(v, { at: '2026-11-01T10:00:00.000Z' });

/** 3,6 m × 3,0 m Küche, 2,5 m hoch, Fenster auf Wand C, Tür auf Wand D, Anschlüsse auf Wand A. Alle Maße bestätigt. */
export function confirmedRoom(): Room {
  const room = rectangularRoom(M(3600), M(3000), M(2500));
  room.openings.push(
    { id: 'win1', kind: 'window', wallId: 'w3', offsetMm: M(1200), widthMm: M(1200), heightMm: M(1300), sillMm: M(1000) },
    { id: 'door1', kind: 'door', wallId: 'w4', offsetMm: M(1800), widthMm: M(900), heightMm: M(2000), sillMm: M(0), swingInward: true, hinge: 'left' },
  );
  room.connections.push(
    { id: 'c1', kind: 'water', wallId: 'w1', offsetMm: M(1500), heightMm: M(500), visibility: 'visible' },
    { id: 'c2', kind: 'drain', wallId: 'w1', offsetMm: M(1600), heightMm: M(450), visibility: 'visible' },
    { id: 'c3', kind: 'stove', wallId: 'w1', offsetMm: M(2800), heightMm: M(600), visibility: 'visible' },
  );
  return room;
}

export function project(room: Room = confirmedRoom()): Project {
  const p = createProject('Testküche', room);
  p.wishes.appliances = ['sink', 'dishwasher', 'cooktop', 'oven', 'fridge', 'hood'];
  return p;
}

export function estimated(v: number): Measurement {
  return detectedMeasure(v, 'ai-estimate', { uncertaintyMm: 150, at: '2026-11-01T10:00:00.000Z' });
}

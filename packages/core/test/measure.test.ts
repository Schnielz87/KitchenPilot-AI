import { describe, expect, it } from 'vitest';
import { confirmMeasure, detectedMeasure, isOrderReady, measureWithReference } from '../src';

describe('Referenzmessung & Maßstatus', () => {
  it('Referenz in gleicher Ebene ergibt gelbe Schätzung mit Unsicherheit', () => {
    const m = measureWithReference({ referenceRealMm: 297, referencePixels: 300, targetPixels: 1200, samePlane: true, perspectiveCorrected: false });
    expect(m.valueMm).toBe(1188);
    expect(m.status).toBe('estimated');
    expect(m.uncertaintyMm).toBeGreaterThan(20);
    expect(isOrderReady(m)).toBe(false);
  });
  it('andere Ebene oder zu großer Hebel → keine verwertbare Messung', () => {
    expect(measureWithReference({ referenceRealMm: 297, referencePixels: 300, targetPixels: 1200, samePlane: false, perspectiveCorrected: true }).valueMm).toBeNull();
    expect(measureWithReference({ referenceRealMm: 85.6, referencePixels: 50, targetPixels: 3000, samePlane: true, perspectiveCorrected: true }).status).toBe('unknown');
  });
  it('Sensorwert ohne Unsicherheit gilt als Schätzung; Bestätigung macht bestellrelevant', () => {
    expect(detectedMeasure(3000, 'ar').status).toBe('estimated');
    expect(detectedMeasure(3000, 'ar', { uncertaintyMm: 10 }).status).toBe('sensor');
    expect(isOrderReady(confirmMeasure(detectedMeasure(3000, 'ar', { uncertaintyMm: 10 }), 3004))).toBe(true);
  });
});

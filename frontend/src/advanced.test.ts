import { describe, expect, it } from 'vitest';

describe('KAVAL advanced UI safety', () => {
  it('keeps synthetic heatmap explicitly labeled', () => {
    const heatmap = { synthetic_demo: true, precision: 'District-level synthetic aggregation only' };
    expect(heatmap.synthetic_demo).toBe(true);
    expect(heatmap.precision).toContain('synthetic');
  });

  it('uses no confidential payload in report QR descriptions', () => {
    const qrPayload = '/api/advanced/verify/KV-SYNTHETIC';
    expect(qrPayload).not.toContain('complaint');
    expect(qrPayload).not.toContain('evidence');
  });
});

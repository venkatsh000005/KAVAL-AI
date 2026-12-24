# KAVAL AI Performance Report

**Date:** 2026-12-22

## Summary

Performance optimization completed without changing the existing UI layout or visual feature set. Authentication, RBAC, audit logging, PostgreSQL integration points, and the Ollama 9-agent pipeline were not weakened or replaced.

## Bundle Size Comparison

### Before optimization

- Primary JavaScript bundle: `827.36 kB`
- Primary JavaScript gzip: `235.33 kB`
- CSS: `39.08 kB`
- CSS gzip: `7.62 kB`
- Result: one oversized JavaScript chunk

### After optimization

- Total JavaScript asset size: `430,120 bytes` (`420.04 kB`)
- JavaScript files: `10`
- Initial application chunk: `12.79 kB`
- Largest route/library chunk: `327.55 kB` (`graph-vendor`)
- CSS asset size: `39,099 bytes` (`38.18 kB`)
- CSS files: `2`
- Build completed with no oversized-chunk warning

Compared with the pre-change JavaScript bundle:

- Raw JavaScript bundle reduction: `397,240 bytes` (`388.91 kB`), approximately `48%`
- The initial application chunk is `12.79 kB` instead of a `827.36 kB` monolithic bundle

## Completed Optimizations

### Route-based code splitting

- Converted application pages to `React.lazy` route/page modules.
- Added a shared loading fallback during route module loading.
- Heavy graph and chart functionality are no longer included in the initial application chunk.

### Heavy dependency optimization

- Removed unused Recharts dependency from the dashboard.
- Replaced Recharts dashboard visuals with lightweight native SVG bar and pie charts.
- Separated ReactFlow graph dependencies into a dedicated `graph-vendor` chunk.
- Separated Lucide icons into an icon vendor chunk.

### Relationship graph optimization

- Replaced repeated linear complaint lookup during graph construction with a `complaint_by_id` dictionary.
- Preserved graph nodes, edges, filters, evidence relationships, and summary counts.

### React render optimization

- Made application toast and navigation callbacks stable with `useCallback`.
- Memoized navigation item construction with `useMemo`.
- Kept all existing page props and route behavior unchanged.

### API request review

- Dashboard metrics and AI health remain parallelized.
- Report list and complaint scope lists remain parallelized.
- AI, indicator, evidence, graph, and report pages retain their existing route-level loading behavior.
- No authentication or authorization request was added or removed.

## Verification Results

### Backend regression tests

- Command: `python -m pytest -q tests/test_kaval_backend.py`
- Result: **7 passed, 0 failed**
- Duration: approximately `40.04 seconds`

### Frontend production build

- Command: `npm.cmd run build`
- Result: **Passed**
- Build duration: approximately `4.36 seconds`
- TypeScript compilation: Passed
- Vite build: Passed
- Oversized bundle warning: **None**

### Security and feature preservation

- Authentication and session handling unchanged.
- RBAC routes and role restrictions unchanged and re-tested.
- Audit logging unchanged and re-tested.
- No credentials or secrets were added to source.
- All 9 AI agents remain in the existing pipeline.
- Ollama model remains enforced as `qwen2.5:1.5b`.
- PostgreSQL records and migrations were not reset or modified.
- No deployment was performed.

## Remaining Issues

- The graph-specific vendor chunk remains the largest chunk at `327.55 kB`; it only loads on the relationship graph route.
- Live PostgreSQL connectivity and migration state remain environment-dependent and were not verified against a live credentialed database.
- Chart labels and legends can be enhanced later, but no UI redesign was performed.
- Large imported complaint datasets can still increase relationship graph rendering cost; graph pagination or server-side node limits would be a separate backend feature change.

## v0.3.0 Upgrade Measurements

- Frontend version: `0.3.0`
- Backend test suite: `8 passed, 0 failed`
- Frontend tests: `2 passed, 0 failed`
- Frontend production build: passed
- Total final JavaScript assets: `606,443 bytes`
- Total final CSS assets: `54,432 bytes`
- Largest JavaScript assets:
  - ReactFlow vendor: `327,567 bytes`
  - Leaflet vendor: `154,406 bytes`
  - Lucide vendor: `28,992 bytes`
  - Advanced feature page module: `16,208 bytes`
  - Initial application chunk: `15,242 bytes`
- Compared with the original monolithic build: approximately 48% lower raw JavaScript than `827.36 kB`, while adding advanced route modules and two mapping/chart-free heavy library chunks.
- PostgreSQL migration reached head `b3a1c9e7d42f`.

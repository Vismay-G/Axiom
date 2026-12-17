# AXIOM Agent & Release Guidelines

## Semantic Versioning Policy (`vMAJOR.MINOR.PATCH`)

All releases and GitHub deployments for **AXIOM** must strictly follow `vMAJOR.MINOR.PATCH` starting from **`v1.0.0`**:

- **MAJOR (`X.0.0`)** — Massive changes, architectural overhauls, or major new top-level modules (for example: Portfolio Optimization tab, Live Market News tab, or full Crypto Valuation Mode).
- **MINOR (`1.X.0`)** — Small-to-medium new features or backwards-compatible enhancements (for example: a new chart overlay, scorecard enhancement, or additional Excel export sheet).
- **PATCH (`1.0.X`)** — Small fixes, bug patches, copy tweaks, or minor UI polish.

## Required Release Workflow

For every release pushed to GitHub and deployed to production:

1. **Bump Version:** Update `"version"` in `package.json` (and the version badge in `src/components/LeftIconRail.tsx`).
2. **Update Changelog:** Prepend a dated section in `CHANGELOG.md` summarizing changes grouped by category.
3. **Verify Locally:** Run `npm test`, `npm run build`, and type-check all `api/*.ts` serverless routes.
4. **Commit & Push:** Commit cleanly to `main` (never commit `.env*` or `.db` files) and push to `origin`.
5. **Deploy:** Run `vercel --prod` and smoke-test the live deployment.
6. **Tag & Publish Release:**
   ```bash
   git tag -a vX.Y.Z -m "AXIOM vX.Y.Z — <short release summary>"
   git push origin vX.Y.Z
   gh release create vX.Y.Z --title "AXIOM vX.Y.Z" --notes "<notes from CHANGELOG.md>"
   ```

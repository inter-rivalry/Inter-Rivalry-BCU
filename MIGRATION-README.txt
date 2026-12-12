# NEMORIS College & Gym folder-entry migration

## Included
- `index.html`: updated main app. It reads `?nemoris_environment=college` or `?nemoris_environment=gym` after the existing Local profile/location/mobile setup completes.
- `college/index.html`: dedicated College entry URL.
- `gym/index.html`: dedicated Gym entry URL.

## Existing files
Keep the existing root `style.css` and `script.js` in place. The uploaded main `index.html` currently links `./style.css?v=3000` and contains its own large inline application script; it does not include `script.js` as a script tag. This migration intentionally does not alter or newly load `script.js`, because adding it could duplicate application functions and Supabase initialization.

## GitHub Pages URLs
- `https://YOUR-USERNAME.github.io/YOUR-REPO/college/`
- `https://YOUR-USERNAME.github.io/YOUR-REPO/gym/`

## Important scope
This is the safe first migration step: dedicated folder entry points with the current app logic preserved. College and Gym feature code has NOT yet been physically extracted into independent JS/CSS bundles. The existing app continues to own authentication, profile setup, Supabase access, membership checks, and feature behavior. No database tables or Supabase settings are changed.

## Deploy
1. Back up the current repository.
2. Replace root `index.html` with the included updated `index.html`.
3. Add the included `college/` and `gym/` folders at the repository root.
4. Keep root `style.css`, `script.js`, assets, manifest, service worker, and all other folders unchanged.
5. Test signed-out and signed-in visits to `/college/` and `/gym/`, plus the normal root URL.

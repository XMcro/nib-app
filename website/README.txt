nibprivacy.com website (redesign, Dec 20, 2026)

This folder is the full new site and its backup.
public/   the 8 pages, images, fonts, _headers and _redirects
wrangler.toml   the nib-website Worker settings (assets only, compatibility date 2026-09-24,
                nibprivacy.com and www.nibprivacy.com, same as the live Worker)

DEPLOY
1. Download this folder from Drive and unzip it.
2. In Terminal, cd into the unzipped folder (the one holding wrangler.toml).
3. Run:
   npx wrangler deploy

ROLL BACK (if anything looks wrong)
In the same folder, run:
   npx wrangler rollback 015aa0a7-8f5d-4277-89b9-f32a2cd24998
That puts back the previous site (version 39, deployed Dec 16).

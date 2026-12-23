nibprivacy.com website for Nib 1.20.0 (the live site from Dec 23, 2026)

This folder is the site of Dec 20, 2026 with its words brought up to Nib 1.20.0.
The design is the same. It went up on Dec 23, 2026, the day 1.20.0 was released.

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
   npx wrangler rollback
With no id, that puts back the version before this one (the Dec 20 site).

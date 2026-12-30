nibprivacy.com website for Nib 1.21.0 (the live site from Dec 25, 2026)

This folder is the site of Dec 23, 2026 with its pictures and words brought up to Nib 1.21.0.
The design is the same. It went up on Dec 25, 2026, the day 1.21.0 came out on iPhone and iPad.
The Yahoo Notepad page, its question in Help and sitemap.xml went up on Dec 29, 2026.
Later that day: the Evernote, Apple Notes, Google Keep, Obsidian and Notion pages, robots.txt,
new page titles, the moving import and sync pictures, and the footer line.

public/   the 14 pages, sitemap.xml, robots.txt, images, fonts, _headers and _redirects
wrangler.toml   the nib-website Worker settings (assets only, compatibility date 2026-09-24,
                nibprivacy.com and www.nibprivacy.com, same as the live Worker)

DEPLOY
1. In Terminal, cd into this folder (the one holding wrangler.toml).
2. Run:
   npx wrangler deploy

ROLL BACK (if anything looks wrong)
In the same folder, run:
   npx wrangler rollback
With no id, that puts back the version before this one (the site without the five import pages).

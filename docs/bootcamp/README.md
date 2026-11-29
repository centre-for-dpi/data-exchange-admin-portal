# Bootcamp intake page

`site/index.html` is the whole page: one file, no build, no server of its own. Entities fill it in, see their requirements and warnings, and send a response code. The operator view is the same page at `#operador`.

Design: `docs/superpowers/specs/2026-11-28-bootcamp-intake-design.md`. Plan: `docs/superpowers/plans/2026-11-28-bootcamp-intake.md`. Tests of its logic: `scripts/bootcamp-intake.test.mjs` (`npx vitest run scripts/bootcamp-intake.test.mjs`).

## Publish it on Netlify (free)

1. Create a free account at netlify.com (the quick drop without an account expires after an hour).
2. Team overview → **Add new project → Deploy manually**, and drag the **`site` folder** (not the file) onto it. You get an address like `https://<name>.netlify.app`; Site configuration → **Change site name** makes it readable.
3. Open the **Forms** tab. A form named `intake` should be listed. If it is not, Site configuration → **Forms → Enable form detection**, then deploy the folder again.
4. Forms → **Settings & notifications → Add notification → Email**, so each submission reaches you.
5. Test it: open the address, fill the page in with a made-up entity, press **Enviar**. The submission appears under Forms → `intake`. Delete the test one.

Free plan: 100 submissions a month, enough for 7 entities and many corrections.

## A live table in a Google Sheet (optional, recommended)

Set up `sheet/Code.gs` (steps in `sheet/README.md`) and put its address in `SHEET_URL` in `site/index.html`. Each entity's answer then appears as a row of your sheet, one per entity, without pasting codes. Netlify stays as the second channel.

## During the session

- Entities open the address, fill the page in and press **Enviar**. If it cannot send, they press **Copiar código** and hand you the code.
- You open `<address>#operador`, paste the codes (from Netlify's Forms tab, from email or from chat) and press **Agregar**. A second code from the same entity replaces its row. The rows stay in that browser only.
- If the address cannot be opened, send `site/index.html` by email or USB: it also works from disk (the YAML check of an OpenAPI needs internet; JSON does not).

## What goes through Netlify

Entity name, contact, the answers (states, not secrets) and the response code. The page asks people not to type passwords, internal addresses or connection strings. Delete the submissions after the event (Forms → `intake` → each submission, or the whole form).

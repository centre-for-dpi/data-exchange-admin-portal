# Live table in a Google Sheet

`Code.gs` is a Google Apps Script that receives what each entity sends from the intake page and keeps **one row per entity** in a sheet you own: a second send from the same entity replaces its row. The page sends to Netlify Forms and to this script at once, so if one fails the answer is not lost.

## Set it up (about 10 minutes, with your Google account)

1. Create a Google Sheet, for example "Registro jornada CORE".
2. **Extensions → Apps Script.** Delete what is there, paste the content of `Code.gs` and save.
3. **Project settings** (the gear) → **Script properties** → **Add script property**: name `TOKEN`, value a random string of 24 or more characters. Save.
4. **Deploy → New deployment**, type **Web app**, **Execute as: Me**, **Who has access: Anyone**. Deploy and authorize it (Google warns that the app is not verified: **Advanced → Go to the project**). Copy the web app address, which ends in `/exec`.
5. Add the token to it: `https://script.google.com/macros/s/<id>/exec?t=<TOKEN>`. Open `site/index.html`, put that address in `var SHEET_URL = "";` and deploy the `site` folder to Netlify again.
6. Test: open the page, fill it in with a made-up entity, press **Enviar**. A sheet called `Respuestas` appears with the header and one row. Send again with the same entity name: the row is replaced, not added.

If you change `Code.gs` later: **Deploy → Manage deployments → edit → New version**.

## What to know

- The token is in the page's source, so it only stops strangers who do not read it; it is not a secret. The script caps each cell at 5000 characters and the sheet at 500 rows, and writes every cell as text, so a name that starts with `=` is not run as a formula.
- The page cannot read the script's reply (the browser blocks it), so "Enviado" means the network took the message, not that the sheet wrote it. Netlify Forms is the second channel for that reason. Check the sheet in the first minutes of the session.
- After the event: delete the rows and the Netlify submissions, and **Deploy → Manage deployments → Archive** the web app so the address stops working.
- Tests: `npx vitest run scripts/bootcamp-sheet.test.mjs` (the script runs against a fake spreadsheet).

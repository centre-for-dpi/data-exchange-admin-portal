# Bootcamp Intake Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One self-contained HTML page where each of ~7 entities declares its integration model and technical situation, sees its requirements and warnings, and returns a response code; an operator view collects the codes.

**Architecture:** A single `docs/bootcamp/site/index.html`, vanilla JS, no runtime capability (see the design's Revision). Pure logic (`MODELS`, `evaluate`, `encodeAnswers`, `decodeCode`, `checkOpenApi`) lives in one `<script id="logic">` block that a vitest test loads with `node:vm`; the UI script uses it. Published as an artifact and kept as a file.

**Tech Stack:** HTML, CSS tokens (light/dark), vanilla JS; `js-yaml` 4.1.0 from cdnjs for YAML only (JSON works without it); vitest for the logic.

**Spec:** `docs/superpowers/specs/2026-11-28-bootcamp-intake-design.md`

## Global Constraints

- Spanish only, WCAG 2.1 AA, usable at 400px, keyboard-operable, light and dark themes.
- Four models, never the directly exposed API: `completo`, `canal`, `xroad` (shown as exploratory), `consumidor`. An entity that fits none gets `requiere_trabajo_previo` with the exact list of what is missing.
- The page asks for states ("tiene / no tiene / no sé") and names; never passwords, internal IPs, connection strings or secrets. It says so on screen.
- Values from a pasted code or from an OpenAPI file are never markup: always `textContent`.
- The response code is versioned (`v: 1`), compact, base64url of JSON, and is rejected with a message when malformed or of another version.
- Requirement values (tested engines, server sizes, ports, rules) are copied from the design doc and `providers.md`, not invented.
- The page declares no `capabilities`.

## Review Focus

- A pasted code with spaces, line breaks or a trailing `=`: the operator view still decodes it.
- A code from an entity already in the table: its row is replaced, not duplicated.
- An OpenAPI file that is not JSON or YAML, is empty, or is megabytes large: a clear message, no freeze (limit 5 MB).
- An entity name or answer containing `<script>` or HTML: shown as text.
- "No sé" on a red-flag question: yellow (to confirm), never silently green.
- UDP 51820 answered "bloqueado" for completo or canal: red, and asked first.

---

### Task 1: Logic block with its test

**Files:**
- Create: `docs/bootcamp/site/index.html` (only the `<script id="logic">` block so far)
- Create: `scripts/bootcamp-intake.test.mjs`

**Interfaces:**
- Produces:
  - `MODELS: Record<'completo'|'canal'|'xroad'|'consumidor', {label, summary, requirements: string[], weDo: string[]}>`
  - `QUESTIONS`: ordered array of `{id, section, text, help?, type: 'choice'|'text'|'yesno', options?, showIf?: (answers) => boolean, model?: string[]}`
  - `suggestModel(answers) -> 'completo'|'canal'|'xroad'|'consumidor'|'requiere_trabajo_previo'`
  - `evaluate(answers) -> {model, requirements: string[], weDo: string[], red: Flag[], yellow: Flag[]}` with `Flag = {id, text}`
  - `encodeAnswers(answers) -> string`, `decodeCode(text) -> {ok: true, answers} | {ok: false, error: string}`

- [ ] **Step 1: Write the failing tests** in `scripts/bootcamp-intake.test.mjs`, loading the HTML and running the logic block in `node:vm`:
  - `suggestModel({provide:'si', source:'bd', hasApi:'no'})` is `completo`; `{provide:'si', source:'api', apiKind:'rest'}` is `canal`; `{provide:'si', source:'xroad'}` is `xroad`; `{provide:'no'}` is `consumidor`; `{provide:'si', source:'api', apiKind:'soap'}` and `{provide:'si', source:'ninguno'}` are `requiere_trabajo_previo`.
  - `evaluate` flags red for: `udp:'bloqueado'` (completo/canal), `os:'solo_windows'` with `vm:'no'`, `dbOracleOlder:'si'`, `dbaCanCreateView:'no'` (completo), `keyUnique:'no'`; flags yellow for `'nose'` on any of those and for `hasOpenApi:'no'` (canal).
  - `decodeCode(encodeAnswers(a)).answers` deep-equals `a`; `decodeCode('  ' + code + '\n')` works; `decodeCode('xyz')` and a code with `v: 2` return `{ok:false}` with a Spanish `error`.
  - Every model's `requirements` mentions the values the design fixes: completo lists `Oracle 11g XE, 21c XE y 23ai`, `SQL Server 2019`, `PostgreSQL 17`, `MySQL 8.4`; canal lists `operationId`; nobody's list mentions an exposed API.
- [ ] **Step 2: Run** `npx vitest run scripts/bootcamp-intake.test.mjs`. Expected: FAIL (file missing).
- [ ] **Step 3: Implement the logic block** with the signatures above in `docs/bootcamp/site/index.html`. The requirement texts come from the design doc's "Requirements per model" section.
- [ ] **Step 4: Run the test.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(bootcamp): intake logic and requirements per model`.

### Task 2: OpenAPI checker logic

**Files:**
- Modify: `docs/bootcamp/site/index.html` (logic block)
- Modify: `scripts/bootcamp-intake.test.mjs`

**Interfaces:**
- Produces: `checkOpenApi(spec: object) -> {errors: Issue[], warnings: Issue[]}` with `Issue = {code, text, where}`, mirroring a subset of `apps/api/src/apis/lint/openapi-lint.ts`: `den-openapi-3` (field `openapi` 3.x), `operation-operationId` (missing), `operation-operationId-unique` (duplicates, naming both paths), `operation-success-response` (no 2xx/default per operation), `den-no-external-ref` (a `$ref` not starting with `#/`), `den-no-id-in-query` (a query parameter whose name has a word in `id, ids, uuid, doc, num, nro, numero, number` or starting `ident`/`document`, after camelCase/kebab/snake splitting), `den-path-traversal` (`.`/`..`/encoded or empty segments); warning `x-den-data-subject` missing on operations with a path or body parameter that is identifier-like.
- Produces: `parseSpecText(text, yaml?) -> {ok, spec}|{ok:false, error}`: JSON first, then `yaml.load` when given; rejects text over 5 MB.

- [ ] **Step 1: Failing tests** for each rule with a minimal spec (names above as the codes), including: two operations with the same `operationId` are reported once naming both; `?documento=1` and `?numeroDocumento` are flagged and `?page=2` is not; a `$ref: 'https://x/y.json'` is flagged and `#/components/...` is not; empty string and 6 MB text give `ok:false`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `checkOpenApi` and `parseSpecText`; `nameWords` and `isIdentifierLike` copy the portal's logic (same word sets).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(bootcamp): openapi quick check that mirrors the portal's rules`.

### Task 3: Entity form and result screen

**Files:**
- Modify: `docs/bootcamp/site/index.html` (markup, CSS tokens, UI script)

**Interfaces:**
- Consumes: `QUESTIONS`, `suggestModel`, `evaluate`, `encodeAnswers`, `checkOpenApi`, `parseSpecText`.
- Produces: the entity view at `location.hash === ''`, and `#resultado`.

- [ ] **Step 1: Implement the form**: one section per screen, progress shown as "Paso 3 de 6", `UDP 51820` asked first in the technical section, conditional questions through `showIf`, a persistent note "No escriba contraseñas, direcciones internas ni cadenas de conexión", labels bound to inputs, focus moved to the new section heading on each step. Remember answers in `sessionStorage` inside try/catch.
- [ ] **Step 2: Implement the result screen**: model name and summary, "Lo que debe tener listo" (requirements), "Lo que hace el equipo de la red" (`weDo`), red and yellow flags with a colour and a word each (never colour alone), the response code in a read-only box with a Copy button that falls back to selecting the text, and the OpenAPI checker (file input and paste box) shown for `canal`.
- [ ] **Step 3: Check once** with one preview or screenshot at desktop and phone width in both themes; fix what shows in one pass.
- [ ] **Step 4: Commit** `feat(bootcamp): entity form and result screen`.

### Task 4: Operator view

**Files:**
- Modify: `docs/bootcamp/site/index.html`
- Modify: `scripts/bootcamp-intake.test.mjs`

**Interfaces:**
- Consumes: `decodeCode`, `evaluate`.
- Produces: `mergeResponses(rows, text) -> {rows, added: number, updated: number, errors: string[]}` in the logic block; the view at `#operador`.

- [ ] **Step 1: Failing tests** for `mergeResponses`: several codes separated by blank lines; the same entity twice replaces its row (`updated: 1`); a bad code adds to `errors` and does not stop the others; rows keep `receivedAt`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `mergeResponses` and the view: textarea plus "Agregar", a table (entity, model, red, yellow, received), a filter by model, "Copiar como CSV", "Vaciar" with an in-page confirmation (no `confirm()`), rows kept in `localStorage` inside try/catch. Every cell set with `textContent`.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(bootcamp): operator view that collects response codes`.

### Task 5: Publish and hand over

**Files:**
- Modify: `.prettierignore` (add `docs/bootcamp/*.html`)

- [ ] **Step 1: Publish** `docs/bootcamp/site/index.html` as an artifact with no capabilities, icon `form`, and give the link.
- [ ] **Step 2: Tell the user**: open the link in a window with no session to see whether an outsider can use it; the HTML file is the fallback; the operator view is `<link>#operador`.
- [ ] **Step 3: Commit** `docs(bootcamp): publish the intake page`.

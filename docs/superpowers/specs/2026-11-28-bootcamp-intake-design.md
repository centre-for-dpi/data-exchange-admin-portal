# Bootcamp intake page: design

Date: 2026-11-28 · Status: revised the same day (answers return by code, see "Revision") · awaiting approval · Event: Tuesday 2026-12-01, Colombia (technical day, ~7 entities)

## Intent and why

On 1 December the user leads a hands-on day with about 7 Colombian institutions to put the data exchange network into practice. The agenda leaves about 3.5 hours of real work (two work sessions, 11:00-12:30 and 1:30-3:30), and a result per entity is needed by 3:45 because the results are presented on 2 December to the Ministry and the Vice Presidency.

The user needs to learn, in the first minutes of the day, **which integration model each entity will use and what blocks it**, so the support team knows where to help, and each entity needs to learn at once **what it must have ready** for its model. Today that knowledge is spread over four guides and a survey; nobody can see all 7 entities at a glance.

## Revision (2026-11-28): answers return by code, not through a shared store

The artifact runtime's shared database only admits writers who belong to the owner's organization, or who the owner invites by email as editors; an outside visitor never writes, and a signed-out one has no data at all (`db.d.ts`). The entities are outside the owner's organization and may have no claude.ai account, so a page that saves their answers into a shared store cannot work for them. The page therefore **runs entirely in the browser and needs no capability**: the entity fills it in, sees its result, and copies a **response code** (compact, versioned, text) that it sends back through any channel the room uses (a chat group, email, paper). The operator pastes the codes into the dashboard view of the same page. The same HTML file also works opened from disk, offline except for YAML parsing, as the fallback if the link cannot be opened.

## What gets built

One **single-file page** (published as an artifact, and kept as an HTML file) that each entity fills in **in the room, at 8:30, in about 10 minutes, for itself**, and an **operator view** in the same page (`#operador`) where the user pastes the entities' response codes.

### Integration models offered (always secure; no model leaves an API exposed)

| Model | When | How data travels |
| :-- | :-- | :-- |
| **Completo** | Has a database, no API | Node generates instant APIs over read-only views; mTLS tunnel to the gateway |
| **Canal** | Already has REST APIs | Node opens the tunnel to the internal API; API never exposed |
| **X-Road** (exploratory, see Calls) | Has or will have a Security Server | Through the operator's Security Server |
| **Solo consumidor** | Only consumes | Application with credentials, mTLS and a declared purpose |

The **directly exposed API** model is deliberately not offered (decision by the user: always present a secure way to pass information).

### Entity flow

1. Entity, technical lead, contact. Provide, consume or both.
2. Where the data lives: database (engine, version), existing REST API (OpenAPI?), X-Road, nothing yet.
3. The page proposes a model from the answers; the entity confirms.
4. Model-specific technical questions (below). Answers are states ("has / does not have / not sure"), never secrets.
5. Result screen: the model, **what the entity must have ready** (its requirement list), **what the network team does for it**, and the warnings found, with its **response code** and a Copy button. The page offers no print button (the viewer's frame blocks it); the result is copied or photographed.

### Requirements per model (source: kit `providers.md`, `bootcamp-survey.md`, portal `entities.md`, spike S-5)

- **Completo:** engines tested: Oracle 11g XE / 21c XE / 23ai, SQL Server 2019 (2016+ accepted), PostgreSQL 17, MySQL 8.4; others are noted with exact version and tested first. The DBA can create a view and a read-only user with `SELECT` only on it (condition to install). Per query: source, key column and type, whether the key identifies a person and with which document type, max rows per key, shared columns (binary/XML/JSON/geographic are converted in the view), expected queries per day. Read replica preferred. TLS to the database (require / verify / disable).
- **Canal:** REST API. OpenAPI 3 that passes the network's rules: an `operationId` on every operation without duplicates; at least one success response per operation; only local `$ref`; no identifiers in the query string; `x-den-data-subject` on operations with personal data. Internal URL and its credential type (header, user and password, client certificate). A sandbox with synthetic data. Recommended: API reachable only from the internal network, no bodies in logs.
- **Node server (completo and canal):** Ubuntu Server 22.04 or 24.04 LTS (a VM if only Windows), amd64 or arm64, 1 vCPU / 1 GB / 5 GB, Docker Engine (not snap) or outbound access to `download.docker.com`, root/sudo, NTP. **Outbound UDP 51820** (the tunnel; does not go through an HTTP proxy) and **outbound TCP 443**; corporate proxy URL if any. The node reaches the internal API or the database.
- **X-Road:** service already published as REST (PR-REST 1.0.4). The entity's X-Road member (registered by the operator in the portal) matches the member in the `serviceId`. `serviceId` parts: 1-255 characters, no `/ % ? # $`. The operator registers the gateway's certificate in its Security Server; the entity grants access to the operator's subsystem. To confirm with a real Security Server: `X-RID-*` headers reach the provider intact; the format of `X-Road-UserId`. Open gap: the gateway certificate lives 90 days and the Security Server pins it.
- **Solo consumidor:** a system able to make HTTPS calls with a client certificate (mTLS), `openssl`, outbound 443 to portal and gateway, a safe place for secrets, sends `X-DEN-End-User`.
- **All:** institutional email per person, TOTP authenticator for `entity_admin` and `data_steward`, designation act as PDF, a defined use case (data, purpose, legal basis, entities involved).

### Traffic light (live)

Warning signs from the survey are red the moment the entity answers: Oracle older than 11g or not in the tested list; Windows servers only with no Ubuntu VM; UDP 51820 blocked with no exception; the DBA cannot create views or users; the lookup key is not unique. Missing-but-fixable items (no `operationId`, no sandbox) are yellow. The UDP 51820 question is asked first, because it is the likeliest blocker.

### OpenAPI checker (included, per the user)

The entity can drop its OpenAPI file into the page and see at once which rules fail: operations without `operationId`, duplicates, identifiers in the query string, external `$ref`, missing success responses. It runs **in the browser**; the file is not sent anywhere or stored. It reuses the portal's rules (see `apps/api` contract validation) so a pass here means a pass at registration. Help text explains `operationId` and how to add it per framework.

### Operator view

A text box takes one or many response codes. One row per entity: model, state, red/yellow items, who needs help, when it was received. A code from an entity already listed replaces its row. Filter by model. Copy as CSV. Rows are kept in the operator's browser (localStorage) so a reload does not lose them, and a Clear button empties them. Entities do not see the operator view's rows because the page holds only what is pasted into it.

## Goals

- Every entity leaves the first 30 minutes with a model and a requirements list.
- The user sees all 7 entities' blockers on one screen, in real time.
- The same page works projected and filled in by the user, or from a file, if entities cannot open the link.

## Non-goals

- Not a replacement for the portal's bootcamp readiness checklist (M4-07); it feeds the conversation, and the checklist stays the source of truth in the portal.
- No account creation, no node enrollment, no data from the entity's systems.
- No SOAP support and no new kit features.

## Anti-goals (would make this a failure even if it works)

- Collecting secrets, internal IPs, connection strings or passwords.
- Promising a model the kit cannot deliver on the day (X-Road without a real environment; SOAP-only entities).
- One entity seeing another's answers (the page holds only what its user typed or pasted).

## Constraints

- Spanish only (the audience is Colombian); the page is a standalone artifact, not part of the portal, so the portal's i18n rule does not apply.
- Must work on a phone or a laptop, with WCAG 2.1 AA contrast and keyboard use.
- No shared store (see Revision): the page declares no runtime capability.
- Entities must be able to open the link; whether they need a claude.ai account depends on how the owner shares it, which the tool cannot change. The HTML file is the fallback.
- The response code carries names and states only, never secrets, and is not signed: the operator sees what an entity pasted, not proof of who sent it.
- Deadline: ready and tested by Monday 2026-11-30.

## Approaches considered

- **A. Single-link page with live dashboard** (chosen by the user). Revised: the live shared store is not available to outside viewers, so the dashboard fills from pasted response codes.
- **B. Same page operated by the user on the projector.** Kept as the fallback, no extra work. Costs 30-40 minutes of the opening session.
- **C. Generic form (Google Forms or similar).** Rejected: no per-model requirements, no traffic light, no dashboard.

## Calls made by Claude (not agreed explicitly; correct any of them)

1. X-Road is shown as **exploratory**: the entity leaves its data but no same-day result is promised, because only a simulated Security Server exists. Changes if AND confirms a real test environment.
2. Entities that fit no model (SOAP only, or no API and no way to create views) get "requires prior work" with the exact list of what is missing, not a model.
3. The page is only the intake and the requirements. The bootcamp presentation (milestones per hour, deliverables per entity) is a separate piece, designed next.
4. The kit's guides still mention the directly exposed API as an exception; remove it from `providers.md` and the presentation (separate small task, kit repo).
5. The OpenAPI checker runs fully client-side.

## Left to the builder

Visual design; exact wording of each question; the data model for saved answers; how the owner-only view is protected; how the checker parses YAML and JSON in the browser; print layout of the result.

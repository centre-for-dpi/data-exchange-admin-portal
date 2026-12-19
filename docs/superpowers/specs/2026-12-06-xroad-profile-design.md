# X-Road data-plane profile: design

Date: 2026-12-06 · Status: awaiting approval · Scope: architecture and product design; no code yet. Next deliverables: spike S-6 and an ADR.

## Intent and why

The DEN portal today governs a network whose data plane is **our own gateway** (APISIX + OPA + Keycloak clients + step-ca + Fluent Bit/OpenSearch). That stack works, but it has many moving parts, and the operator has to run all of them. X-Road is close to the de facto standard for government data exchange, Colombia's AND already operates it, and its Security Server can be **shared** by several organisations, which lowers the entry cost for small institutions.

The user wants to know, objectively, whether a **simpler variant** of this product makes sense: the same central portal (catalogue, subscriptions, approvals, audit) governing the network, with **X-Road mediating the traffic between entities instead of our gateway**. A second goal is to make entry as simple as possible for **private entities** in the future.

The conclusion of the discussion: yes, as a **second data-plane profile** of the same portal, not as a replacement of the gateway profile.

## Goals

- One portal, two data-plane profiles selected per deployment: `gateway` (today) and `xroad`.
- In the `xroad` profile, the portal keeps the central catalogue, subscriptions and their approval, entity onboarding, roles and the audit chain; X-Road carries, authenticates, signs and authorizes the traffic.
- Small and private entities can join **without installing or operating anything X-Road**, by being hosted on a shared Security Server.
- Nothing country-specific in code: who plays each governance role and how automated each external step is comes from `config/country/<code>.yaml`.

## Non-goals

- Replacing or removing the `gateway` profile.
- Building or operating the X-Road central infrastructure (Central Server, CA/OCSP, TSA). That belongs to the X-Road authority of each country.
- Mixing both profiles in one deployment (an entity on the gateway talking to an entity on X-Road) in the first version. The existing `xroad` upstream of the gateway profile (M4-05, spike S-5) stays as it is.
- The kit for entities (ADR-0011): still a separate product.

## Anti-goals (would make this a failure even if it works)

- The network, the portal or the operator becomes a store of exchanged content (a honeypot).
- The `xroad` profile ends up with as many pieces as the `gateway` profile, just different ones.
- The portal holds management credentials for Security Servers it does not operate, concentrating risk.
- A deployment is forced into one governance arrangement (for example "the operator is the X-Road authority").

## Decisions taken in the discussion

1. **Purpose lives in the subscription.** The consumer declares the purpose when requesting access; the provider's data steward accepts it when approving. It is not verified on every request. This drops the need for a policy engine in the data path.
2. **Receipts and data-subject transparency (ADR-0015/0016) are optional per deployment**, but must be available to a deployment that requires them.
3. **No content is stored, in the strict reading.** Content means: request and response bodies; the real path and query string (they carry identification numbers); the data subject or the official in clear (only keyed pseudonyms). Reason: privacy and not creating a honeypot. In the `xroad` profile this maps to X-Road 7's **metadata-only message logging** as the default. A deployment that needs cryptographic proof of what was exchanged may enable full logging **encrypted**, as an explicit decision, and the data stays in each entity's Security Server, never central.
4. **Governance roles are separate and configurable** (see below); in Colombia AND will probably hold all three under MinTIC's supervision, but this differs per country and may change over time.
5. **Three hosting modes** for an entity's Security Server (see below), chosen at onboarding.

## Approaches considered

| Approach | Trade-off | Outcome |
| :-- | :-- | :-- |
| **A. Gateway only (today)** | Fine-grained controls (per-request purpose, per-subscription rate limits, data subject read from the body), very light for consumers (OAuth credentials only). But ~12 operator services, a single point of failure, and the operator concentrates traffic metadata. | Kept as the `gateway` profile |
| **B. Portal over native X-Road** | Few operator services, no single point in the data path, native signatures and time-stamps, native interop with other X-Road networks. But every entity, consumer included, needs a Security Server (own or shared); per-request controls are lost; two authorities to coordinate. | Chosen as the new `xroad` profile |
| **C. Thin gateway in front of X-Road** | Keeps per-request controls with X-Road underneath, but keeps most of the pieces the user wants to drop. | Rejected: the decisions above (purpose in the subscription, optional receipts) remove the reason to keep it |

The user chose **A and B as two profiles over the same portal**: B where an X-Road ecosystem exists and entities accept a Security Server (own or hosted); A where there are many small entities without infrastructure and no X-Road.

## Component architecture

### `gateway` profile (unchanged)

```
 Consumer app ──OAuth2/mTLS──▶ APISIX ──▶ provider node/API (or a Security Server, M4-05)
                                 │  ▲
                         OPA ◀───┘  │ reconciles
 Web ─▶ API (NestJS) ─▶ Postgres + pg-boss ─▶ reconcilers ─▶ APISIX/etcd, OPA bundle, Keycloak, step-ca
                                 └──▶ Fluent Bit ▶ OpenSearch (masked metadata) ▶ Prometheus/Grafana
```

### `xroad` profile

```
 Consumer app ─▶ consumer's Security Server ══(mTLS, signature, time-stamp)══▶ provider's Security Server ─▶ provider API
                (own, shared or managed)                                      (own, shared or managed)

 Web ─▶ API (NestJS) ─▶ Postgres + pg-boss ─▶ X-Road reconciler ──(management API or manual task)──▶ Security Servers
                 └─ catalogue ◀── service sync ── Security Servers / Central Server

 X-Road authority: Central Server, global configuration, CA/OCSP, TSA   (the portal is never in the data path)
```

| Component | `gateway` | `xroad` |
| :-- | :-- | :-- |
| Web, API, Postgres, pg-boss, audit chain | yes | yes |
| Keycloak | portal login + app clients | portal login only |
| step-ca | app and node certificates | client TLS certificates of hosted subsystems (HTTPS is mandatory on shared servers) |
| APISIX, etcd, OPA | yes | no |
| Fluent Bit, OpenSearch | access logs | no; analytics from X-Road operational monitoring (to verify) |
| Prometheus, Alertmanager | yes | yes (portal, pools, reconciler) |
| TSA (dev) | receipts | only if receipts are enabled; otherwise X-Road's TSA |
| Shared Security Server pool | — | yes, operated by the pool owner |

### Concept mapping

| Portal | X-Road |
| :-- | :-- |
| Entity | Member (class + code) |
| Consumer application | Subsystem of the consumer member |
| API version (one per major, ADR-0019) | Service (code + version) of the provider's subsystem |
| Approved subscription | Access right of the consumer subsystem to the service, granted on the **provider's** Security Server |
| Revoked/suspended subscription | Access right removed |

## Data flow

1. **Traffic** goes Security Server to Security Server. The portal sees no traffic and no traffic metadata.
2. **Consumer identity** is a signed X-Road subsystem, not an OAuth client. Creating an application means creating a subsystem, which may require an approval by the X-Road authority.
3. **Authorization** is the access right on the provider's Security Server, set by the reconciler from approved subscriptions. Finer than per-service (per REST endpoint) is to verify in S-6.
4. **Logging** in Security Servers is metadata-only by default (decision 3). Whether metadata-only logging stores the REST path and query is to verify in S-6; if it does, the strict reading needs a mitigation before the profile is offered.
5. **Lost compared with `gateway`:** per-subscription rate limits; data subject read from the body (ADR-0017); per-request purpose checks. Receipts, when a deployment enables them, need a hook on the provider side (fits the kit, separate repository).

## Governance

### Three roles

| Role | Does | Colombia (probable) | Elsewhere |
| :-- | :-- | :-- | :-- |
| **X-Road authority** | Approves members and subsystems, defines admitted member classes, CA, TSA, global configuration | AND | A ministry, a consortium |
| **Portal operator** | Runs the portal, reviews publications, runs reconcilers | AND | Another body |
| **Pool owner** | Is the member legally responsible for the shared Security Servers | AND | The operator, the authority, or a contracted third party |

The regulator (MinTIC in Colombia) keeps the regulator role the portal already has. One organisation may hold all three roles, or three organisations may.

### External steps: `auto` or `manual`

Every step that depends on another role has a configurable automation level:

- `auto`: a reconciler calls the other party's API with a credential.
- `manual`: the portal creates a **guided pending task** for the responsible party, who performs it outside the portal and confirms; the confirmation is audited. The entity's state waits until then.

The same mechanism serves `SELF_HOSTED` entities (the portal never holds their management credentials; it issues tasks to their admins). Only these two levels are built; a third party running the pool with its own credentials waits until a deployment asks for it.

### Source of truth and drift

The portal holds the desired state (who may access what); Security Servers hold the real one. A reconciler compares them; drift from a manual change on a Security Server raises an alert. Whether the reconciler corrects drift or only reports it is decided per hosting mode: corrects on servers the pool owner operates, reports on `SELF_HOSTED`.

## Hosting modes

| Mode | Who runs the Security Server | For |
| :-- | :-- | :-- |
| `SHARED` | Pool owner, shared pool | Small or private entities starting out |
| `MANAGED_DEDICATED` | Pool owner, one server per entity (Sidecar image) | Entities that need their own keys or logging mode without operating anything |
| `SELF_HOSTED` | The entity | Large entities with a technical team |

Built first: `SHARED` and `SELF_HOSTED`. `MANAGED_DEDICATED` is modelled from the start (the enum value exists) but built in a second phase.

**Onboarding in `SHARED`.** Creating pool servers is infrastructure (Helm/compose), not a per-entity portal action. Hosting an entity on a pool server is a reconciler action: add the member as a client, create its subsystems, load its client certificates. The entity onboarding becomes a state machine with external waits:

```
approved → hosting → awaiting_member_registration → active
```

Steps that may wait on other parties: member registration by the X-Road authority; certificate issuance by the approved CA (X-Road 7.5 automated part of this; to verify with the country's CA).

**Moving between modes.** An X-Road identifier (instance/class/member/subsystem) does not include the Security Server, so an entity should be able to start `SHARED` and move to `SELF_HOSTED` keeping its service identifiers (to verify in S-6).

### Risks of shared hosting

| Risk | Mitigation |
| :-- | :-- |
| Pool owner holds the entities' signing keys, weakening their non-repudiation | Written hosting agreement; separate key slots or HSM (to verify); `MANAGED_DEDICATED` for whoever requires it. ADR required before offering `SHARED` to private entities |
| A compromised server exposes all hosted entities | Several pool servers, a cap on entities per server |
| Outage or noisy neighbour | X-Road load balancing / HA, quotas |
| One logging mode per server (X-Road warns against mixing full and disabled logging on one server) | One pool per logging profile; metadata-only by default |
| Legal responsibility of the pool owner | Hosting contract and SLA (text in the country config) |

## Private entities

- The simplest entry: a hosted subsystem on a `SHARED` pool server plus a client certificate for its application. Nothing to install.
- They need a legal basis and probably a data-processing agreement; texts in the country config; the existing regulator approval for sensitive data applies.
- The country config can limit which data classifications a private entity may request (sensitive denied by default).
- They enter as consumers first; as providers only after stricter review.
- Exit is defined: revoke access rights, remove from the pool server, keep the evidence that belongs to them.
- The X-Road authority must accept private members in the instance and their hosting by the pool owner (to confirm with AND).

## Configuration (`config/country/<code>.yaml`)

- Data-plane profile: `gateway` or `xroad`.
- Admitted member classes (for example government, private).
- Automation level (`auto`/`manual`) of each external step: member registration, subsystem registration, certificate issuance, access-right changes on non-hosted servers.
- Pool owner and hosting agreement text.
- Default message-logging profile of the pool (metadata-only) and whether a deployment allows full encrypted logging.
- Whether receipts/transparency are enabled.
- Data classifications a private entity may request.

## Data model additions (indicative)

- `Entity.hostingMode` (`SHARED` | `MANAGED_DEDICATED` | `SELF_HOSTED`), `Entity.xroadMember` (exists since M4-05), a reference to its Security Server or pool server.
- `SecurityServerPool` / `SecurityServer`: owner, capacity cap, logging profile, management endpoint (only for servers the pool owner runs).
- `ExternalTask`: step, responsible role, state, confirmation, audited.
- Application gains its X-Road subsystem code in the `xroad` profile.

## Open questions, to answer in spike S-6 (against AND's test environment)

1. Does metadata-only message logging store the REST path and query string? Can it be avoided?
2. Can the management API grant access per REST endpoint, or only per service?
3. Which onboarding steps on a shared server are automatable through the management API, and which need the X-Road authority or the CA by hand?
4. Can a client move between Security Servers keeping its identifiers?
5. Are signing keys of hosted members separable (key slots, HSM) on a shared server?
6. What does X-Road operational monitoring give for portal analytics without content?
7. The X-Road roadmap after 7.8 (last feature release of the 7 series): what changes for this design.

## Left to the builder

- Exact Prisma schema, state machine file, and naming of the new enums.
- How the catalogue sync from Security Servers is scheduled and merged with portal-owned metadata (description, classification, purposes stay portal-owned).
- Layout of the pending-task screens (WCAG 2.1 AA, i18n, like every screen).
- Helm/compose packaging of the pool servers.

## Next steps

1. Spike S-6 (time-boxed) on the open questions, deliverable `docs/spikes/S-6.md`.
2. ADR: "X-Road data-plane profile", recording the decisions above, after S-6.
3. ADR: custody of signing keys on shared Security Servers, before offering `SHARED` to private entities.
4. Backlog stories, after both ADRs.

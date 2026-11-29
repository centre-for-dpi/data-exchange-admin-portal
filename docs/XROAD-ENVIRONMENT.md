# X-Road test environment: what the operator provides

> Versión en español: [docs/es/XROAD-ENVIRONMENT.md](es/XROAD-ENVIRONMENT.md)

For the national operator (AND). One page: what the Data Exchange Network (DEN) gateway needs from an X-Road environment to validate the integration, and what the DEN team hands over in return. The DEN side is already built and tested against a simulated Security Server (`docs/spikes/S-5.md`); this exercise is the first validation against a real one.

## 1. How the gateway uses X-Road

The gateway is **one X-Road client**: a subsystem of the operator. When a consumer calls an API whose provider publishes on X-Road, the gateway forwards the request, as REST (PR-REST 1.0.4), to the operator's Security Server at `/r1/<instance>/<class>/<member>[/<subsystem>]/<service>/…`. It authenticates to the Security Server with a TLS client certificate. The provider's own Security Server and information system are not touched by DEN.

## 2. What we need from the operator

| # | What | Format and example | Used for |
| :-- | :-- | :-- | :-- |
| 1 | The Security Server's client-facing URL | `https://ss.example:8443` | `DEN_XROAD_SECURITY_SERVER_URL` |
| 2 | The CA that signs (or is) the Security Server's internal TLS certificate | PEM file; usually self-signed | `DEN_XROAD_SECURITY_SERVER_CA` |
| 3 | The gateway's X-Road client identifier | `<instance>/<class>/<member code>/<subsystem>`, e.g. `CO/GOV/9000000001/DEN-GATEWAY` | `DEN_XROAD_CLIENT` |
| 4 | A test REST service published in X-Road, with **access rights granted to the subsystem in row 3** | Service id `<instance>/<class>/<member>[/<subsystem>]/<service>` and its base path | The end-to-end check |
| 5 | The X-Road member (class and code) of each provider entity that will publish through X-Road | e.g. `GOV` / `8999999999` | Registered per entity in the portal; the gateway refuses a service whose member is not the publishing entity's |
| 6 | Whether the Security Server's address is in a private range | CIDR | Allowing the gateway to reach it (`gatewayExtraEgressCidrs` in Helm; the egress rule in compose) |

Characters in any identifier part: letters, digits, space and `. _ - : ~`, 1 to 255 characters, never `/ % ? # $`.

## 3. What the operator does in its Security Server

1. Register the subsystem of row 3 as a **client** of the member, and approve it.
2. Set the subsystem's connection type to **HTTPS** and add the gateway's certificate (section 4) as its **internal TLS certificate**.
3. Publish (or reuse) the test service of row 4 and grant the subsystem access to it.

## 4. What DEN hands over

| What | Detail |
| :-- | :-- |
| The gateway's X-Road client certificate | PEM, public part only. Subject `CN=<gateway client name>.xroad`, issued by the network CA, TLS client authentication only. The private key never leaves the gateway. The DEN team extracts it with `sudo ./install.sh xroad cert --out gateway-xroad.pem` as soon as rows 1 to 3 are configured, before any API is published on X-Road |
| The gateway's egress address | For the Security Server's firewall, if it filters |
| A contact | For certificate changes |

**Renewal.** The certificate lives 90 days and the gateway renews it, with a new key, in its last third. A Security Server that pins the exact certificate stops accepting the gateway at that moment. Until the overlapping renewal is built (the new certificate is published and registered first, and the gateway switches afterwards), the DEN team will tell the operator the date in advance and hand over the new certificate before it takes effect.

## 5. How it is validated

When rows 1 to 3 are in place, the DEN team runs `sudo ./install.sh xroad` and then `scripts/xroad-check.sh check` from the gateway's host: it checks that the Security Server answers and that its certificate verifies against row 2, by CA and by name. With row 4, `scripts/xroad-check.sh call <service id>` makes one request as the gateway does and explains the answer in the operator's terms (access denied, unknown service, provider down). The gateway's own certificate is validated last, end to end: a DEN provider API whose service is the test service of row 4 is published in the portal, and submitting it for review makes the portal call it through the gateway and the Security Server. The script prints no content, only metadata.

Two points are confirmed only against a real Security Server and are the purpose of this exercise:

1. That the `X-RID-*` headers, which carry the purpose and the subscription, arrive intact at the provider's information system.
2. The format the operator wants in `X-Road-UserId`. The gateway sends a hash of the official; PR-REST suggests an optional two-letter country prefix.

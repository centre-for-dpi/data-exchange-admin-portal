# Ambiente de pruebas de X-Road: lo que aporta el operador

> English version: [docs/XROAD-ENVIRONMENT.md](../XROAD-ENVIRONMENT.md)

Para el operador nacional (AND). Una página: lo que el gateway de la Red de Intercambio de Datos (DEN) necesita de un ambiente X-Road para validar la integración, y lo que el equipo DEN entrega a cambio. El lado DEN ya está construido y probado contra un Security Server simulado (`docs/spikes/S-5.md`); este ejercicio es la primera validación contra uno real.

## 1. Cómo usa el gateway a X-Road

El gateway es **un solo cliente de X-Road**: un subsistema del operador. Cuando un consumidor llama a una API cuyo proveedor publica en X-Road, el gateway reenvía la petición, como REST (PR-REST 1.0.4), al Security Server del operador en `/r1/<instancia>/<clase>/<miembro>[/<subsistema>]/<servicio>/…`. Se autentica ante el Security Server con un certificado TLS de cliente. DEN no toca el Security Server ni el sistema de información del proveedor.

## 2. Lo que necesitamos del operador

| # | Qué | Formato y ejemplo | Para qué |
| :-- | :-- | :-- | :-- |
| 1 | La URL del Security Server para clientes | `https://ss.example:8443` | `DEN_XROAD_SECURITY_SERVER_URL` |
| 2 | La CA que firma (o es) el certificado TLS interno del Security Server | Archivo PEM; normalmente autofirmado | `DEN_XROAD_SECURITY_SERVER_CA` |
| 3 | El identificador del gateway como cliente X-Road | `<instancia>/<clase>/<código del miembro>/<subsistema>`, p. ej. `CO/GOV/9000000001/DEN-GATEWAY` | `DEN_XROAD_CLIENT` |
| 4 | Un servicio REST de prueba publicado en X-Road, con **permiso de acceso para el subsistema de la fila 3** | Identificador `<instancia>/<clase>/<miembro>[/<subsistema>]/<servicio>` y su ruta base | La prueba de punta a punta |
| 5 | El miembro X-Road (clase y código) de cada entidad proveedora que publicará por X-Road | p. ej. `GOV` / `8999999999` | Se registra por entidad en el portal; el gateway rechaza un servicio cuyo miembro no sea el de la entidad que publica |
| 6 | Si la dirección del Security Server está en un rango privado | CIDR | Permitir que el gateway lo alcance (`gatewayExtraEgressCidrs` en Helm; la regla de salida en compose) |

Caracteres de cada parte de un identificador: letras, dígitos, espacio y `. _ - : ~`, de 1 a 255 caracteres, nunca `/ % ? # $`.

## 3. Lo que hace el operador en su Security Server

1. Registrar el subsistema de la fila 3 como **cliente** del miembro y aprobarlo.
2. Fijar el tipo de conexión del subsistema en **HTTPS** y agregar el certificado del gateway (sección 4) como su **certificado TLS interno**.
3. Publicar (o reutilizar) el servicio de prueba de la fila 4 y dar acceso al subsistema.

## 4. Lo que entrega DEN

| Qué | Detalle |
| :-- | :-- |
| El certificado de cliente X-Road del gateway | PEM, solo la parte pública. Sujeto `CN=<nombre del cliente del gateway>.xroad`, emitido por la CA de la red, solo para autenticación de cliente TLS. La llave privada nunca sale del gateway. El equipo DEN lo extrae con `sudo ./install.sh xroad cert --out gateway-xroad.pem` en cuanto las filas 1 a 3 están configuradas, antes de publicar ninguna API por X-Road |
| La dirección de salida del gateway | Para el cortafuegos del Security Server, si filtra |
| Un contacto | Para los cambios de certificado |

**Renovación.** El certificado dura 90 días y el gateway lo renueva, con llave nueva, en el último tercio de su vida. Un Security Server que fija el certificado exacto deja de aceptar al gateway en ese momento. Mientras no esté construida la renovación con traslape (se publica y se registra primero el certificado nuevo, y el gateway cambia después), el equipo DEN le avisará al operador la fecha con anticipación y le entregará el certificado nuevo antes de que entre en vigor.

## 5. Cómo se valida

Cuando las filas 1 a 3 están listas, el equipo DEN ejecuta `sudo ./install.sh xroad` y después `scripts/xroad-check.sh check` desde el servidor del gateway: comprueba que el Security Server responde y que su certificado verifica contra la fila 2, por CA y por nombre. Con la fila 4, `scripts/xroad-check.sh call <identificador del servicio>` hace una petición como la hace el gateway y explica la respuesta en términos del operador (acceso negado, servicio desconocido, proveedor caído). El certificado del gateway se valida al final, de punta a punta: se publica en el portal una API de DEN cuyo servicio es el de prueba de la fila 4, y al enviarla a revisión el portal la llama a través del gateway y del Security Server. El script no imprime contenido, solo metadatos.

Dos puntos solo se confirman contra un Security Server real y son el propósito de este ejercicio:

1. Que las cabeceras `X-RID-*`, que llevan la finalidad y la suscripción, llegan intactas al sistema de información del proveedor.
2. El formato que el operador quiere en `X-Road-UserId`. El gateway envía un hash del funcionario; PR-REST sugiere un prefijo de país de dos letras, opcional.

# Recorrido completo: de la primera cuenta a la primera consulta

> English version: [docs/guides/walkthrough.md](../../guides/walkthrough.md)

Esta guía recorre, paso a paso y en orden, todo lo que hacen las personas reales para que una entidad publique una API en la red y otra la consulte: crear las cuentas, dar de alta las entidades, instalar el nodo, publicar, aprobar, pedir acceso y hacer la primera consulta. Sale de un ensayo completo hecho a mano sobre una red de prueba, con cuentas creadas desde cero (2026-11-18). Para el mismo camino con una captura de cada paso, abre el [manual de usuario](user-manual.md).

Usa estos valores de ejemplo; cámbialos por los tuyos:

| Qué | Ejemplo |
| :-- | :-- |
| Portal | `https://portal.example.org` |
| Gateway (nombre propio para mTLS) | `https://gateway.example.org` |
| Entidad proveedora | *Civil Registry*, identificador `civil-registry`, NIT `900000100` |
| Entidad consumidora | *Ministerio de Bienestar de Wakanda*, identificador `bienestar-wakanda`, NIT `900000200` |
| API | *Certificado de afiliación*, identificador `certificados-afiliacion` |

## Quién hace qué

| Papel | Quién es | Qué hace en este recorrido |
| :-- | :-- | :-- |
| **Operador de la red** | El equipo que opera la red (por ejemplo, la agencia digital del país) | Aprueba altas de entidades y publicaciones de APIs; da los roles de plataforma |
| **Administración del servidor del portal** | Quien tiene acceso al servidor donde corre el portal | Da los roles de plataforma con un comando |
| **Administradora de la entidad** | Quien pide el alta de su entidad | Registra el nodo de la entidad y entrega el token |
| **Responsable de datos** de la entidad proveedora | Persona designada en el alta | Aprueba o rechaza cada solicitud de acceso a sus APIs |
| **Responsable técnico** de la entidad proveedora | Persona designada en el alta | Publica las APIs de la entidad |
| **Infraestructura** de la entidad proveedora | El equipo que administra sus servidores | Instala el nodo y conecta la API |
| **Desarrollo** de la entidad consumidora | Quien construye la aplicación que consulta | Crea la aplicación, su certificado y pide acceso |

Una misma persona puede tener varios papeles en su entidad (en la consumidora de este ejemplo, una sola persona es administradora, responsable de datos y responsable técnica). Lo que el portal no permite es aprobar lo que uno mismo pidió.

## Antes de empezar

- **Una app autenticadora** en el celular (Google Authenticator, Microsoft Authenticator u otra TOTP). La piden los roles críticos: los de plataforma, la administración de la entidad y el responsable de datos.
- **Contraseña:** al menos 12 caracteres, distinta del usuario y del correo, sin repetir las últimas 5.
- **El enlace del correo de verificación dura 60 minutos** (antes de P-08 eran 5; `sudo ./install.sh update` lo aplica a una instalación existente). Ten el correo abierto antes de registrarte. En una red de prueba, los correos del portal llegan al buzón de pruebas (`/mail`), no a internet: ahí puedes usar direcciones inventadas.
- **Usa una ventana privada por persona** si haces varios papeles desde el mismo equipo, para no mezclar sesiones.

## 1. El equipo del operador

Los roles de plataforma (`platform_admin`, `platform_reviewer`, `regulator`, `auditor`) se dan de dos formas: el **primer** `platform_admin`, desde el servidor del portal, y de ahí en adelante esa persona da los demás desde **Consola del operador → Roles de plataforma y cuentas**.

1. **Cada persona del operador** abre el portal, pulsa **Iniciar sesión → Registrarse**, llena usuario, correo, nombre y contraseña, **verifica el correo** y **entra una vez**. El portal le dirá que aún no tiene roles: es lo esperado. Entrar una vez es lo que la crea dentro del portal.
2. **Quien administra el servidor del portal** le da su rol (siempre para el primer `platform_admin`, y para recuperar el acceso):

   ```bash
   sudo ./install.sh platform-role grant <correo> platform_reviewer --reason "Equipo de revisión"
   sudo ./install.sh platform-role grant <correo> platform_admin --reason "Equipo técnico"
   sudo ./install.sh platform-role list
   ```

   Roles: `platform_admin` (equipo técnico: todo lo operativo), `platform_reviewer` (revisa y aprueba altas y APIs), `regulator` (supervisa y aprueba lo sensible), `auditor` (consulta la bitácora). El cambio queda en la bitácora de auditoría con el motivo. Para quitarlo: `revoke`. El comando no deja la red sin ningún `platform_admin`. Si tu instalación no tiene el comando, actualiza el portal a una versión que lo incluya.

   **Desde la consola:** cuando un `platform_admin` ya tiene su segundo factor, **Consola del operador → Roles de plataforma y cuentas →** el correo de la persona, el rol y el motivo **→ Dar el rol**. La misma pantalla muestra quién tiene cada rol, lo quita y desactiva o activa una cuenta; todo queda en la bitácora con el nombre de quien lo hizo y el motivo.
3. **La persona vuelve a entrar.** Keycloak le muestra un **código QR**: lo escanea con la app autenticadora y escribe el código de 6 dígitos. Desde ahí ve la **Consola del operador**.
4. **Cuando el equipo propio ya tiene sus roles**, quien administra el servidor desactiva las cuentas de demostración que trae el piloto (tienen roles de plataforma y la contraseña de demostración):

   ```bash
   sudo ./install.sh demo-users list
   sudo ./install.sh demo-users disable --reason "Equipo del operador con sus roles"
   ```

   No se puede deshacer desde el instalador, y el ensayo con las personas de demostración deja de funcionar. Se niega si no queda un `platform_admin` propio activo. `sudo ./install.sh credentials` muestra las contraseñas de demostración: la compartida (la que se reparte en un taller) y la aparte de los usuarios de demostración con un rol crítico.

## 2. La entidad proveedora pide su alta

**Quién:** la persona que será administradora de la entidad.

1. Se registra como en el paso 1.1 (registro, verificación, primera entrada). Verá "Aún no tienes roles en una entidad".
2. Entra a **Alta de entidades** y crea una solicitud:

   | Campo | Ejemplo |
   | :-- | :-- |
   | Nombre legal / Nombre corto | `Civil Registry` |
   | Identificador | `civil-registry` (es el primer segmento de las rutas en el gateway: no cambia después) |
   | Tipo y número de identificación | `NIT` · `900000100` |
   | Naturaleza / Sector | `Entidad del orden nacional` · `Identidad` |
   | Correo de contacto, sitio web | Los institucionales |
   | Oficial de protección de datos | Nombre y correo |
   | Responsable de datos | Nombre y correo **exacto** de la persona |
   | Responsable técnico | Nombre y correo **exacto** de la persona |

3. Pulsa **Guardar cambios**, sube el **Documento de designación (PDF)**, máximo 10 MB, y pulsa **Enviar a revisión**. Después de enviarla ya no se puede editar, salvo que el operador pida correcciones.

**Sobre el documento:** el portal no lee su contenido; guarda el archivo y su huella SHA-256 en la bitácora. Quien lo revisa es una persona del operador: debe ser el acto o la carta que designa a los responsables, con los mismos nombres y correos del formulario, firmado por quien tiene la autoridad.

## 3. El operador aprueba el alta

**Quién:** una persona con `platform_reviewer` o `platform_admin`, que no sea quien pidió el alta.

1. **Consola del operador → Altas de entidades por revisar →** la solicitud.
2. Revisa los datos, el documento y que los correos sean institucionales.
3. **Decisión del operador:** **Aprobar el alta**, **Pedir correcciones** (el solicitante lee el comentario) o **Rechazar** (definitivo; libera el identificador).

Al aprobar, quien pidió el alta queda como **administradora** y cada responsable recibe una **invitación** por correo, que vence a los 14 días. En su siguiente página, a la administradora se le pide registrar una app autenticadora (QR), como al responsable de datos (ADR-0035; paso 4).

## 4. Los responsables aceptan su invitación

**Quién:** la administradora de la entidad (quien pidió el alta), el responsable de datos y el responsable técnico.

0. **La administradora**, una vez aprobada el alta, entra y **registra una app autenticadora**: Keycloak le muestra un código QR, lo escanea y escribe el código de 6 dígitos. Hasta que lo haga no puede actuar por la entidad; desde ahí ve **Mi entidad** y puede invitar a los demás.

1. Cada uno se registra con **exactamente** el correo que aparece en la solicitud, lo verifica y entra.
2. **Invitaciones →** la invitación de la entidad, con sus roles y su fecha de vencimiento **→ Aceptar**.
3. El **responsable de datos** registra la app autenticadora (QR) la primera vez que trabaja en la entidad, como hizo la administradora.

Si **Invitaciones** sale vacía: el correo de registro no es idéntico al de la solicitud, o no está verificado.

## 5. El nodo de la entidad

El nodo es el canal seguro entre el gateway de la red y la entidad: abre un túnel **hacia afuera**, sin puertos de entrada, y solo acepta al gateway. Toda entidad proveedora entra por su nodo, tenga su propia API (modo **canal**) o use las APIs instantáneas sobre su base de datos (modo **completo**).

### 5.1 Registrar el nodo (administradora de la entidad)

**Mi entidad → Nodos del kit → Registrar un nodo:** un nombre único en la entidad (por ejemplo `nodo-principal`) **→ Registrar y emitir token**. **Copia el token en ese momento:** se muestra una sola vez, sirve para un solo nodo y vence a las 72 horas. Entrégalo a quien instala.

### 5.2 Instalar el nodo (infraestructura de la entidad)

Servidor: Ubuntu Server 22.04 o 24.04, amd64 o arm64, con salida a internet por **UDP 51820** (el túnel) y **TCP 443** (el portal), y la hora sincronizada.

Los comandos de la versión vigente, con su huella y la dirección del portal ya puestas, están en **Mi entidad → Nodos del kit → Kit para instalar** (y en la página pública `/kit` del portal). Si el servidor no llega a GitHub, esa misma sección ofrece la copia que sirve el portal, cuando el operador la sube. Para la versión 0.2.0:

```bash
curl -fLO https://github.com/centre-for-dpi/data-exchange-provider/releases/download/v0.2.0/den-node-kit-0.2.0.tar.gz
curl -fLO https://github.com/centre-for-dpi/data-exchange-provider/releases/download/v0.2.0/den-node-kit-0.2.0.tar.gz.sha256
sha256sum -c den-node-kit-0.2.0.tar.gz.sha256      # debe decir: OK
tar -xzf den-node-kit-0.2.0.tar.gz && cd den-node-kit-0.2.0
sudo DEN_LANG=es ./install.sh
```

**Compara la huella** con la que publica el operador por su propio canal antes de abrir el paquete: es la garantía de que no fue alterado.

| Pregunta del instalador | Respuesta |
| :-- | :-- |
| Modo | `canal` si la entidad ya tiene su API; `completo` para APIs instantáneas sobre su base |
| Proxy corporativo | `n`, o la dirección del proxy |
| URL del portal | `https://portal.example.org` |
| Token | El de 5.1 (no se ve mientras se pega) |

El instalador revisa el sistema, instala Docker si falta y termina con **"El nodo está en línea"**. En el portal, el nodo aparece **En línea** y su token como **Usado**.

### 5.3 Conectar la API al nodo

**API propia (modo canal):**

```bash
sudo /opt/den-node/install.sh service
```

| Pregunta | Ejemplo |
| :-- | :-- |
| Tipo | `proxy` |
| Nombre del servicio | `afiliacion` |
| Ruta en el nodo | `/afiliacion` (la pedirá el portal en 6.2) |
| URL interna de la API | `http://api-afiliacion:8000` (`https://` si la API lo tiene; `http` solo dentro de la red de la entidad) |
| Credencial que exige la API interna | `none`, `header`, `basic` o `certificate`; el nodo la agrega y nunca sale de la entidad |
| OpenAPI de la API | La ruta del **mismo archivo** que se subirá al portal |

**Pasa siempre el OpenAPI**, aunque sea opcional: con él, el nodo registra qué operación se pidió (sin él, cada consulta queda como `(unknown)`), y envía al portal la huella del contrato que sirve.

**API instantánea (modo completo):** para la entidad que no tiene API. El nodo publica una **vista** de su base como una consulta por clave, `GET <ruta del servicio>/<recurso>/<clave>`, y responde cada consulta en el momento: no copia ni guarda datos. Solo hay consultas por clave: ni listados, ni filtros, ni escrituras. Referencia completa: la guía del kit `INSTANT-APIS.md`.

1. **El DBA prepara la vista.** La vista es el contrato: lo que no está en ella no sale. Solo las columnas que se van a compartir, con nombres simples (letras, números y `_`; renombra con `AS`), y una columna clave única (si una clave puede traer varias filas, se declara en el paso 3). Conviene un índice sobre la clave en la tabla de origen.

2. **El DBA crea un usuario de solo lectura** con `SELECT` sobre esa vista y nada más. En PostgreSQL:

   ```sql
   CREATE ROLE den_reader LOGIN PASSWORD '<contraseña>';
   GRANT CONNECT ON DATABASE entidad TO den_reader;
   GRANT USAGE ON SCHEMA salud TO den_reader;
   GRANT SELECT ON salud.v_afiliados TO den_reader;
   ```

   SQL Server, MySQL y Oracle están en `INSTANT-APIS.md` §2.2. El servidor del nodo debe llegar al puerto de la base (`5432`, `1433`, `3306` o `1521`).

3. **Infraestructura agrega el servicio.** Si el nodo se instaló en modo canal, primero `sudo /opt/den-node/install.sh mode completo` (no pierde la identidad ni los servicios). Luego:

   ```bash
   sudo /opt/den-node/install.sh service
   ```

   | Pregunta | Ejemplo |
   | :-- | :-- |
   | Tipo | `instant` |
   | Nombre del servicio | `afiliacion` |
   | Ruta en el nodo | `/afiliacion` (la pedirá el portal en 6.2) |
   | Motor | `postgres` (o `sqlserver`, `mysql`, `oracle`) |
   | Servidor de la base / Puerto | `bd.interna.entidad` · `5432` |
   | Nombre de la base | `entidad` (en Oracle, el nombre del servicio, por ejemplo `ORCLPDB1`) |
   | Usuario / contraseña | `den_reader` y su contraseña (no se ve; queda en `/opt/den-node/secrets/`) |
   | TLS hacia la base | `require` (cifra); `verify` además verifica el certificado; `disable` solo dentro de la red de la entidad |
   | Vista o tabla a exponer | El instalador lista las que el usuario puede leer: `salud.v_afiliados` |
   | Columna clave | `numero_documento` |
   | Tipo de documento del titular | `CC` si la clave identifica a una persona; si no, `ninguno`. Es obligatorio para APIs con datos personales |
   | ¿Varias filas por clave? | `n` (o `s`, por ejemplo un hogar con varias personas: la respuesta es una lista) |
   | Nombre del recurso / de la entidad en el OpenAPI | `-` para los que propone (el de la vista sin `v_`) |

   Al terminar, el instalador dice cómo responde la API (`GET /afiliacion/afiliados/<clave>`), lo que va en el portal (nodo y ruta del servicio) y la ruta y la huella del OpenAPI.

4. **Revisa el archivo del servicio antes de publicar.** El instalador escribe la configuración del servicio en `/opt/den-node/config/services/afiliacion.yaml` (no hace falta escribirla a mano, pero sí revisarla). Se ve así:

   ```yaml
   name: afiliacion                     # el servicio
   path: /afiliacion                    # "Ruta del servicio en el nodo" en el portal
   type: instant
   database:
     engine: postgres                   # sqlserver | postgres | mysql | oracle
     host: bd.interna.entidad
     port: 5432
     name: entidad                      # en Oracle, el nombre del servicio
     user: den_reader
     passwordFile: /run/secrets/afiliacion_db_password   # la contraseña nunca va en este archivo
     tls: require                       # disable | require | verify
   resources:
     - name: afiliados                  # en la URL: /afiliacion/afiliados/<clave>
       entity: Afiliados                # nombre en el OpenAPI
       source: salud.v_afiliados        # la vista
       key:
         column: numero_documento       # la columna que se busca con la clave
       dataSubject: { documentType: CC } # la clave identifica a una persona
       columns:                         # lo que sale en la respuesta
         - { name: numero_documento }
         - { name: regimen }
         - { name: eps }
         - { name: estado }
   ```

   El recurso trae **todas** las columnas de la vista que se pueden publicar: **una columna que no está en `columns` no sale**, aunque esté en la vista. Quita las que no se van a compartir. Todos los campos (`as` para cambiar cómo se publica una columna, `key.pattern` para claves con otro formato, `many`, `maxConnections`, `queryTimeout`) están en `INSTANT-APIS.md` §4–6. Si cambiaste algo, valida, regenera el OpenAPI y reinicia:

   ```bash
   cd /opt/den-node
   sudo docker compose exec den-node /den-node validate
   sudo docker compose exec den-node /den-node openapi afiliacion | sudo tee config/services/afiliacion.openapi.json >/dev/null
   sudo docker compose restart den-node
   ```

5. **Lleva el OpenAPI al equipo de quien publica.** Es `/opt/den-node/config/services/afiliacion.openapi.json`; por ejemplo, desde ese equipo: `scp <usuario>@<servidor-del-nodo>:/opt/den-node/config/services/afiliacion.openapi.json .`. Es el archivo que se sube en 6.2, sin editarlo: ya cumple las reglas de la red y declara al titular.

Después: otra vista sobre la misma base es `sudo /opt/den-node/install.sh service resource afiliacion`. Cualquier cambio del OpenAPI (un recurso, una columna) exige publicar una versión nueva en el portal; quitar una columna o cambiar su tipo o la clave exige una versión mayor.

Para terminar: `sudo /opt/den-node/install.sh doctor`. Todo en ✔; el único aviso aceptable es `http` sin cifrar dentro de la red de la entidad.

## 6. El responsable técnico publica la API

### 6.1 Registrar la API

**Mis APIs → Registrar API:**

| Campo | Ejemplo |
| :-- | :-- |
| Identificador en la URL | `certificados-afiliacion` (forma la ruta pública `/civil-registry/certificados-afiliacion/v1`) |
| Nombre, resumen, descripción | Lo que verán quienes consultan, en el catálogo |
| Sector, etiquetas | Para encontrarla en el catálogo |
| Clasificación | `Pública`, `Interna`, `Datos personales` o `Datos sensibles` (las de datos sensibles necesitan además al regulador) |
| Correo del responsable | El institucional |

### 6.2 Crear la versión

**Nueva versión:**

| Campo | Ejemplo |
| :-- | :-- |
| Versión | `1.0` |
| Archivo OpenAPI | El mismo que se configuró en el nodo |
| Tipo de servicio | Si el país solo admite el nodo (el piloto, sin Security Server de X-Road), el formulario no lo pregunta: dice que el servicio llega por el nodo de la entidad. Si también admite X-Road, elige **Nodo de la entidad (API propia o API instantánea)** |
| Nodo del kit / Ruta del servicio en el nodo | El nodo de 5.1 · `/afiliacion` |
| Servicio de pruebas (sandbox) | Sin sandbox, o uno con datos sintéticos. Uno `direct` (un host HTTPS público) debe servir la prueba de control del host de la entidad en `/.well-known/den-validation` (el valor sale de `GET .../versions/<id>/host-proof`; todavía no hay pantalla), o la validación falla con "host control not proven" |
| Finalidades permitidas | Las del catálogo del país, por ejemplo *Verificación de requisitos de un trámite* |
| Datos que expone | Cada campo de la respuesta, marcando los personales y los sensibles |
| Base legal / Referencias normativas | La norma que permite compartir los datos |

**Crear versión:** el portal revisa el contrato al subirlo. Errores comunes: un número de identificación en la consulta (`?documento=`) en vez de en la ruta, `operationId` repetidos, referencias externas, y no declarar de quién son los datos en las APIs personales (`x-den-data-subject`). La ficha de la versión muestra cada operación y dónde va el titular.

### 6.3 Enviar a revisión

**Enviar a revisión:** el portal ejecuta las **validaciones automáticas**, que llaman al servicio a través del gateway, el túnel y el nodo. Si fallan, la ficha dice cuál y por qué; corrige y pulsa **Validaciones automáticas → Repetir validaciones**. Se pueden repetir una vez cada 5 minutos por versión (y hasta 10 veces por hora por entidad); antes de eso, el portal dice cuántos minutos esperar.

## 7. El operador aprueba la API

**Consola del operador → Versiones en revisión →** la versión: revisa el contrato, los datos que expone, las finalidades y el resultado de las validaciones **→ Aprobar**. Con las validaciones fallidas, el portal no deja aprobar. Las APIs sensibles pasan además por el regulador. Al aprobar, la ruta queda viva en el gateway. Si el operador **pide cambios**, el proveedor lee el comentario en la ficha de la versión, la corrige (**Mis APIs → la versión → Editar la versión**: el formulario de creación, ya llenado), guarda y la envía otra vez a revisión.

## 8. La entidad consumidora

### 8.1 Alta

Igual que los pasos 2 a 4. Si una sola persona tendrá todos los papeles, pone su propio correo como responsable de datos y como responsable técnico: al aprobar el alta recibe todos los roles en su cuenta, sin invitaciones que aceptar.

### 8.2 Crear la aplicación

**Mis aplicaciones → Crear aplicación:** nombre, para qué la usará la entidad, entorno, correo del contacto técnico **→ Crear aplicación**. Aparece **"Guarda el secreto ahora"** con el **Client ID** y el **Client secret**: **el secreto se muestra una sola vez.** Guárdalo en el gestor de secretos del servidor de la aplicación.

### 8.3 El certificado de la aplicación (mTLS)

La clave privada se genera **en el servidor donde correrá la aplicación** y nunca sale de ahí; al portal solo va la solicitud (CSR). La página de la aplicación, en **Certificado de cliente (mTLS)**, trae los comandos listos con el Client ID, en pestañas: **Linux o macOS**, **Windows: Git Bash** y **Windows: PowerShell** (esta encuentra sola el OpenSSL de Git for Windows). Cópialos y ejecútalos en el servidor de la aplicación. Otra opción es el script `entity-check.sh`, que se descarga desde esa misma página (o en `https://<portal>/files/entity-check.sh`):

```bash
bash entity-check.sh csr <CLIENT_ID>   # crea <CLIENT_ID>.key (solo legible por su dueño) y <CLIENT_ID>.csr
cat <CLIENT_ID>.csr
```

Comandos y script hacen lo mismo: la clave queda legible solo para su dueño, nunca se sobrescribe una clave existente y, si OpenSSL falla, no queda nada a medias. Antes de pegar, la última línea debe mostrar `subject=CN=<CLIENT_ID>` (OpenSSL 3.0 lo escribe `CN = <CLIENT_ID>`): el `CN` debe ser **exactamente** el Client ID. Con una copia de `entity-check.sh` anterior al 18 de noviembre, `csr` rechazaba todo CSR en Debian 12 y Ubuntu (OpenSSL 3.0): descarga la de la página.

En la aplicación, **Certificado de cliente (mTLS)**: pega el CSR completo (de `-----BEGIN CERTIFICATE REQUEST-----` a `-----END CERTIFICATE REQUEST-----`) **→ Solicitar certificado → Descargar**. Se descarga como `<CLIENT_ID>.pem`: déjalo con ese nombre junto a la clave.

**Descarga también el certificado raíz de la red.** En la misma página de la aplicación, **Guía de integración → descargar la raíz de la red (den-network-ca.pem)** (o `https://<portal>/files/network-ca`). Es la autoridad de certificación que emite el certificado del gateway: sin ella la aplicación no puede comprobar que habla con el gateway de la red y la conexión falla con un error de certificado. Guárdalo como `den-network-ca.pem` en la misma carpeta que la clave y el certificado. Es público e igual para todas las aplicaciones; configúralo como CA de confianza en el programa que haga las llamadas.

### 8.4 Pedir acceso

**Catálogo →** la API **→ Solicitar acceso:**

| Campo | Qué poner |
| :-- | :-- |
| Aplicación que hará las llamadas | La de 8.2 |
| Finalidad | Una de las que permite la API |
| Para qué usarás los datos | El trámite o programa concreto: la entidad proveedora lo revisa |
| Base legal | La norma o el convenio que habilita a tratar estos datos |
| Operaciones que necesitas | Sin marcar = todas las de lectura |
| Vigencia en meses | Hasta el máximo de la clasificación (12 para datos personales) |

**Enviar solicitud.**

## 9. La entidad proveedora decide

**Quién:** el responsable de datos de la entidad proveedora (con segundo factor).

**Solicitudes →** la solicitud: quién pide, con qué aplicación, para qué, con qué base legal y qué datos personales recibirá **→ Aprobar** (puede reducir las operaciones, la vigencia o el límite, nunca ampliarlos) o rechazar con un motivo. Al aprobar, el acuerdo queda en la bitácora y el gateway habilita el acceso en menos de un minuto.

## 10. La primera consulta

Desde el servidor de la aplicación, en la carpeta con `<CLIENT_ID>.key`, `<CLIENT_ID>.pem` y `den-network-ca.pem`. En Windows, en **Git Bash** (no en PowerShell):

```bash
./entity-check.sh check portal.example.org gateway.example.org        # llega a la red (descarga su raíz si falta den-network-ca.pem)
./entity-check.sh call portal.example.org gateway.example.org <CLIENT_ID> \
  /civil-registry/certificados-afiliacion/v1/certificados/1000000001 eligibility_check funcionario-123
```

El script pide el secreto sin mostrarlo (o lo lee de `CLIENT_SECRET`), pide el token con el certificado, hace la consulta con la finalidad y el funcionario, y explica la respuesta. El secreto y el token nunca van en la línea de comandos. El `curl` de Git para Windows (y el `curl.exe` de Windows) usa Schannel, que no puede usar un certificado y una clave PEM: ahí el script hace la petición con OpenSSL, que Git para Windows también trae.

Lo mismo con `curl`, paso a paso (Linux o macOS; en Windows usa el script):

```bash
curl -fsS https://portal.example.org/api/v1/pki/ca -o den-network-ca.pem   # la raíz, si no la descargaste en 8.3
read -rs CLIENT_SECRET                                                 # pégalo: no queda en el historial
TOKEN=$(curl -fsS --cacert den-network-ca.pem --cert <CLIENT_ID>.pem --key <CLIENT_ID>.key \
  -u "<CLIENT_ID>:$CLIENT_SECRET" -d grant_type=client_credentials \
  https://gateway.example.org/oauth/token | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
curl -sS --cacert den-network-ca.pem --cert <CLIENT_ID>.pem --key <CLIENT_ID>.key \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-DEN-Purpose: eligibility_check" \
  -H "X-DEN-End-User: funcionario-123" \
  https://gateway.example.org/civil-registry/certificados-afiliacion/v1/certificados/1000000001
```

- **Cada consulta declara su finalidad** (`X-DEN-Purpose`, una de las aprobadas) y **quién la hace** dentro de la entidad (`X-DEN-End-User`; la red guarda solo un seudónimo).
- El token dura unos minutos y está ligado al certificado: se pide otro cuando vence.
- Respuestas: **200** con los datos; **403** con la cabecera `X-DEN-Deny-Reason` si falta algo (`no_subscription`: no hay acceso aprobado; `end_user_required`: falta quién consulta); **404** en formato `problem+json` si el registro no existe.

## Si algo falla

| Síntoma | Causa | Qué hacer |
| :-- | :-- | :-- |
| Venció el enlace de verificación | Dura 60 minutos (5 en instalaciones sin actualizar) | Inicia sesión con esa cuenta: la pantalla de verificación ofrece reenviarlo. O usa "¿Olvidaste tu contraseña?" |
| "El correo ya existe" al registrarse | La cuenta se creó; solo falta verificarla | Lo mismo: inicia sesión y reenvía la verificación |
| Invitaciones vacía | El correo no es idéntico al de la solicitud, o no está verificado | Registra la cuenta con el correo exacto |
| "No pudimos completar la operación" al subir el documento del alta | (Operador, instalaciones anteriores a P-06) el API no puede escribir en su carpeta de documentos | `sudo ./install.sh update` lo corrige. A mano: en el `.env` del portal, `DEN_DOCUMENTS_DIR=/var/lib/den/documents`, y recrea el contenedor del API (`docker compose ... up -d --no-build --no-deps api`) |
| No aparece un rol de plataforma | La persona no ha entrado nunca al portal | Que entre una vez y volver a darlo (consola o `platform-role grant`) |
| Una persona perdió su usuario de Keycloak o cambió de dirección, y el portal ve a una desconocida sin roles | La cuenta del portal está atada a la identidad anterior | `sudo ./install.sh relink-identity <correo> [--sub <id del usuario de Keycloak>] [--new-email <dirección>] --reason "..."`; las membresías y los roles se quedan, y la persona registra otra vez el segundo factor |
| **Aprobar** está deshabilitado, o "La versión no se aprobó" | Las validaciones automáticas no han pasado (siguen en curso o fallaron) | La ficha de la versión dice qué significa cada falla y qué intentar; corrige y **Repetir validaciones** |
| "host control not proven" en la validación | El host del sandbox `direct` no sirve la prueba en `/.well-known/den-validation`, o sirve otro valor (la prueba es por entidad y host) | Sirve el valor de `host-proof` por HTTPS en esa ruta; sin redirecciones. Vuelve a pedirla pasado el tiempo de espera |
| `SSL certificate problem: unable to get local issuer certificate` (o `certificate verify failed`) al pedir el token o al consultar | La aplicación no confía en la raíz de la red | Descarga `den-network-ca.pem` (paso 8.3) y úsalo como CA de confianza (`--cacert den-network-ca.pem` en `curl`) |
| Validación con **504** (tiempo agotado) | El gateway no llega al nodo por el túnel | En el nodo: `sudo /opt/den-node/install.sh status` (el túnel debe tener un saludo reciente). Si la red del servidor cambió de dirección y el túnel no se recupera: `sudo /opt/den-node/install.sh stop` y `start` |
| `subject name is expected to be in the format /type0=value0…` | Git Bash convirtió `/CN=…` en una ruta (comando escrito a mano) | Usa la pestaña **Windows: Git Bash** de la página de la aplicación, o `bash entity-check.sh csr` |
| `schannel: Failed to import cert file` | El `curl` de Windows (Schannel) no puede usar el certificado y la clave PEM | Usa `./entity-check.sh call` en Git Bash, que ahí va por OpenSSL |
| `bash` no se reconoce (PowerShell) | Windows no trae bash propio | Abre **Git Bash** y ejecuta ahí los comandos |
| El portal rechaza el CSR | El `CN` no es el Client ID, o la clave no es ECDSA P-256/P-384 ni RSA 2048–4096 | Genera otro con el Client ID exacto |
| Los registros del nodo dicen `(unknown)` | El servicio no tiene su OpenAPI en el nodo | `install.sh service remove <servicio>` y agregarlo de nuevo con el OpenAPI |
| El instalador: "No se pudo leer el catálogo de la base con ese usuario" | Servidor, puerto, base, usuario o contraseña equivocados, o un firewall entre el nodo y la base | Revisa los datos y la conexión desde el servidor del nodo hacia el puerto de la base |
| El instalador no lista la vista | Falta el `GRANT SELECT` sobre ella (en PostgreSQL, también el `USAGE` sobre el esquema) | Paso 2 de la API instantánea |
| `doctor`: ✘ el usuario puede escribir | El usuario de la base tiene `INSERT`, `UPDATE` o `DELETE`, directo o por un rol | Deja solo `SELECT` sobre las vistas |
| La API instantánea responde 503 a todo | La base no responde, o el archivo del servicio ya no coincide con la vista | `sudo /opt/den-node/install.sh doctor` dice cuál de las dos |

## Lo que todavía falta en el producto

Los pendientes del ensayo (sección P del backlog) están todos resueltos:

- **P-01** ✔ Roles de plataforma desde el comando del servidor y, desde R-05, desde **Consola del operador → Roles de plataforma y cuentas**.
- **P-02** ✔ Aviso cuando el nodo sirve un contrato distinto del publicado.
- **P-03** ✔ El paquete del kit, su huella y los comandos en la pantalla de nodos del portal.
- **P-04** ✔ Que solo se ofrezcan los tipos de servicio que el país permite (el nodo y X-Road), con nombres claros.
- **P-05** ✔ Que la pantalla de la aplicación muestre un comando de CSR que funcione en Linux, Git Bash y PowerShell (o remita a `entity-check.sh`).
- **P-06** ✔ El `.env` del despliegue mandaba los documentos a una carpeta donde el API no puede escribir.
- **P-07** ✔ Que el portal no deje aprobar con validaciones fallidas y explique qué hacer con cada fallo.
- **P-08** ✔ Desactivar las cuentas de demostración del piloto y alargar el enlace de verificación.

Sigue abierto, tras las correcciones de la revisión general de 2026-11 (sección R del backlog, todas hechas; sus pendientes están listados allí):

- **Prueba de control del host:** el valor que debe servir un sandbox `direct` solo está disponible por el API del portal (`GET .../versions/<id>/host-proof`); el portal todavía no tiene pantalla para él.
- **Nivel de servicio (SLA):** el campo existe en el modelo de datos y nada lo captura ni lo muestra.
- **Sesión vencida en una página renderizada:** tras la corrección de la cookie, la primera página después de cinco minutos sin actividad funciona; un refresco que falla en una página renderizada no se reintenta (recargar lo hace).

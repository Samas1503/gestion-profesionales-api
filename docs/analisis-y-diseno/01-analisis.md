# 01 — Análisis

Estado: análisis documentado.  
Fecha: 2026-12-08.

## Problema

Los colegios profesionales necesitan concentrar legajos, habilitación, verificación pública, portal, agenda, historia clínica y control económico en una API multi-tenant. El primer tenant parte de legajos en papel y planillas incompletas o contradictorias, sin control sistemático de habilitación y con una agenda repartida entre Geblix y Google Calendar. La verificación pública tiene que permitir distinguir a un matriculado habilitado sin exponer datos innecesarios. La historia clínica y los datos económicos exigen trazabilidad, restricción de acceso y conservación.

La API es genérica por tenant, pero el primer uso es el Colegio de Podólogos de la Provincia de Jujuy. La interfaz pertenece al frontend; este análisis cubre capacidades, reglas y datos del backend. Fuente: [visión y alcance](../vision-y-alcance.md).

## Actores

| Actor                                      | Código / tipo      | Qué hace                                                                              | Referencia                                             |
| ------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [Presidencia](../GLOSARY.md)               | `presidencia`      | Gobierna legajos, contenidos y auditoría según permisos                               | [roles](../roles-y-permisos.md)                        |
| [Secretaría](../GLOSARY.md)                | `secretaria`       | Opera legajos, documentación, credenciales y contenidos                               | [roles](../roles-y-permisos.md)                        |
| [Tesorería](../GLOSARY.md)                 | `tesoreria`        | Consulta legajos y administra movimientos (las cuotas son de la etapa 6, planificada) | [roles](../roles-y-permisos.md)                        |
| [Comisión](../GLOSARY.md)                  | `comision`         | Consulta información; permiso fino abierto                                            | [roles](../roles-y-permisos.md)                        |
| [Matriculado / profesional](../GLOSARY.md) | `profesional`      | Lee su legajo, opera agenda, pacientes, historias y afecciones                        | [roles](../roles-y-permisos.md)                        |
| [Paciente](../GLOSARY.md)                  | `paciente`         | Rol de cuenta futuro; la reserva pública no exige cuenta                              | [roles](../roles-y-permisos.md)                        |
| [Público](../GLOSARY.md)                   | sin código         | Verifica credenciales, consulta padrón/contenidos y reserva turnos                    | [roles](../roles-y-permisos.md)                        |
| Supabase Auth                              | sistema externo    | Emite JWT; la API valida JWKS                                                         | [ADR 0003](../adr/0003-supabase-auth-y-jwt.md)         |
| Neon                                       | sistema externo    | Postgres 16 de negocio, branches y restauración                                       | [ADR 0008](../adr/0008-neon-como-base-postgres.md)     |
| Proveedor de WhatsApp                      | sistema externo    | Envía recordatorios y devuelve eventos por webhook; Twilio o Meta                     | [ADR 0005](../adr/0005-proveedores-de-notificacion.md) |
| Proveedor de email                         | sistema externo    | Canal de notificaciones; Resend o Brevo                                               | [ADR 0005](../adr/0005-proveedores-de-notificacion.md) |
| Google Calendar                            | sistema externo    | Sincronización condicional, sin datos personales en el evento                         | PA-2.7                                                 |
| Vercel                                     | plataforma externa | Aloja frontend y API; su proxy sobrescribe `X-Forwarded-For`                          | RN-0.23, PA-0.2                                        |

## Requisitos funcionales

| RF      | Descripción                                                                                   | Etapa | CA/HU                                  | Spec                                                             |
| ------- | --------------------------------------------------------------------------------------------- | ----- | -------------------------------------- | ---------------------------------------------------------------- |
| RF-0.1  | Autenticar JWT, resolver membresías, tenant, roles y profesional en contexto RLS              | 0     | RT-0.1/0.2; HU-0.1 a HU-0.3            | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-0.2  | Exponer sesión, tenant actual, liveness y readiness con configuración segura                  | 0     | RT-0.7; HU-0.5, HU-0.12                | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-0.3  | Uniformar problem+json, validación, paginación, documentación HTTP y contrato verificado      | 0     | RT-0.3/0.4; HU-0.6 a HU-0.8            | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-0.4  | Aplicar rate limits por IP/usuario, idempotencia e IP de cliente no falsificable              | 0     | RT-0.6; HU-0.11, HU-0.14               | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-0.5  | Mantener RLS, contexto sistema interno y auditoría atómica de operaciones sensibles           | 0     | RT-0.5/0.8; HU-0.4, HU-0.9, HU-0.10    | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-0.6  | Imponer arquitectura por capas verificable                                                    | 0     | RT-0.9; HU-0.13                        | [etapa 0](../specs/etapa-0-fundacion-arquitectura.md)            |
| RF-1.1  | Gestionar legajos: listado restringido, alta, edición y cambio de habilitación                | 1     | CA-1.1, CA-1.2; HU-1.1 a HU-1.3        | [etapa 1](../specs/etapa-1-legajos-y-credencial.md)              |
| RF-1.2  | Administrar tipos de documento, presentados y cálculo de faltantes                            | 1     | CA-1.3; HU-1.4 a HU-1.6                | [etapa 1](../specs/etapa-1-legajos-y-credencial.md)              |
| RF-1.3  | Emitir, revocar, imprimir datos y verificar credencial QR minimizada                          | 1     | CA-1.4; HU-1.7 a HU-1.9, HU-1.13       | [etapa 1](../specs/etapa-1-legajos-y-credencial.md)              |
| RF-1.4  | Permitir al profesional leer su legajo resumido, faltantes y credencial                       | 1     | CA-1.1, CA-1.4; HU-1.14, HU-1.15       | [etapa 1](../specs/etapa-1-legajos-y-credencial.md)              |
| RF-1.5  | Importar planillas conciliadas en simulación/aplicación, con resoluciones y auditoría         | 1     | CA-1.5; HU-1.10, HU-1.11               | [etapa 1](../specs/etapa-1-legajos-y-credencial.md)              |
| RF-2.1  | Publicar profesionales con agenda y disponibilidad calculada                                  | 2     | CA-2.1; HU-2.1, HU-2.2                 | [etapa 2](../specs/etapa-2-agenda-de-turnos.md)                  |
| RF-2.2  | Reservar turno público con DNI, idempotencia, tope, ventana y exclusión de solape             | 2     | CA-2.1, CA-2.2; HU-2.3 a HU-2.5        | [etapa 2](../specs/etapa-2-agenda-de-turnos.md)                  |
| RF-2.3  | Operar agenda propia: horarios, bloqueos, turnos, historial, cancelación y reprogramación     | 2     | CA-2.1, CA-2.3; HU-2.6 a HU-2.9        | [etapa 2](../specs/etapa-2-agenda-de-turnos.md)                  |
| RF-2.4  | Enviar recordatorios, procesar webhook Confirmo y, si se confirma, sincronizar Calendar       | 2     | CA-2.4, CA-2.5; HU-2.10 a HU-2.12      | [etapa 2](../specs/etapa-2-agenda-de-turnos.md)                  |
| RF-2.5  | Permitir flujo móvil corto de tres llamadas públicas                                          | 2     | CA-2.6; HU-2.13                        | [etapa 2](../specs/etapa-2-agenda-de-turnos.md)                  |
| RF-3.1  | Publicar padrón minimizado de habilitados y búsqueda exacta por matrícula                     | 3     | CA-3.1, CA-3.4; HU-3.1, HU-3.2         | [etapa 3](../specs/etapa-3-portal-publico.md)                    |
| RF-3.2  | Publicar autoridades, legislación, cursos y eventos visibles al público                       | 3     | CA-3.1, CA-3.3; HU-3.3, HU-3.6, HU-3.7 | [etapa 3](../specs/etapa-3-portal-publico.md)                    |
| RF-3.3  | Administrar el ciclo de publicación de contenidos por presidencia/secretaría                  | 3     | CA-3.2; HU-3.4, HU-3.5                 | [etapa 3](../specs/etapa-3-portal-publico.md)                    |
| RF-4.1  | Buscar/crear pacientes por documento y abrir una historia por paciente-profesional            | 4     | CA-4.1; HU-4.1 a HU-4.4                | [etapa 4](../specs/etapa-4-historia-clinica.md)                  |
| RF-4.2  | Registrar entradas append-only con nota y fichas, ver historia completa y corregir sin editar | 4     | CA-4.1, CA-4.2; HU-4.5, HU-4.6, HU-4.8 | [etapa 4](../specs/etapa-4-historia-clinica.md)                  |
| RF-4.3  | Restringir la historia al profesional propio y auditar lecturas y escrituras                  | 4     | CA-4.3; HU-4.7, HU-4.9                 | [etapa 4](../specs/etapa-4-historia-clinica.md)                  |
| RF-4A.1 | Consultar catálogos versionados de códigos CIE-10 y zonas corporales                          | 4A    | CA-4A.1, CA-4A.2; HU-4A.1, HU-4A.2     | [anexo 4A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| RF-4A.2 | Registrar afecciones con zona, código asignable, lateralidad, severidad e idempotencia        | 4A    | CA-4A.1; HU-4A.3, HU-4A.4              | [anexo 4A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| RF-4A.3 | Listar vigentes agrupadas/filtradas y propagar cambios por SSE en menos de 5 segundos         | 4A    | CA-4A.2, CA-4A.3; HU-4A.5, HU-4A.8     | [anexo 4A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| RF-4A.4 | Restringir afecciones al profesional dueño y auditar sin contenido clínico                    | 4A    | CA-4A.4; HU-4A.7, HU-4A.9              | [anexo 4A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| RF-4A.5 | Actualizar, resolver o anular mediante eventos sin editar ni borrar; versionar catálogo       | 4A    | CA-4A.5; HU-4A.6, HU-4A.10, HU-4A.11   | [anexo 4A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| RF-5.1  | Registrar y listar movimientos append-only y calcular resumen exacto de fondos                | 5     | CA-5.1; HU-5.1 a HU-5.4, HU-5.10       | [etapa 5](../specs/etapa-5-gestion-economica.md)                 |
| RF-5.2  | _Etapa 6, planificada:_ registrar cuotas por asociado, consultarlas y auditar sus cambios     | 6     | CA-6.1, CA-6.2 (planificados)          | [etapa 6](../specs/etapa-6-cuotas-y-auditoria.md)                |
| RF-5.3  | Importar movimientos conciliados con validación operativa                                     | 5     | CA-5.3; HU-5.9                         | [etapa 5](../specs/etapa-5-gestion-economica.md)                 |

## Requisitos no funcionales

| RNF    | Categoría             | Requisito                                                                                                                                                                                                                 | Fuente                      |
| ------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| RNF-1  | Seguridad             | RLS por tenant con `FORCE`; en historias además profesional propio; políticas por rol planificadas                                                                                                                        | Migración inicial; specs §6 |
| RNF-2  | Seguridad             | Todo handler declara `@Publico()` o `@Roles(...)`; deny by default                                                                                                                                                        | RN-0.6                      |
| RNF-3  | Seguridad             | JWT ES256/RS256 con JWKS, issuer/audience/exp y cache ≤ 10 min; nunca `user_metadata`                                                                                                                                     | RN-0.7                      |
| RNF-4  | Seguridad             | `TRUST_PROXY` por saltos o CIDR, nunca `true`; Vercel usa 1; solo `req.ip` identifica al cliente                                                                                                                          | RN-0.23                     |
| RNF-5  | Seguridad             | Solo verificación, disponibilidad y reserva se llaman directo desde el navegador, con CORS por lista, sin credenciales, preflight limitado y control real por throttler; padrón y contenidos los pide el servidor de Next | RN-0.37                     |
| RNF-6  | Privacidad y legal    | Ley 25.326: finalidad, minimización, seguridad, confidencialidad, transferencia y derechos                                                                                                                                | Specs §9                    |
| RNF-7  | Privacidad y legal    | Ley 26.529: confidencialidad de historia, copia al paciente y conservación mínima de 10 años                                                                                                                              | Etapa 4 §5/§9               |
| RNF-8  | Rendimiento           | `GET /v1/auth/me` p95 ≤ 150 ms sin refetch JWKS; `GET /health/ready` p95 ≤ 100 ms                                                                                                                                         | Etapa 0 §10                 |
| RNF-9  | Rendimiento           | Etapa 1: lecturas p95 ≤ 300 ms, escrituras ≤ 500 ms, verificación pública ≤ 250 ms                                                                                                                                        | Etapa 1 §10                 |
| RNF-10 | Rendimiento           | Etapa 2: disponibilidad 14 días p95 ≤ 400 ms, reserva ≤ 500 ms, agenda ≤ 300 ms                                                                                                                                           | Etapa 2 §10                 |
| RNF-11 | Rendimiento           | Etapa 3: padrón y contenidos p95 ≤ 200 ms con cache; etapa 4: historia con 50 entradas ≤ 300 ms y escritura ≤ 500 ms                                                                                                      | Etapas 3 y 4 §10            |
| RNF-12 | Rendimiento           | Anexo 4A: `GET afecciones` p95 < 200 ms con 500 eventos; catálogos p95 < 100 ms; evento visible en otro cliente < 5 s                                                                                                     | Anexo 4A §13                |
| RNF-13 | Rendimiento/exactitud | Etapa 5: listados p95 ≤ 300 ms, alta/resumen ≤ 500 ms; resumen exacto con tolerancia cero                                                                                                                                 | Etapa 5 §10                 |
| RNF-14 | Disponibilidad        | 99,5 % mensual propuesta para API y superficies públicas; valores definitivos en PA-0.9                                                                                                                                   | Specs §10                   |
| RNF-15 | Auditoría             | 100 % de operaciones sensibles en la misma transacción; detalle solo con nombres de campos, sin valores ni montos                                                                                                         | RN-0.21, RN-5.10            |
| RNF-16 | Rate limits           | `global` 120/min; `publico` 60/min; `verificacion` 20/min y 300/día; `reserva` 5/min y 20/día; `auth` 30/min; `webhook` 300/min                                                                                           | RN-0.22                     |
| RNF-17 | Observabilidad        | Una línea JSON por request, sin cuerpos ni datos personales ni montos; errores problem+json                                                                                                                               | RN-0.20                     |
| RNF-18 | Backups               | Ventana de restauración de Neon, respaldo lógico cifrado externo y prueba trimestral                                                                                                                                      | Etapa 0 §10, ADR 0008       |
| RNF-19 | Cadena de suministro  | Lockfile, edad mínima, revisión, auditoría en CI, actions por SHA y colector de riesgo                                                                                                                                    | Etapa 0 §9                  |
| RNF-20 | Mantenibilidad        | Módulos por capas controller/service/repository con verificación de imports                                                                                                                                               | ADR 0007                    |
| RNF-21 | Contrato              | OpenAPI contract-first; Swagger y Scalar generan documento equivalente verificado en CI                                                                                                                                   | ADR 0009                    |
| RNF-22 | Concurrencia          | N reservas del mismo hueco producen exactamente 1 éxito                                                                                                                                                                   | Etapa 2 §10                 |
| RNF-23 | Tiempo real           | SSE sin datos clínicos: sondeo cada 2 s, heartbeat 25 s, máximo 3 streams por usuario y vida 15 min                                                                                                                       | ADR 0011, anexo 4A          |

## Modelo de dominio

```mermaid
classDiagram
class Tenant
class Membresia
class Profesional {
  nombreCompleto
  matricula
  estadoHabilitacion
}
class TipoDocumento {
  codigo
  nombre
  obligatorio
}
class Documento {
  estado
  anio
}
class Credencial {
  emitidaEn
  revocadaEn
}
class Paciente {
  documento
  nombreCompleto
}
class Horario {
  diaSemana
  horaInicio
  horaFin
  duracionTurnoMinutos
}
class Bloqueo {
  inicio
  fin
}
class Turno {
  inicio
  fin
  estado
  origen
}
class Ocupacion {
  inicio
  fin
  origen
}
class Notificacion {
  canal
  plantilla
  estado
}
class Contenido {
  tipo
  titulo
  publicado
}
class HistoriaClinica
class EntradaHistoria {
  nota
}
class FichaGrafica {
  zona
  detalle
}
class Afeccion {
  estado
  lateralidad
  severidad
}
class CatalogoVersion {
  sistema
  edicion
  activa
}
class CatalogoCodigo {
  codigo
  grupo
  asignable
}
class CatalogoZona {
  codigo
  region
  vista
}
class Movimiento {
  tipo
  concepto
  fecha
}
class Cuota {
  <<Etapa 6 – planificada>>
  periodo
  estado
}
class Auditoria {
  accion
  recurso
}

Tenant "1" -- "0..*" Membresia : contiene
Tenant "1" -- "0..*" Profesional : agrupa
Tenant "1" -- "0..*" TipoDocumento : define
Tenant "1" -- "0..*" Paciente : registra
Tenant "1" -- "0..*" Contenido : publica
Tenant "1" -- "0..*" Movimiento : contabiliza
Tenant "1" -- "0..*" Auditoria : conserva
TipoDocumento "1" -- "0..*" Documento : clasifica
Profesional "1" -- "0..*" Documento : presenta
Profesional "1" -- "0..*" Credencial : recibe
Profesional "1" -- "0..*" Horario : define
Profesional "1" -- "0..*" Bloqueo : bloquea
Profesional "1" -- "0..*" Turno : atiende
Paciente "1" -- "0..*" Turno : reserva
Turno "0..1" -- "0..1" Ocupacion : ocupa
Bloqueo "0..1" -- "0..1" Ocupacion : ocupa
Turno "1" -- "0..*" Notificacion : dispara
Paciente "1" -- "0..*" HistoriaClinica : tiene
Profesional "1" -- "0..*" HistoriaClinica : escribe
HistoriaClinica "1" -- "0..*" EntradaHistoria : contiene
EntradaHistoria "1" -- "0..*" FichaGrafica : dibuja
EntradaHistoria "0..1" -- "0..*" EntradaHistoria : corrige
HistoriaClinica "1" -- "0..*" Afeccion : registra
CatalogoVersion "1" -- "1..*" CatalogoCodigo : publica
CatalogoCodigo "1" -- "0..*" Afeccion : clasifica
CatalogoZona "1" -- "0..*" Afeccion : ubica
Profesional "1" -- "0..*" Cuota : debe (etapa 6)
```

Notas conceptuales:

- `Libre` no aparece como clase persistida: es el resultado de horario menos ocupaciones (RN-2.1).
- Una afección conceptual es el linaje de eventos; el almacenamiento es append-only en `afecciones_eventos`.
- No se dibuja relación `Movimiento` ↔ `Cuota`: la vinculación es una posibilidad abierta por PA-6.1 (etapa 6, planificada), no una FK aplicada. `Cuota` está dibujada como clase de la etapa 6: no se implementa ni tiene registros.
- La multiplicidad de credencial vigente es como máximo 1 por profesional, aunque el historial puede tener muchas revocadas.

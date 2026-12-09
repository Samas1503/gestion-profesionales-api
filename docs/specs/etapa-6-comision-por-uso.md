# Etapa 6 — Comisión por uso del sistema

> **Planificada — no implementar hasta su aprobación (~1 año).**

Estado: planificada, sin implementar. Fecha: 2026-12-08.

## 1. Qué es esta etapa

Decisión del responsable (2026-12-08): lo que queda para unos 12 meses después de la puesta en marcha es el cobro al que tiene derecho el desarrollador por el uso del sistema, es decir, la comisión comercial por el servicio.

Dos respuestas del responsable del mismo día cierran las preguntas iniciales:

- **PA-6.1 resuelta.** «Uso» es el cobro de una cuota por asociado para poder usar el sistema: una suscripción de plataforma por asociado activo. Se replica a los usuarios de otras instituciones que usen el sistema, es decir, a los asociados de cada tenant.
- **PA-6.2 resuelta.** El reporte lo consulta solo el responsable, como administrador de la plataforma. Nunca lo ven los usuarios de un tenant (presidencia, tesorería, secretaría, profesionales).

Este documento es solo un plan funcional. No hay código, tablas, endpoints, migraciones, seeds ni tareas de implementación. No se documentan porcentajes, importes, precios ni condiciones contractuales.

## 2. Alcance funcional previsto

### 2.1 Conteo de asociados activos facturables

- Por cada tenant y por cada período se cuenta la cantidad de asociados activos facturables.
- El resultado es un conteo agregado: cuántos asociados del tenant estaban activos en el período. No es un listado de personas ni lleva datos personales.
- Qué significa «activo» todavía no está definido (PA-6.3). Qué es un «período» tampoco (PA-6.4).

### 2.2 Concepto de arancel configurable por tenant

- Cada tenant puede tener configurado un concepto de arancel por asociado activo. Es un dato de configuración, no un valor escrito en el código ni en la documentación.
- Este repositorio no guarda ni muestra ningún valor de ese arancel.
- Cómo se calcula el total (asociados activos por arancel) es una operación aritmética; el valor del arancel vive fuera del repositorio.

### 2.3 Diferencia con las cuotas del Colegio (etapa 5)

| Tema                | Cuotas del Colegio (etapa 5)                               | Comisión por uso (etapa 6, planificada)                                |
| ------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| Quién paga          | El asociado, al Colegio                                    | El tenant (por ejemplo, el Colegio), al desarrollador de la plataforma |
| Por qué concepto    | La cuota social o profesional del Colegio                  | El derecho a usar el sistema, por asociado activo                      |
| Quién registra y ve | Tesorería del tenant                                       | Solo el administrador de la plataforma                                 |
| Dónde vive          | Tabla `cuotas` y pantallas de tesorería, dentro del tenant | Reporte de plataforma, fuera del alcance de los tenants                |

Las dos cosas usan la palabra «cuota» en el lenguaje cotidiano. Para evitar confusión, en esta spec la etapa 6 se llama «comisión por uso» y la cuota del Colegio sigue siendo la de la etapa 5. Ninguna de las dos depende de la otra, y registrar una no crea ni modifica la otra.

### 2.4 Encaje en el modelo multi-tenant

- Cada institución es un tenant. El conteo se hace por tenant, así que la comisión se aplica igual al Colegio de Podólogos y a cualquier otra institución que use la plataforma.
- El aislamiento por RLS de los tenants no cambia. Los datos que usa el reporte son agregados por tenant; el administrador de la plataforma no necesita leer legajos ni datos personales para obtener el conteo.
- El Colegio de Podólogos es el primer tenant, no un caso especial: la regla es la misma para todos.

## 3. Acceso: solo el administrador de la plataforma

### 3.1 Rol de plataforma

- Hoy no existe un rol de administrador de plataforma. La pregunta abierta «Quién crea tenants en la plataforma» ya lo señala: «No hay rol de administrador de plataforma».
- Los roles de `membresias` (`presidencia`, `secretaria`, `tesoreria`, `comision`, `profesional`, `paciente`) son todos roles dentro de un tenant. El administrador de la plataforma no es uno de ellos, porque un rol de tenant no debe poder ver datos de otros tenants.
- Se propone un rol nuevo, `administrador_plataforma`, fuera del alcance de la RLS por tenant. Su forma de identificarse (tabla propia de administradores de plataforma, claim de servidor o lista de usuarios) se decide al aprobar la etapa (PA-6.6). No se agrega al CHECK de `membresias`.
- `sistema` ya existe como contexto de ejecución interno y tampoco es un rol de `membresias`. El rol de plataforma es distinto: es una persona que consulta, no un proceso interno.

### 3.2 Control de acceso

- El reporte solo lo consulta `administrador_plataforma`.
- Cualquier usuario de un tenant, tenga el rol que tenga (presidencia, tesorería, secretaría, comisión, profesional, paciente) y el público, recibe `403 SIN_PERMISO`. La respuesta no revela si el reporte existe.
- El frontend de cada tenant no muestra enlaces, menús ni rutas hacia el reporte.
- El rol de plataforma no se obtiene por membresía de un tenant ni por `user_metadata`. Si se usara un claim, va en datos que solo escribe el servidor.

### 3.3 Auditoría del acceso al reporte

- Cada consulta al reporte y cada intento rechazado queda registrado: quién, cuándo, qué tenant o período se consultó y el resultado (permitido o denegado).
- El registro no guarda valores de arancel ni importes. Sigue RN-0.21: solo nombres de campos y datos de contexto.
- La tabla `auditoria` de la etapa 0 exige `tenant_id NOT NULL` y RLS por tenant. Un evento de plataforma puede no pertenecer a un tenant, o abarcar varios. Al aprobar la etapa se decide si esa tabla admite eventos sin tenant o si se crea un registro de auditoría de plataforma aparte (PA-6.8). No se modifica nada ahora.

### 3.4 Los tenants no lo ven

- Ninguna ruta, pantalla, exportación ni notificación del tenant muestra la comisión por uso.
- Las cuotas del Colegio de la etapa 5 no cambian por esta etapa.

## 4. Modelo de datos propuesto (planificado, no crear)

Esbozo solo para orientar una etapa futura. Ninguna tabla se crea ahora y ninguna migración se toca.

```mermaid
erDiagram
  TENANTS ||--o{ COMISION_USO_PERIODOS : "se cuenta (planificado)"
  TENANTS ||--o| COMISION_USO_CONFIGURACION : "tiene (planificado)"
  COMISION_USO_PERIODOS {
    uuid id PK
    uuid tenant_id FK
    text periodo "formato abierto PA-6.4"
    integer asociados_activos "conteo agregado"
    timestamptz calculado_en
  }
  COMISION_USO_CONFIGURACION {
    uuid tenant_id PK
    text concepto "sin valores en el repo"
  }
```

- `COMISION_USO_CONFIGURACION` guarda el concepto por tenant; su valor no se documenta aquí.
- Estas tablas, si existieran, no tendrían política de lectura para `app_user` con contexto de tenant: solo el rol de plataforma las leería. La forma técnica se decide al aprobar la etapa.

## 5. Fuera de alcance

- Las cuotas de los asociados: se registran en la etapa 5.
- Cualquier tabla, endpoint, pantalla o rol nuevo antes de la aprobación.
- Cobro en línea o pasarela de pago (PA-6.5).
- Porcentajes, importes, precios y condiciones contractuales.

## 6. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Las preguntas PA-6.3 a PA-6.8 cerradas.
3. Una spec completa con historias, criterios, modelo y contrato, escrita en ese momento.

## 7. Preguntas abiertas

- PA-6.1 y PA-6.2: resueltas (ver sección 1).
- PA-6.3 a PA-6.8: ver [preguntas abiertas](../preguntas-abiertas.md), sección «Comisión por uso (etapa 6, planificada)».

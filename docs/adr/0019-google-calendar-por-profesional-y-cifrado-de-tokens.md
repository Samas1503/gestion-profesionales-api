# ADR 0019 — Google Calendar por profesional y cifrado de tokens

- Estado: aceptada
- Fecha: 2026-12-09

## Contexto

La etapa 2 exige reflejar turnos en Google Calendar, pero PA-2.7 dejaba abierto si existiría una cuenta del Colegio o una cuenta por profesional y qué datos tendría el evento. La integración necesita conservar credenciales OAuth de larga vida para sincronizar en segundo plano. Se evaluó usar DNI/matrícula o hashes derivados de esos datos como material criptográfico, pero eso no sirve: un hash es irreversible, el token debe poder descifrarse para usarlo y esos identificadores personales tienen baja entropía, pueden ser conocidos y pueden corregirse.

## Decisión

- PA-2.7 queda resuelta: la conexión de Google Calendar es opcional y por profesional. No se crea una cuenta del Colegio ni una cuenta compartida.
- Se usa OAuth 2.0 de Google con PKCE y `state` de un solo uso. Nunca se piden ni guardan contraseñas de Google.
- La aplicación crea un calendario secundario propio dentro de la cuenta del profesional y para Calendar solicita solo `https://www.googleapis.com/auth/calendar.app.created`. No escribe en el calendario principal ni lee calendarios ajenos. También solicita `openid email`, sin `profile`, únicamente para mostrar al propio profesional qué cuenta conectó; Google no se usa como Auth de la plataforma. Usar un scope de Calendar más amplio exigiría una ADR nueva.
- La sincronización es unidireccional base → Google. La base es la fuente de verdad; cambios hechos directamente en Google no se importan.
- El evento lleva exactamente `Turno` como título, inicio, fin y zona horaria. No lleva nombre, documento, teléfono, motivo, especialidad, asistentes ni datos clínicos.
- Los refresh tokens se cifran con envelope encryption: DEK aleatoria por conexión, AES-256-GCM con nonce único y AAD ligado a tenant/usuario/conexión/proveedor/tipo de secreto. La DEK se envuelve con una KEK fuera de la base. Los access tokens son efímeros y no se persisten: se usan solo en memoria durante el callback o una corrida del worker.
- En producción la KEK debe estar en un KMS o secret manager. Una clave maestra por variable de entorno solo es aceptable para desarrollo/tests. El proveedor concreto queda en PA-2.10 porque depende del secret manager de la infraestructura final.
- Queda prohibido derivar claves de DNI, matrícula, email o hashes de esos datos. Si se deriva contexto, se usa HKDF desde una clave maestra con contexto técnico interno.
- Al desconectar, se revoca el token en Google como primera medida y se elimina la copia operativa del material cifrado. Si la revocación falla de forma transitoria, el ciphertext puede retenirse como máximo 24 horas solo para reintentar esa revocación, nunca para sincronizar. No se borra automáticamente el calendario del usuario ni sus eventos existentes.
- El diseño detallado, modelo de datos, endpoints, reintentos, RLS, auditoría y tests quedan en [el anexo de Google Calendar de la etapa 2](../specs/etapa-2-anexo-google-calendar.md).

## Consecuencias

- La etapa 2 puede diseñar su contrato con endpoints de conexión/callback/desconexión sin esperar otra decisión de alcance.
- La implementación sigue fuera de la fase 1; no hay endpoints, migraciones ni cliente de Google todavía.
- `integracion.conectar` sigue siendo permiso propio del profesional y cubre conectar, consultar estado, reconectar y desconectar.
- La salida a producción de esta integración queda bloqueada hasta cerrar PA-2.10 y configurar el proyecto/pantalla OAuth de Google.
- Los respaldos pueden contener ciphertext histórico según su retención, pero no tokens en claro; la revocación y la custodia separada de la KEK reducen el impacto.
- La privacidad del evento es un requisito de seguridad: agregar datos del paciente al evento sería una regresión y exigiría revisar esta decisión.

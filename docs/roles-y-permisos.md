# Roles y permisos

La propuesta define los roles. La matriz de abajo no cierra lo que la propia propuesta deja abierto. Esas celdas dicen **A definir**.

No hay un rol `admin_colegio` en la base. En la conversación, "admin del colegio" agrupa a presidencia, secretaría y tesorería. El reparto entre esos tres no está fino.

Códigos: `presidencia`, `secretaria`, `tesoreria`, `comision`, `profesional`, `paciente`. El público no tiene código.

Una misma persona podría tener más de un rol (la base lo permite). Si eso no se quiere, es un cambio de restricción. Pregunta abierta.

## Qué dice la propuesta sobre cada uno

| Rol                      | Función que la propuesta les asigna                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Presidencia y secretaría | Gestionar legajos, mantener el portal, administrar cursos y eventos                                                     |
| Tesorería                | Ver legajos, controlar documentación y, en la etapa 5, fondos, recaudación y gastos                                     |
| Comisión                 | Consultar información del Colegio, según permisos que se definan                                                        |
| Profesional matriculado  | Presentar y actualizar su documentación, gestionar su agenda y las historias de sus pacientes, acceder a capacitaciones |
| Paciente                 | Pedir turno de forma simple y recibir el recordatorio por WhatsApp                                                      |
| Público                  | Verificar el QR, ver habilitados, autoridades, legislación y capacitaciones                                             |

La propuesta, además, anota como punto a definir qué información ve la comisión y qué información ven los matriculados. Por eso varias celdas del profesional y de la comisión quedan abiertas aunque la tabla de roles ya les asigne alguna función.

## Matriz

Valores: **Sí** (la propuesta lo pide), **No** (no hay función asignada y el dato es sensible), **Propio** (solo lo suyo, cuando el criterio ya lo dice), **A definir**.

| Acción                                              | Presidencia | Secretaría | Tesorería | Comisión  | Profesional | Paciente | Público   |
| --------------------------------------------------- | ----------- | ---------- | --------- | --------- | ----------- | -------- | --------- |
| Entrar con cuenta a los legajos                     | Sí          | Sí         | Sí        | A definir | A definir   | No       | No        |
| Ver documentación presentada y faltante de todos    | Sí          | Sí         | Sí        | A definir | A definir   | No       | No        |
| Presentar la documentación propia                   | A definir   | A definir  | A definir | A definir | Sí          | No       | No        |
| Emitir o revocar la credencial                      | Sí          | Sí         | A definir | A definir | No          | No       | No        |
| Verificar un QR                                     | Sí          | Sí         | Sí        | Sí        | Sí          | Sí       | Sí        |
| Ver el padrón de habilitados                        | Sí          | Sí         | Sí        | Sí        | Sí          | Sí       | Sí        |
| Publicar cursos, eventos, autoridades y legislación | Sí          | Sí         | A definir | A definir | No          | No       | No        |
| Ver cursos y eventos publicados                     | Sí          | Sí         | Sí        | Sí        | Sí          | Sí       | Sí        |
| Configurar horarios y bloqueos                      | A definir   | A definir  | A definir | A definir | Sí          | No       | No        |
| Ver la agenda y quién reservó                       | A definir   | A definir  | A definir | A definir | Sí          | Propio   | No        |
| Reservar con DNI                                    | No          | A definir  | A definir | No        | A definir   | Sí       | A definir |
| Recibir recordatorio y confirmar o reprogramar      | No          | No         | No        | No        | No          | Sí       | No        |
| Crear y leer historia clínica                       | No          | No         | No        | No        | Propio      | No       | No        |
| Marcar la ficha gráfica                             | No          | No         | No        | No        | Propio      | No       | No        |
| Registrar ingresos y gastos                         | A definir   | A definir  | Sí        | A definir | No          | No       | No        |
| Ver estado de cuotas                                | A definir   | A definir  | Sí        | A definir | A definir   | No       | No        |

"Reservar con DNI" está en Sí para el paciente porque el criterio de la etapa 2 es que una persona pide el turno con el DNI. Si esa persona no tiene cuenta, el rol `paciente` no hace falta para reservar: la ruta es pública y acotada. Qué ve después un paciente con cuenta, y si secretaría carga turnos en nombre de otro, está abierto. La celda Público en esa fila queda abierta por eso: la reserva no pide sesión, pero tampoco está dicho que cualquier visita anónima sea el modelo final.

La historia clínica está en No para el resto de los roles porque el criterio de aceptación dice que solo el profesional autorizado accede a la de sus pacientes. La RLS ya sigue esa lectura. No está dicho si tesorería o secretaría tienen un acceso de auditoría. Hasta que se diga, no lo tienen.

## Qué hace la base hoy

- Aísla por tenant a `app_user`.
- En historia clínica, entradas y fichas, además exige el profesional del contexto.
- No distingue presidencia de tesorería. Eso lo tiene que hacer la API cuando el guard exista, y después conviene bajarlo a RLS.
- `app_user` no puede insertar tenants ni membresías, ni modificar o borrar movimientos, ni borrar historias.

Hasta que el guard esté puesto, ninguna de estas filas se cumple en HTTP: las rutas responden 501 y ni siquiera miran el rol.

## Rol de plataforma (etapa 6, planificada)

No hay un rol de administrador de plataforma hoy. Para el reporte de comisión por uso se propone `administrador_plataforma`, fuera de `membresias` y de la RLS por tenant. Solo ese rol consulta el reporte entre instituciones y crea o edita contratos y facturas de plataforma. Según PA-6.7 (resuelta el 2026-12-08), la institución ve sus propios contratos y sus facturas mensuales con el detalle por asociado: dentro del tenant los ven `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion`, en solo lectura y bajo la RLS del tenant. `comision`, `profesional` y `paciente`, y el público, reciben `403 SIN_PERMISO`. Toda consulta queda auditada.

Identificación (PA-6.6, resuelta el 2026-12-08): con roles en la base de datos. Tabla de roles de plataforma `roles_plataforma` (planificada), sin `tenant_id` y fuera de `membresias`, consultada con `app.es_administrador_plataforma()`. Sus acciones se auditan igual que las de todos los roles, en `auditoria_plataforma` (PA-6.8).

Administrador de la institución (planificado): `administrador_institucion`, rol de tenant en `membresias`. Junto con `secretaria` (el secretario/encargado de la institución), valida el registro de los usuarios; solo los usuarios validados así cuentan como activos para la comisión por uso. También ve los contratos y las facturas de su institución, en solo lectura y auditado (confirmado por el responsable el 2026-12-08). Además envía solicitudes de alta de socios, que solo `administrador_plataforma` aprueba o rechaza. Designa directamente al personal administrativo de su institución (por ejemplo `secretaria` o `tesoreria`), sin solicitud ni aprobación de plataforma; las cuentas de personal no se facturan salvo que la persona también sea socia (2026-12-08). Ver [spec etapa 6](specs/etapa-6-comision-por-uso.md).

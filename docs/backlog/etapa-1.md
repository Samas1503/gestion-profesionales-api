# Backlog — Etapa 1, legajos y credencial

Issues chicos, en el orden en que destrababan el criterio de aceptación. Ninguno está hecho.

- [ ] Validar el JWT de Supabase y cargar la membresía. Ignorar `user_metadata`.
- [ ] Fijar `app.current_tenant_id` en la transacción con `app_user`.
- [ ] Alta y edición del legajo con nombre, matrícula y estado de habilitación.
- [ ] Listado de documentación presentada y faltante, y listado de quienes no presentaron un tipo obligatorio.
- [ ] Carga conciliada desde las planillas, con conflictos para revisar con el Colegio. Ver [migración](../migracion-de-datos.md).
- [ ] Emisión del token de credencial y `GET /v1/verificacion/{token}` con el mínimo de campos.
- [ ] Dejar el guard prendido antes de cualquier despliegue con datos reales.

Criterios: [etapa 1](../roadmap/etapa-1-legajos-y-credencial.md).

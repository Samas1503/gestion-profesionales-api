---
name: cerebro
description: Use at the start and end of every work session in this repo. Read docs/CEREBRO.md, docs/AGENT.md and docs/GLOSARY.md before making changes; before finishing, update the state, the decision log and the session log in the cerebro. Keep those notes short and never store secrets, prices or personal data.
---

# Cerebro

Usala al inicio y al final de cada sesión de trabajo en este repositorio. La versión canónica de esta skill es `.devin/skills/cerebro/SKILL.md`.

## Al empezar

1. Leé [docs/CEREBRO.md](../../../docs/CEREBRO.md), [docs/AGENT.md](../../../docs/AGENT.md) y [docs/GLOSARY.md](../../../docs/GLOSARY.md).
2. Si el trabajo toca código, la demo o la fase 1, leé también [docs/plan-fase-1.md](../../../docs/plan-fase-1.md) y la spec de la etapa afectada en `docs/specs/`.
3. Si el cambio toca el contrato o el frontend del Colegio, mirá el cerebro de [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) (`docs/CEREBRO.md` en ese repo). No lo dupliques: el contrato compartido es `docs/openapi/v1.yaml`.
4. No arranques una etapa que el cerebro marca como no iniciada salvo que el pedido sea implementarla.
5. El cerebro es un índice corto, no la fuente completa: antes de decidir, verificá el estado real en código, migraciones, specs y tests.

## Al cerrar

En el mismo cambio, si moviste estado, decisiones o próximo paso:

1. Actualizá el estado y el código en `docs/CEREBRO.md`. Dejalo corto: enlazá al ADR, al plan o a la spec, no los copies.
2. Si tomaste una decisión de arquitectura, agregá una línea en el registro de decisiones con la fecha y el ADR correspondiente.
3. Agregá una entrada fechada en **Bitácora de sesiones**: qué se hizo y qué quedó pendiente. Una entrada, no un diario.
4. Si apareció un requisito que los documentos no respaldan, va a `docs/preguntas-abiertas.md`, no al código.
5. Si cambiaste endpoints, DTOs, roles o permisos, el OpenAPI y la documentación vinculada se actualizan en el mismo cambio; si queda una diferencia conocida, registrala explícitamente como pendiente en el cerebro.

## Qué no va en el cerebro

Secretos, precios, aranceles, acuerdos privados, datos personales, planillas ni tokens. El Colegio se nombra como institución. Las personas no.

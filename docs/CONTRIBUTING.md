# Cómo contribuir

## Ramas

Salí de `main` con `tipo/descripcion-corta`.

```text
feat/legajos-listado
fix/rls-credenciales
docs/turno-recordatorios
```

Un agente automático de este entorno puede usar el prefijo `cursor/` que le pide el entorno. El trabajo de una persona no tiene que copiar ese prefijo.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/). Español o inglés, un idioma por mensaje, en imperativo.

```text
feat: lista los legajos del tenant
fix: rechaza el turno solapado con 409
docs: anota la pregunta del recordatorio de 2 h
```

Tipos habituales: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`.

## Pull requests

Van contra `main`. En la descripción: qué cambia, qué etapa toca y cómo se probó (`npm run lint`, `npm test`, `npm run build` y, si hay SQL, `scripts/db-smoke.sh`).

No se mergea con el CI en rojo. Si la sesión cambia arquitectura, estado o una decisión, actualizá [CEREBRO.md](CEREBRO.md) en el mismo PR.

## Qué no entra en un commit

- `.env` ni secretos. El modelo es `.env.example`.
- Precios, aranceles, acuerdos privados.
- Datos personales, planillas del Colegio, tokens de credenciales reales.
- Un requisito que no esté en la propuesta ni en las notas de la reunión. Si hace falta, se agrega a [preguntas abiertas](preguntas-abiertas.md).

## Antes de dar por cerrado un cambio de código

```bash
npm ci
npm run lint
npm run format:check
npm test
npm run build
```

Si el cambio toca `supabase/migrations`, aplicalo en Postgres 16 y corré `bash scripts/db-smoke.sh`. No edites una migración que ya se aplicó en un entorno compartido: sumá otra.

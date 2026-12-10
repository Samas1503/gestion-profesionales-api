# 06 — Componentes y despliegue

Estado: diseño documentado.  
Fecha: 2026-12-08.

## Componentes y despliegue

```mermaid
flowchart LR
  NAV["Navegador"] --> FE["Frontend Next.js en Vercel"]
  NAV -->|"directo: verificación, disponibilidad y reserva"| VP["Proxy de Vercel"]
  FE -->|"API autenticada y rutas públicas cacheadas: padrón, contenidos, profesionales"| VP
  FE --> SSEH["Route handler SSE del frontend"]
  NAV -->|"EventSource con cookie"| SSEH
  SSEH -->|"Authorization agregado en servidor"| VP
  VP -->|"sobrescribe X-Forwarded-For"| API["API NestJS en Vercel Functions runtime Node"]
  API --> NEONP["Neon endpoint pooled DATABASE_URL rol app_user"]
  API --> AUTH["Supabase Auth solo Auth y JWKS"]
  API --> EMAIL["Proveedor de email Resend o Brevo ADR 0005"]
  API --> WA["Proveedor WhatsApp Twilio o Meta ADR 0005"]
  WA -->|"webhook entrante"| API
  API -. "opcional por profesional, diseño cerrado sin implementar" .-> GCAL["Google Calendar"]
  CRON["Cron de la plataforma PA-0.2"] -->|"endpoint interno protegido"| API
  OPS["Operación o migraciones"] --> NEOND["Neon endpoint directo DATABASE_URL_UNPOOLED"]
  NEONP --> NEON["Neon Postgres 18"]
  NEOND --> NEON
  CI["GitHub Actions CI"] --> PGS["Postgres 16/18 service containers"]
  CI --> API

  subgraph NOTAS["Consecuencias abiertas de serverless"]
    N1["NestJS usa runtime Node, no Edge"]
    N2["El rate limit necesita store compartido"]
    N3["El worker de larga vida pasa a cron"]
    N4["Ajuste serverless del pool pg sigue abierto"]
  end
  API -. "PA-0.2" .-> NOTAS
```

Vercel sobrescribe `X-Forwarded-For` con la IP pública del cliente y no reenvía IPs externas, para prevenir spoofing; la API usa `TRUST_PROXY=1` en esa topología. Solo verificación, disponibilidad y reserva se llaman desde el navegador (RN-0.37). Padrón, contenidos públicos y `turnos/profesionales` los pide el servidor de Next, con caché de 60 s o 300 s; esas peticiones salen con la IP del servidor de Next (PA-0.11). Los nombres son variables de entorno; ninguna cadena de conexión aparece en este documento.

## Branches de Neon

```mermaid
flowchart TD
  MAIN["main producción"]
  DEV["dev sin datos reales"]
  PR1["preview/pr-1 hijo de dev"]
  PRN["preview/pr-n hijo de dev"]
  MAIN --> DEV
  DEV --> PR1
  DEV --> PRN
  PR1 -. "nunca hijo de main" .-> MAIN
  PRN -. "nunca hijo de main" .-> MAIN
```

`preview/pr-<n>` se crea desde `dev`, nunca desde `main`. `main` contiene producción y `dev` no contiene datos reales.

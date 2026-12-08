# ADR 0011 — Tiempo real con SSE y sondeo del servidor

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

El mapa corporal debe reflejar en tiempo real las afecciones que registra la profesional, también en otros dispositivos suyos abiertos sobre la misma historia. La base es Neon con pooler (RN-0.15 prohíbe `LISTEN/NOTIFY` y advisory locks de sesión). Las escrituras ya viajan por REST.

## Decisión

- **SSE** (`text/event-stream`) para notificar cambios, con eventos mínimos `{seq, afeccionId, tipo}` sin datos clínicos. El contenido se pide por `GET ...?desde=<seq>`.
- El servidor consulta cada 2 segundos por stream abierto, con índice por `(tenant_id, historia_id, seq)`.
- Reanudación con `Last-Event-ID`. Heartbeat de 25 segundos y duración máxima de 15 minutos.
- Fallback del cliente: sondeo de `GET ...?desde=` cada 5 segundos.
- Límites: 3 streams por usuario, 1 por historia, 6 aperturas por minuto.

## Consecuencias

- Compatible con proxies HTTP y con el pooler: sin `LISTEN/NOTIFY` ni sticky sessions.
- El frontend consume el stream desde su servidor (route handler de Next), que envía `Authorization` y deja el token fuera del navegador; el navegador usa `EventSource` nativo con cookie. Otros clientes usan `fetch` con lectura de stream.
- Con más escala se necesita un bus propio (otra ADR).

## Alternativas descartadas

- WebSocket: canal bidireccional que no hace falta y que complica la autenticación y el balanceo.
- Solo sondeo del cliente: más latencia y más requests; queda como fallback.
- Supabase Realtime: Supabase se mantiene solo para Auth (RN-0.16).
- `LISTEN/NOTIFY`: no funciona con el pooler.

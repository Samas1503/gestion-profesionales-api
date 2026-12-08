# ADR 0001 — NestJS como framework HTTP

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

Este repositorio es la API genérica. El frontend del primer tenant es otra aplicación Next.js (`colegio-podologos-jujuy-web`) que consume `/v1`. El material de referencia del módulo de turnos propone Next.js también para la lógica. Hacía falta un marco con módulos claros (legajos, turnos, historia clínica, finanzas) para que el trabajo de cada etapa entre en una carpeta sin mezclarse con la UI.

Fastify, solo, es un servidor HTTP más chico. NestJS puede usarlo como adaptador más adelante.

## Decisión

El backend se escribe en TypeScript con NestJS 11, sobre su adaptador Express por defecto. Cada área de negocio es un módulo en `src/modules`. La lógica de negocio no vive en el frontend.

## Consecuencias

- Hay un módulo por área, aunque hoy los controladores responden 501.
- Si más adelante el cuello de botella es el HTTP, se puede cambiar el adaptador a Fastify sin reescribir los módulos.
- El despliegue de esta API es independiente del frontend. Dónde se aloja sigue abierto.

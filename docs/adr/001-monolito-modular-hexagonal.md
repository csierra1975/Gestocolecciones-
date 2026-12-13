# 001. Monolito modular con arquitectura hexagonal

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

La aplicación tiene varios contextos (identidad, colecciones, catálogo, metadatos, tipos, medios y, más adelante, comunidad). El equipo es pequeño y el producto debe evolucionar rápido sin acoplarse a frameworks (RNF-01, RNF-02).

## Decisión

Un único despliegue (monolito) dividido en módulos por contexto (`apps/backend/src/modules/*`). Cada módulo tiene `domain`, `application`, `infrastructure` e `interface`; las dependencias apuntan hacia el dominio. Los módulos se comunican solo por su API pública (`index.ts`) o por eventos de dominio. dependency-cruiser hace cumplir estas reglas en CI.

## Alternativas

- Microservicios: exceso de complejidad operativa para el tamaño actual.
- Monolito por capas sin módulos: acopla contextos y dificulta extraer piezas en el futuro.

## Consecuencias

- Positivas: dominio testeable sin red ni BD; un módulo puede extraerse más adelante si hace falta.
- Negativas: más ficheros y composición explícita de dependencias.

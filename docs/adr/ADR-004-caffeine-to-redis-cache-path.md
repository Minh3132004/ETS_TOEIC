# ADR-004: Bounded Caffeine Cache with Spring Cache Abstraction

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Static curriculum catalogs (131 grammar lessons, 2,245 topic words, 1,000 common words, 85 exam papers) are read-heavy and rarely change. Running a separate Redis container on a 3GB shared VPS adds unnecessary RAM overhead and an extra failure point for a single backend instance.

## Decision
- Use **Caffeine** bounded caches (17 named caches, total worst-case footprint < 10 MB) wired via Spring's `@Cacheable` / `@CacheEvict` inside dedicated `StaticContentCacheService` (preventing AOP self-invocation bypass).
- Keep all cache interactions behind Spring's `CacheManager` abstraction so **Tier 2** multi-instance deployments can swap to Redis by replacing only `CacheConfig`.

## Trade-offs
- **Pros:** Sub-microsecond local reads, zero extra container RAM, clean Tier 2 Redis migration path.
- **Cons:** In-memory cache is node-local (acceptable for single-node Tier 1).

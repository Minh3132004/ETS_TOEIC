# ADR-001: Modular Monolith & Infrastructure Layer Separation (Tier 1)

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
The Spring Boot backend contains ~97 Java files spanning 9 learning domains (`auth`, `catalog`, `exam`, `vocab`, `dictation`, `grammar`, `notes`, `analytics`, `admin`) running on a 3GB shared VPS with a ~576 MB container memory budget.

## Decision
1. Retain a **single Spring Boot modular monolith** (no microservices, no Kubernetes).
2. At **Tier 1 (1–3 developers)**, extract infrastructure concerns (`security`, `cache`, `storage`, `mail`, `persistence`, `scheduler`, `observability`) cleanly under `com.etstoeic.infrastructure.*` while keeping business layers tidy under `controller/`, `service/`, `dto/`, `entity/`, `repository/`.
3. Defer full package-by-feature reorganization + ArchUnit enforcement to **Tier 2** when team size reaches ≥ 2–3 concurrent backend engineers.

## Trade-offs
- **Pros:** Zero distributed-systems latency/overhead, < 350 MB steady JVM RSS, minimal churn for a lean team.
- **Cons:** Cross-domain service imports remain possible until ArchUnit rules are added in Tier 2; mitigated via code review and clear dependency rules in `SYSTEM_DESIGN.md`.

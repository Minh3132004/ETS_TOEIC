# Bản Thiết Kế Kiến Trúc Mã Nguồn & Hạ Tầng Production — ETS TOEIC Studio

> **Phiên bản:** v1.0 (Design Proposal — chưa thay đổi mã nguồn)  
> **Đối tượng áp dụng:** Đội ngũ tinh gọn (1–3 kỹ sư) vận hành trên VPS dùng chung 3GB RAM / 20GB Disk (Tier 1) và sẵn sàng mở rộng lên Cloud/Multi-instance (Tier 2).  
> **Cơ sở kiểm tra:** Toàn bộ mã nguồn thực tế `d:\ETS_TOEIC` (97 file Java, 36 file TS/TSX, Flyway `V1–V11`, `Caddyfile`, `docker-compose*.yml`, `.github/workflows/deploy.yml`).

> [!IMPORTANT]
> **Phát hiện thực tế quan trọng từ kiểm tra cấu trúc hiện tại:**
> 1. `frontend/tsconfig.json` đang khai báo `"include": ["src", "../shared/config"]` và `frontend/Dockerfile` chạy `COPY shared ./shared` → mỗi lần build Frontend đang nạp thừa **4,57 MB** dữ liệu seed Backend (`toeic-grammar-lessons.json` 2,31 MB, `toeic-topic-vocab.json` 1,62 MB, `toeic-grammar-roadmap.json` 459 KB, `toeic-1000-common.json` 183 KB) dù Frontend chỉ dùng đúng **8,6 KB** của 3 file contract (`toeic-scoring.json`, `app-constants.json`, `design-tokens.json`).
> 2. 10/36 file Frontend vượt ngưỡng 650–1.374 dòng (đứng đầu là `ToeicGrammarRoadmapPage.tsx` 1.374 dòng, `DictationPage.tsx` 1.215 dòng, `PhationPrimitives.tsx` 1.209 dòng, `ExamPage.tsx` 1.173 dòng, `VocabularyPage.tsx` 983 dòng).
> 3. Cả `backend/Dockerfile` và `backend/Dockerfile.prebuilt` đều đang chạy tiến trình JVM dưới quyền `root`; `.github/workflows/deploy.yml` đang hardcode `DEPLOY_HOST`, `DEPLOY_USER: root`, `SITE_URL` và không có cơ chế rollback image theo version.

---

## 1. Sơ Đồ Kiến Trúc Tổng Thể (Architecture Diagrams)

### 1.1. Kiến trúc Mạng & Hạ tầng (Tier 1 VPS dùng chung → sẵn sàng Tier 2)

```mermaid
flowchart LR
    Client["Trình duyệt / Mobile"] --> CF["Cloudflare DNS & CDN"]

    subgraph R2["Cloudflare R2 Object Storage"]
        R2Pub["Public CDN Bucket (Audio MP3 / Avatars)"]
        R2Priv["Private Backup Bucket (pg_dump .gz · 14d Lifecycle)"]
    end

    Client -->|Audio / Avatar HTTPS| R2Pub

    CF -->|HTTPS 443| Edge["Host Edge Reverse Proxy (TLS · X-Real-IP)"]

    subgraph VPS["ETS TOEIC Docker Stack (Ngân sách ~1.1 GB RAM)"]
        AppCaddy["App Caddy 2 (128m · zstd · trusted_proxies · SPA no-cache)"]
        Backend["Spring Boot 3.4 / Java 21 (576m · non-root · Caffeine Cache)"]
        PG["PostgreSQL 16 (384m · MV + pg_trgm · Flyway V1-V11)"]
        BackupJob["Cron Backup Script (03:30 VN · safe .env parser)"]
    end

    Edge -->|HTTP nội bộ| AppCaddy
    AppCaddy -->|/api/*| Backend
    AppCaddy -->|Static SPA & WebP /media/*| Client
    Backend -->|HikariCP <= 15 conns| PG
    Backend -->|Stream PUT/DELETE SigV4| R2Pub
    BackupJob -->|pg_dump -Fc| PG
    BackupJob -->|SigV4 PUT| R2Priv
```

### 1.2. Luồng CI/CD, Release bằng GHCR & Rollback nhanh

```mermaid
flowchart TD
    PR["Pull Request -> main"] --> CI["CI Workflow (ci.yml)"]
    CI --> FeCheck["FE: ESLint + tsc -b + Vitest + vite build"]
    CI --> BeCheck["BE: mvn clean test + Trivy fs scan"]
    FeCheck --> MergeGate{"Tất cả Pass?"}
    BeCheck --> MergeGate
    MergeGate -->|No| Block["Chặn merge PR"]
    MergeGate -->|Yes| Main["Merge vào main"]

    Main --> CD["CD Workflow (cd.yml)"]
    CD --> BuildImg["Build Multi-stage Docker Images (non-root)"]
    BuildImg --> TrivyImg["Trivy Image Scan (CRITICAL/HIGH)"]
    TrivyImg --> PushGHCR["Push GHCR tags: sha-SHORT & latest"]
    PushGHCR --> SSHDeploy["SSH bằng non-root deploy user"]
    SSHDeploy --> PullUp["Lưu PREVIOUS_TAG -> docker compose pull && up -d"]
    PullUp --> Smoke["Smoke Test: /api/v1/health (DB SELECT 1) & HTTP 200 SPA"]
    Smoke -->|PASS| Cleanup["Ghi CURRENT_TAG + docker image prune"]
    Smoke -->|FAIL| Rollback["Auto-Rollback: pull PREVIOUS_TAG && up -d"]
    Rollback --> Alert["Cảnh báo Telegram / Email"]
```

**Lý do chọn & Trade-offs:**
- **Giữ 2 tầng Caddy ở Tier 1 (`Edge Proxy` → `App Caddy`) nhưng cấu hình `trusted_proxies static private_ranges`:** Tận dụng được SSL tự động của host VPS dùng chung mà không cần sửa kiến trúc các app khác (`alumnect`, `badminton`), đồng thời vẫn bảo toàn `X-Real-IP` cho rate-limit và `X-Forwarded-Proto: https`. Trade-off là thêm ~1ms hop nội bộ Docker (không đáng kể).
- **Chuyển từ `rsync prebuilt/` sang GHCR image tag `sha-<short>`:** Tách biệt hoàn toàn build khỏi VPS (không cần `git reset --hard` code lên server hay tự giải nén tar), đồng thời cho phép **rollback về bản trước trong < 15 giây** chỉ bằng đổi biến `IMAGE_TAG`. Trade-off là cần login GHCR read-only token trên VPS (1 lần duy nhất).

---

## 2. Cây Thư Mục Chuẩn Toàn Dự Án & Quy Tắc Phụ Thuộc

### 2.1. Cây thư mục chuẩn (Target Monorepo Layout)

```text
ETS_TOEIC/
├── README.md                                 # Tài liệu khởi chạy nhanh & bản đồ repo
├── CLAUDE.md                                 # Quy ước agent & Phation motion standard
├── Makefile                                  # Lệnh thống nhất: make dev, test, lint, build, deploy-check
├── .env.example                              # Mẫu biến môi trường (đủ JWT 3h, R2 Public & Private Backup)
├── .editorconfig                             # Chuẩn indent / LF cho shell script & code đa OS (Win/Linux)
├── .gitignore                                # Chỉ ignore artifact build, .env, media local
├── .dockerignore                             # Tối giản build context cho Docker
├── .claude/ & .phation/                      # Giữ nguyên hệ thống thiết kế & Phation Standard v1.0
│
├── shared/
│   └── contracts/                            # [BE + FE dùng chung — CHỈ ~8.6 KB, 0 dataset nặng]
│       ├── app-constants.json
│       ├── design-tokens.json
│       └── toeic-scoring.json
│
├── backend/
│   ├── pom.xml
│   ├── seeds/                                # [CHỈ Backend đọc khi seed — tách khỏi FE build context!]
│   │   ├── toeic-1000-common.json            # 183 KB
│   │   ├── toeic-grammar-roadmap.json        # 459 KB
│   │   ├── toeic-topic-vocab.json            # 1.62 MB
│   │   └── toeic-grammar-lessons.json        # 2.31 MB
│   └── src/
│       ├── main/
│       │   ├── java/com/etstoeic/
│       │   │   ├── EtsToeicApplication.java
│       │   │   ├── common/                   # ApiResponse, AppException, GlobalExceptionHandler
│       │   │   ├── config/                   # SecurityConfig, CacheConfig, SharedConfigLoader, DataInitializer
│       │   │   ├── infrastructure/           # [TIER 1 — tách khỏi business service/]
│       │   │   │   ├── security/             # JwtAuthFilter, JwtService, AuthRateLimitFilter, UserPrincipal
│       │   │   │   ├── cache/                # StaticContentCacheService
│       │   │   │   ├── storage/              # MediaStorageService (R2 stream + local fallback)
│       │   │   │   ├── mail/                 # EmailService (singleton JavaMailSender)
│       │   │   │   ├── persistence/          # BulkPersistenceService (JdbcTemplate batch upsert)
│       │   │   │   ├── scheduler/            # MaintenanceScheduler (3:00 AM VN cleanup)
│       │   │   │   └── observability/        # RequestIdMdcFilter (MDC requestId + access log)
│       │   │   ├── controller/               # 12 REST controllers (mỏng, chỉ validate & delegate)
│       │   │   ├── service/                  # 12 business services thuần nghiệp vụ
│       │   │   ├── dto/                      # 10 API contract DTO records
│       │   │   ├── entity/                   # 23 JPA entities
│       │   │   └── repository/               # 23 Spring Data repositories + projections
│       │   └── resources/
│       │       ├── application.yml
│       │       ├── application-prod.yml
│       │       ├── logback-spring.xml        # Dev: text gọn; Prod: JSON structured log có requestId
│       │       └── db/migration/             # Flyway V1..V11+ (append-only)
│       └── test/java/com/etstoeic/
│           ├── unit/                         # SharedConfigLoaderTest, DictationVocabFilterTest...
│           ├── security/                     # AuthSecurityAndRateLimitTest (đổi từ Wave1SecurityTest)
│           ├── performance/                  # CacheAndMigrationContractTest (đổi từ Wave2PerformanceTest)
│           ├── ops/                          # HealthAndMaintenanceOpsTest (đổi từ Wave4OpsTest)
│           └── integration/                  # [TIER 2] Testcontainers PostgreSQL + ArchUnit
│
├── frontend/
│   ├── package.json                          # Thêm scripts: lint, format:check, test, typecheck
│   ├── eslint.config.js                      # ESLint flat config (React 19 + TS + Hooks)
│   ├── .prettierrc                           # Format thống nhất
│   ├── vite.config.ts                        # Alias @ -> src, @contracts -> ../shared/contracts
│   ├── tsconfig.json                         # Chỉ include ["src", "../shared/contracts"]
│   └── src/
│       ├── main.tsx
│       ├── index.css
│       ├── app/                              # App.tsx, Router, QueryProvider, AppErrorBoundary, lazyWithRetry
│       ├── shared/
│       │   ├── api/                          # httpClient.ts (fetch, JWT auto-refresh, timeout, AbortSignal)
│       │   ├── config/                       # shared.ts (đọc @contracts/*)
│       │   ├── hooks/                        # useDebouncedValue.ts
│       │   ├── store/                        # useAuthStore.ts, useToastStore.ts, useNotesStore.ts
│       │   ├── motion/                       # tokens.ts + tách PhationPrimitives.tsx (1.209 dòng) theo widget
│       │   │   ├── tokens.ts
│       │   │   ├── PhationButton.tsx
│       │   │   ├── SegmentedPill.tsx
│       │   │   ├── SheetModal.tsx
│       │   │   ├── Flashcard3D.tsx
│       │   │   ├── CommandPalette.tsx
│       │   │   ├── ToastStack.tsx
│       │   │   └── index.ts
│       │   ├── components/                   # Navbar.tsx, PaginationBar.tsx, PhationSelect.tsx,
│       │   │                                 # AudioPlayer.tsx, InlineAudioPlayer.tsx
│       │   └── lib/                          # passageHighlight.tsx, formatters.ts, speech.ts
│       └── features/                         # Mỗi domain tự quản api.ts, types.ts, components/, hooks/, pages/
│           ├── auth/                         # AuthPage.tsx, api.ts, types.ts
│           ├── home/                         # HomePage.tsx
│           ├── catalog/                      # TestsPage.tsx, ExamLauncherModal.tsx, api.ts, types.ts
│           ├── exam/                         # ExamPage.tsx (<350d), ExamTimer.tsx, ExamQuestionCard.tsx,
│           │                                 # ReadingPassagePane.tsx, AnswerSheet.tsx, useExamDraft.ts
│           ├── review/                       # ReviewPage.tsx, ReviewSummaryHeader.tsx, ReviewQuestionCard.tsx
│           ├── vocabulary/                   # VocabularyPage.tsx, FlashcardSession.tsx, DictionaryTab.tsx,
│           │                                 # Common1000Tab/ (List, Deck, Quiz), TopicVocabTab/, VocabCardTable.tsx
│           ├── dictation/                    # DictationCatalogPage.tsx, DictationStudioPage.tsx,
│           │                                 # DictationGrading.ts (unit-test bằng Vitest!), api.ts, types.ts
│           ├── grammar/                      # GrammarCatalogPage.tsx, GrammarLessonPage.tsx, GrammarQuiz.tsx
│           ├── grammar-roadmap/              # RoadmapCatalog.tsx, RoadmapLessonPage.tsx, RoadmapCheckpointPage.tsx,
│           │                                 # FormulaBreakdown.tsx (tách từ 1.374 dòng!)
│           ├── notes/                        # FloatingNotesWidget.tsx, NoteEditor.tsx, NoteList.tsx
│           ├── profile/                      # ProfilePage.tsx, AnalyticsPanel.tsx (từ AnalyticsPage.tsx),
│           │                                 # ActivityHeatmap.tsx, AvatarUploader.tsx
│           └── admin/                        # AdminPage.tsx, AdminOverviewTab.tsx, AdminTestsTab.tsx, AdminUsersTab.tsx
│
├── infra/
│   ├── docker/
│   │   ├── backend.Dockerfile                # Multi-stage Java 21 + non-root appuser (UID 10001)
│   │   ├── frontend.Dockerfile               # Multi-stage Node 22 (chỉ copy shared/contracts) -> Caddy 2
│   │   ├── compose.base.yml                  # Định nghĩa chung postgres, backend, caddy + log rotation + limits
│   │   ├── compose.dev.yml                   # Local build + port expose 8088 + Swagger bật
│   │   └── compose.prod.yml                  # Pull image từ GHCR (${IMAGE_TAG}) + external proxy network từ .env
│   ├── caddy/
│   │   ├── Caddyfile                         # App Caddy (trusted_proxies, zstd, Security Headers, @spa no-cache)
│   │   └── edge-host.caddy.example           # Mẫu cấu hình cho host reverse proxy (không hardcode IP/domain thật)
│   └── scripts/
│       ├── backup-postgres-r2.sh             # Backup hằng ngày -> Private R2 bucket (chmod +x trong Git)
│       ├── restore-postgres.sh               # Script khôi phục chuẩn từ file .dump.gz (dùng khi DR drill)
│       └── health-watchdog.sh                # Script cron nhẹ kiểm tra Disk > 80% / Health 503 -> gửi cảnh báo
│
├── docs/
│   ├── architecture/
│   │   └── SYSTEM_DESIGN.md                  # Bản thiết kế kiến trúc này (cập nhật theo thay đổi lớn)
│   ├── adr/                                  # ADR-001..ADR-005 (ghi lại lý do chọn kiến trúc)
│   └── runbooks/
│       ├── deploy-and-rollback.md            # Quy trình deploy & rollback 1 lệnh
│       └── backup-and-restore-drill.md       # Quy trình diễn tập restore định kỳ
│
└── .github/
    ├── dependabot.yml                        # Tự động quét cập nhật Maven, npm, Docker, GitHub Actions
    ├── pull_request_template.md              # Checklist bắt buộc cho mỗi PR
    └── workflows/
        ├── ci.yml                            # Chạy trên PR: lint, typecheck, test, build, Trivy fs scan
        └── cd.yml                            # Chạy khi push main / workflow_dispatch: GHCR -> deploy -> smoke -> rollback
```

### 2.2. Quy tắc Phụ thuộc (Dependency Rules)

1. **Tầng Monorepo:**
   - `frontend/` chỉ được import từ `shared/contracts/` — **cấm tuyệt đối** truy cập `backend/seeds/` hay `backend/`.
   - `backend/` đọc cả `shared/contracts/` và `backend/seeds/` (mặc định qua 2 biến tách biệt: `APP_SHARED_CONTRACTS_DIR` và `APP_SEEDS_DIR`).
2. **Tầng Backend:**
   - **Tier 1:** `controller` → `service` → `repository` / `infrastructure`. Cấm `repository` gọi `service`; cấm `infrastructure/*` phụ thuộc ngược vào `controller` hoặc business `service` (trừ pure static helpers). Mọi dữ liệu trả ra API phải qua `dto` record, **cấm trả trực tiếp JPA Entity** (lưu ý hiện `AdminService.updateQuestion` vẫn trả `Question` entity — cần chuyển sang DTO ở Phase 5).
   - **Tier 2 (khi chuyển Package-by-Feature + ArchUnit):** Mỗi feature module (`exam`, `vocab`, `grammar`, `dictation`...) chỉ giao tiếp qua public service interface / DTO của module khác; cấm truy cập chéo `repository` của module khác; cấm circular dependency (`auth` ↔ `exam`).
3. **Tầng Frontend:**
   - `app/` → `features/*` → `shared/*`.
   - **Cấm feature này import nội bộ `components/` hay `hooks/` của feature khác** (nếu cần dùng chung, đẩy lên `shared/`). Ngoại lệ: chỉ import qua barrel public `features/<name>/index.ts` (ví dụ `VocabCardTable` dùng ở `review` & `vocabulary` có thể export qua `features/vocabulary/index.ts` hoặc chuyển sang `shared/components/`).
   - `shared/api/httpClient.ts` chỉ xử lý transport (JWT refresh, headers, timeout, `AbortSignal`), **không chứa domain endpoints**.

**Trade-off (Backend Tier 1 vs Tier 2):** Giữ cấu trúc `controller/service/repository` kết hợp tách riêng `infrastructure/` ở Tier 1 giúp tiết kiệm hàng chục giờ sửa import cho 97 file Java mà vẫn loại bỏ được lẫn lộn giữa hạ tầng và nghiệp vụ. Khi team ≥ 2–3 dev mới bật Package-by-Feature + ArchUnit.

---

## 3. Bảng Thiết Kế Hạ Tầng Theo 2 Cấp Độ (Tiering)

| Lớp hạ tầng | Tier 1 — Lean Production (Hiện tại: VPS 3GB RAM dùng chung, ~1.1 GB cho TOEIC, 20GB Disk) | Tier 2 — Scalable Production (Multi-instance / Cloud Managed Services) |
| :--- | :--- | :--- |
| **Mạng & Edge Proxy** | Cloudflare DNS (Proxied tùy chọn) → Host Edge Caddy (TLS) → `ets-toeic-caddy` (`trusted_proxies static private_ranges`, `zstd`, Security Headers, `@spa no-cache`). | Cloudflare CDN + WAF + Rate Limit Edge → Cloud Load Balancer (ALB/NLB) → Nhiều bản sao App Caddy / CDN Static Pages (Cloudflare Pages cho SPA). |
| **Compute & Container** | Single VPS Docker Compose (`compose.base.yml` + `compose.prod.yml`). Ngân sách RAM cứng: `postgres: 384m` + `backend: 576m` (`-Xmx384m`) + `caddy: 128m` = **1.088m** (~1.06 GB). Non-root user (`10001`). | 2+ Backend containers stateless (1–2 vCPU, 1–2 GB RAM/node), auto-scaling theo CPU/latency; tách SPA lên Cloudflare Pages/R2 để Backend chỉ phục vụ `/api/*`. |
| **Database (PostgreSQL)** | Container `postgres:16-alpine` local volume, `shared_buffers=128MB`, `work_mem=8MB`, `maintenance_work_mem=32MB`, `max_connections=40`, HikariCP `max=15`, MV + `pg_trgm` (`V11`). | Managed PostgreSQL (Neon / Supabase / RDS / Cloud SQL) có Automated Point-in-Time Recovery (PITR), Read Replica cho truy vấn Từ điển/Thống kê, PgBouncer connection pooling. |
| **Caching** | **Caffeine** bounded in-memory (17 cache < 10 MB RAM) thông qua Spring Cache abstraction (`@Cacheable`). Không dựng container Redis riêng để tiết kiệm RAM. | Chuyển `CacheManager` sang **Managed Redis** (Upstash/Valkey) nhờ giữ sẵn Spring Cache abstraction + chuyển `AuthRateLimitFilter` sang Redis Lua/Bucket4j để đồng bộ rate-limit đa node. |
| **Media & Object Storage** | **2 Bucket R2 tách biệt tuyệt đối:** (1) `R2_BUCKET_NAME` (Public CDN cho audio/avatar), (2) `R2_BACKUP_BUCKET_NAME` (Private cho `pg_dump`). Upload streaming temp-file + `DigestInputStream`. Ảnh đề WebP vẫn serve từ `/srv/media` (có thể chuyển dần sang R2). | 100% ảnh WebP + Audio + Avatar đưa lên Public R2 + Custom Domain Cache Rules (bỏ hẳn volume `/srv/media` khỏi VPS để container hoàn toàn stateless). |
| **CI/CD & Rollback** | GitHub Actions tách `ci.yml` & `cd.yml` → build & push **GHCR image tag `sha-<short>`** → VPS `docker compose pull && up -d` → smoke test `/api/v1/health` → auto-rollback về `PREVIOUS_TAG` nếu lỗi. | Blue-Green hoặc Rolling Deploy trên container platform (ECS / Fly.io / DigitalOcean App / VPS multi-node), chạy Flyway migration job riêng trước khi switch traffic, tự động canary check. |
| **Observability** | Structured JSON logs (`logback-spring.xml`) có `requestId` + Docker log rotation (`10m × 3`) + cron `health-watchdog.sh` cảnh báo Telegram/Email khi 5xx, `/health` lỗi, Disk > 80% hoặc container restart. | Ship logs & metrics Prometheus (`/actuator/prometheus` nội bộ) sang Grafana Cloud Free Tier / Loki / Sentry (Frontend ErrorBoundary + Backend exceptions). |
| **Backup & DR** | Cron hằng ngày 03:30 VN chạy `backup-postgres-r2.sh` (`pg_dump -Fc \| gzip`) → giữ 7 ngày local + upload Private R2 (Lifecycle 14 ngày). **RPO: 24 giờ · RTO: 30 phút**. | Managed DB PITR (WAL archiving liên tục) + daily cross-region snapshot. **RPO: ≤ 5 phút · RTO: ≤ 15 phút**. |

**Lý do chọn & Trade-offs:**
- **Không dùng Redis ở Tier 1:** Một container Redis tốn thêm 50–100 MB RAM + thêm 1 điểm lỗi mạng mà với 1 instance Spring Boot, Caffeine nhanh hơn (nanosecond, không serialize JSON qua socket). Việc đặt toàn bộ cache qua `@Cacheable` trong `StaticContentCacheService` giúp đổi sang Redis ở Tier 2 chỉ cần thay `CacheConfig`.
- **Tổng RAM cứng 1.088m ở Tier 1:** VPS thực tế còn ~1.56 GB RAM khả dụng (`free -m`), đặt trần ~1.06 GB vừa đủ cho Flyway `V11` + chạy dài ngày không OOM, vừa không bao giờ làm sập `alumnect` hay `badminton` dùng chung máy.

---

## 4. Ma Trận Bảo Mật, Secrets & Môi Trường

### 4.1. Multi-Environment Matrix

| Thành phần | `local` (Dev Windows/Mac) | `prod` (Tier 1 VPS Production) | `staging` *(Chỉ kích hoạt ở Tier 2)* |
| :--- | :--- | :--- | :--- |
| **Compose Stack** | `compose.base.yml` + `compose.dev.yml` | `compose.base.yml` + `compose.prod.yml` | `compose.base.yml` + `compose.staging.yml` |
| **Spring Profile** | `default` (dev) | `prod` (`application-prod.yml`) | `prod,staging` |
| **TLS / HTTPS** | HTTP `:8088` / Vite `:5173` | HTTPS bắt buộc qua Edge Caddy (Let's Encrypt) | HTTPS subdomain (`staging-toeic...`) + Basic Auth |
| **Swagger / OpenAPI** | Bật (`/swagger-ui.html`) | **Tắt hoàn toàn** (`SWAGGER_ENABLED=false`, Caddy không proxy) | Tắt hoặc chỉ mở qua VPN/IP nội bộ |
| **Actuator Endpoints** | `health,info` | Chỉ `health` (qua `/api/v1/health` ping DB; không expose `env`/`beans`/`heapdump`) | `health,info,metrics` (nội bộ) |
| **Compression** | Tomcat gzip `true` | Tomcat gzip **`false`**, Caddy nén `zstd` trực tiếp | Giống `prod` |
| **Logging Format** | Console text dễ đọc | **JSON 1 dòng/event** có `requestId`, `userId`, `latencyMs` | JSON giống `prod` |
| **CORS Origins** | `http://localhost:5173,http://localhost:8088` | Chỉ đúng domain production (`https://toeic.adora.io.vn`) | Chỉ domain staging |
| **Database** | Postgres Docker local | Postgres Docker volume production (backup R2 hằng đêm) | DB riêng biệt (anonymized dump, cấm dùng chung prod) |
| **R2 Buckets** | Trống (fallback local disk) | Public CDN bucket (`R2_BUCKET_NAME`) + Private Backup bucket (`R2_BACKUP_BUCKET_NAME`) | Bucket test riêng |

### 4.2. Phân tách GitHub Secrets vs Variables & Hardening

| Nhóm | Biến / Secret | Lưu ở đâu | Ghi chú bảo mật |
| :--- | :--- | :--- | :--- |
| **Deploy Target (bỏ hardcode khỏi `deploy.yml`)** | `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER` (`deploy`, **không dùng `root`**), `DEPLOY_PATH`, `SITE_URL`, `EDGE_PROXY_NETWORK` | GitHub Environment **Variables** (`production`) | Không lộ IP/domain/tên mạng nội bộ trong mã nguồn Git công khai. |
| **Deploy Auth** | `VPS_SSH_KEY` (ED25519 riêng cho user `deploy`), `GHCR_READ_TOKEN` (hoặc `GITHUB_TOKEN` trong CI) | GitHub Environment **Secrets** (`production`) | User `deploy` trên VPS chỉ thuộc group `docker` và sở hữu `/opt/ets-toeic`, không có sudo toàn quyền. |
| **App Runtime Secrets** | `POSTGRES_PASSWORD`, `JWT_SECRET` (≥ 64 ký tự), `ADMIN_PASSWORD`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `MAIL_PASSWORD` | `/opt/ets-toeic/.env` trên VPS (`chmod 600`, owner `deploy:deploy`) | Không bao giờ đưa vào Git hay bake vào Docker image layer. |
| **Container Runtime Hardening** | Backend chạy `USER appuser` (`UID 10001`), `read_only` cho `/app/shared/contracts` và `/app/seeds` (`:ro`), `no-new-privileges: true` | `infra/docker/backend.Dockerfile` + `compose.base.yml` | Giảm thiểu blast radius nếu có lỗ hổng RCE trong ứng dụng. |
| **Supply-Chain Security** | `dependabot.yml` (weekly cho Maven/npm/Docker/Actions) + `aquasecurity/trivy-action` trong `ci.yml` & `cd.yml` | `.github/` | Phát hiện sớm CVE thư viện Spring/Jackson/Vite và Alpine base image. |

---

## 5. Tiêu Chuẩn Kỹ Thuật Cốt Lõi (Engineering Standards & ADR)

### 5.1. 5 Quyết định Kiến trúc Cốt lõi (ADR Summary)

- **ADR-001 — Modular Monolith + Tách `infrastructure/` ở Tier 1 (Không dùng Microservices):** Lưu lượng và quy mô team (1–3 người) không biện minh cho chi phí mạng, distributed transaction và RAM của microservices. Giữ 1 Spring Boot monolith, tách sạch tầng `infrastructure/` ngay ở Tier 1 và chỉ tách Package-by-Feature + ArchUnit khi team ≥ 2–3 dev.
- **ADR-002 — Tách `shared/contracts/` (~8.6 KB) khỏi `backend/seeds/` (~4.5 MB):** Cắt bỏ hoàn toàn 4,5 MB JSON khỏi `tsconfig.json` và Docker build Frontend; đổi biến cấu hình thành `APP_SHARED_CONTRACTS_DIR` và `APP_SEEDS_DIR` (có fallback tương thích ngược trong lúc chuyển đổi).
- **ADR-003 — Phát hành bằng GHCR Immutable Image Tag (`sha-<short>`):** Thay cơ chế copy `prebuilt/app.jar` + `git reset --hard` trên VPS bằng image đóng gói sẵn trên GHCR. Đảm bảo tính nhất quán tuyệt đối giữa bản test ở CI và bản chạy ở VPS, đồng thời rollback chỉ tốn 1 lệnh.
- **ADR-004 — Giữ Spring Cache Abstraction + Caffeine Bounded:** Giới hạn cứng tổng cache < 10 MB trên heap 384 MB, tách toàn bộ `@Cacheable` vào `StaticContentCacheService` tránh lỗi Spring AOP self-invocation, và sẵn sàng thay `CacheManager` sang Redis ở Tier 2 không sửa business logic.
- **ADR-005 — Structured JSON Logging + `X-Request-Id` & Chính sách Backup RPO 24h / RTO 30m:** Bổ sung `RequestIdMdcFilter` gắn `requestId` vào mọi dòng log + header phản hồi `X-Request-Id` để truy vết lỗi 5xx trong vài giây; sao lưu tự động lên Private R2 bucket (chặn tuyệt đối upload nhầm vào Public bucket) kèm diễn tập khôi phục mỗi tháng 1 lần.

### 5.2. Quy ước Đội nhóm (Engineering Standards)

| Hạng mục | Tiêu chuẩn bắt buộc |
| :--- | :--- |
| **Giới hạn kích thước file** | Frontend page/component: mục tiêu **≤ 400 dòng** (tối đa 500 dòng; nếu vượt, tách logic ra `use*.ts` và UI ra sub-components). Backend service: ưu tiên **≤ 350 dòng/class**, cấm đặt logic hạ tầng (SMTP, R2, JDBC batch, Cron) chung với business service. |
| **Naming Convention** | Backend test đặt theo chức năng/domain (ví dụ `AuthSecurityAndRateLimitTest`, **không đặt theo đợt** `Wave1*`). Frontend hook bắt đầu bằng `use*`, API module `<domain>.api.ts`, types `<domain>.types.ts`. |
| **Flyway Migration** | Tuyệt đối **append-only** (`V12__<mo_ta_ngan>.sql`), **không bao giờ sửa file đã chạy lên production** (lệch checksum làm sập boot). Mọi câu lệnh tạo bảng/index phải có `IF NOT EXISTS`; lệnh nặng (như `REFRESH MATERIALIZED VIEW CONCURRENTLY`) không chạy đồng bộ trong request của user thường. |
| **API Error & Logging** | Mọi lỗi đi qua `GlobalExceptionHandler` trả `ApiResponse.error(message)` kèm header `X-Request-Id`. **Cấm log** mật khẩu, JWT, mã OTP, `R2_SECRET_ACCESS_KEY`. Mọi endpoint `GET` phải là **read-only** (cấm chèn `INSERT/UPDATE` ngầm). |
| **Commit & PR** | Conventional Commits: `feat(exam): ...`, `fix(auth): ...`, `refactor(frontend): ...`, `chore(infra): ...`, `docs(adr): ...`. Mỗi PR chỉ xử lý **1 mục tiêu / 1 feature**, bắt buộc pass `ci.yml` trước khi merge. |

---

## 6. Kế Hoạch Chuyển Đổi An Toàn (Phased Refactoring Roadmap)

> [!CAUTION]
> **Nguyên tắc vàng:** Tuyệt đối **không gộp** tái cấu trúc thư mục vào đợt tối ưu `P0–P3 + F1–F6` đang chờ deploy ở local. Mọi Phase từ Phase 1 trở đi chỉ thực hiện bằng PR riêng lẻ sau khi Phase 0 đã chạy ổn định trên production.

### Phase 0 (Bắt buộc) — Chốt Mốc Baseline Production
- **Phạm vi:** Cập nhật `JWT_ACCESS_EXPIRATION_MS=10800000` trên `/opt/ets-toeic/.env` VPS; chạy `git update-index --chmod=+x deploy/backup-postgres-r2.sh`; commit & push toàn bộ bản tối ưu `P0–P3 + F1–F6` (cùng bản xóa `ingestion/`) lên `main`.
- **Rủi ro:** Flyway chạy nối tiếp `V10` + `V11` (tạo 2 MV + 6 GIN index `pg_trgm`) trên DB production lần đầu.
- **Tiêu chí hoàn thành (DoD):** GitHub Actions xanh; `docker logs ets-toeic-backend` xác nhận Flyway migrated `V10` & `V11` thành công; `curl https://toeic.adora.io.vn/api/v1/health` trả `{"status":"UP","db":"UP"}`; header `Cache-Control: no-cache` xuất hiện trên `/tests`.
- **Cách rollback:** `git revert` commit merge hoặc checkout lại commit `410bc82` (lưu ý `V10`/`V11` chỉ thêm index & Materialized View nên hoàn toàn tương thích ngược với code cũ `410bc82`).

### Phase 1 — Tách `shared/contracts/` & `backend/seeds/` (ROI cao nhất, rủi ro thấp)
- **Phạm vi file:** Di chuyển 3 file nhẹ sang `shared/contracts/`, 4 file seed sang `backend/seeds/`; cập nhật `SharedConfigLoader.java`, `DataInitializer.java`, `application.yml`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `Dockerfile*`, `docker-compose.yml` và `GrammarAndDictationTest.java`.
- **Rủi ro:** Quên cập nhật 1 đường dẫn mount trong `docker-compose.yml` hoặc test path khiến `DataInitializer` không tìm thấy file seed khi boot.
- **DoD:** `mvn -B clean package` (16/16+ pass), `npm run build` sạch và không còn đọc 4,5 MB seed vào TypeScript; Docker Frontend image giảm dung lượng build context.
- **Cách rollback:** `git revert` 1 PR duy nhất (không đụng DB schema).

### Phase 2 — Gom Hạ Tầng vào `infra/`, Non-root Container & Tài liệu `docs/`
- **Phạm vi file:** Gom `Caddyfile`, `deploy/*`, `docker-compose*.yml`, `backend/Dockerfile`, `frontend/Dockerfile` về `infra/docker/`, `infra/caddy/`, `infra/scripts/`; thêm `USER appuser` (`UID 10001`) + `no-new-privileges: true` cho backend container; tạo `Makefile`, `.editorconfig`, `docs/architecture/`, `docs/adr/`, `docs/runbooks/`.
- **Rủi ro:** Quyền ghi của `appuser` (`UID 10001`) vào thư mục host mount `./data/media` trên VPS nếu chưa `chown -R 10001:10001`.
- **DoD:** Trên VPS kiểm tra `docker exec ets-toeic-backend id` trả `uid=10001(appuser)`; upload avatar/audio hoạt động bình thường; `caddy validate` pass.
- **Cách rollback:** Chuyển `deploy.yml` & VPS về cấu trúc compose cũ qua `git revert`.

### Phase 3 — Nâng cấp CI/CD (Tách `ci.yml`/`cd.yml`, GHCR, Non-root SSH, Auto-Rollback)
- **Phạm vi file:** Tạo `.github/workflows/ci.yml`, `.github/workflows/cd.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`; tạo user Linux `deploy` (thuộc group `docker`) trên VPS; chuyển `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`, `SITE_URL`, `EDGE_PROXY_NETWORK` sang GitHub Environment Variables; thêm bước lưu `PREVIOUS_TAG` và tự rollback khi smoke test fail.
- **Rủi ro:** Sai quyền user `deploy` trên `/opt/ets-toeic` hoặc quên login GHCR trên VPS.
- **DoD:** Mở 1 PR test thấy `ci.yml` chạy đầy đủ (test + build + Trivy); merge `main` thấy `cd.yml` build/push `ghcr.io/<owner>/ets-toeic-backend:sha-...` & `frontend:sha-...`, VPS pull & pass smoke test; diễn tập rollback 1 lệnh thành công.
- **Cách rollback:** Tạm chạy lại workflow `deploy.yml` cũ (giữ lại song song trong 1 tuần đầu dưới dạng `workflow_dispatch` trước khi xóa hẳn).

### Phase 4 — Observability, Private R2 Backup Cron & Diễn tập Restore
- **Phạm vi file:** Thêm `RequestIdMdcFilter.java`, `logback-spring.xml` (JSON trên `prod`), `infra/scripts/restore-postgres.sh`, `infra/scripts/health-watchdog.sh`; tạo Private R2 bucket (Public Access OFF, Lifecycle 14 ngày) và điền `R2_BACKUP_BUCKET_NAME` vào `/opt/ets-toeic/.env`; cài crontab `03:30` cho `backup-postgres-r2.sh` và mỗi 5 phút cho `health-watchdog.sh`.
- **Rủi ro:** Cron backup chạy sai PATH môi trường (`docker`/`python3` không có trong default cron PATH) → đặt rõ `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` đầu script.
- **DoD:** Log backend ở prod là JSON hợp lệ có trường `requestId`; chạy tay `backup-postgres-r2.sh` tạo dump và upload thành công lên Private R2; chạy `restore-postgres.sh` khôi phục thử vào 1 DB tạm (`ets_toeic_restore_test`) xác nhận đủ số lượng bảng/bản ghi rồi drop DB tạm.
- **Cách rollback:** Tắt dòng cron và bỏ `logback-spring.xml` nếu log format ảnh hưởng công cụ đọc log.

### Phase 5 — Chuẩn hóa Backend nhẹ nhàng (Tier 1 Clean-up)
- **Phạm vi file:** Chuyển 6 class hạ tầng (`EmailService`, `MediaStorageService`, `MaintenanceScheduler`, `BulkPersistenceService`, `StaticContentCacheService`, `RequestIdMdcFilter`) và `security/` vào `com.etstoeic.infrastructure.*`; đổi tên `Wave1SecurityTest`, `Wave2PerformanceTest`, `Wave4OpsTest` theo chức năng; sửa `AdminService.updateQuestion` trả DTO thay vì JPA Entity `Question`.
- **Rủi ro:** Sai đường dẫn package trong `@Query` hoặc Spring component scan (rất thấp vì đều nằm dưới `com.etstoeic`).
- **DoD:** `mvn -B clean package` pass 100%, không đổi bất kỳ endpoint URL hay JSON schema nào.
- **Cách rollback:** `git revert` PR.

### Phase 6 — Chuẩn hóa Frontend theo Feature-Based & Bổ sung Quality Gates (Chia nhỏ 3–4 PR)
- **PR 6.1 (Tooling — 0 đổi logic):** Cài `eslint`, `prettier`, `vitest`, `@testing-library/react`; thêm script `lint`, `test`; viết unit test cho `passageHighlight.tsx` và logic chấm chính tả `DictationGrading.ts`.
- **PR 6.2 (Shared Layer):** Tách `shared/api/httpClient.ts` từ `api/client.ts`; tách `PhationPrimitives.tsx` (1.209 dòng) thành các file widget riêng trong `shared/motion/`; di chuyển `AnalyticsContent` khỏi `pages/AnalyticsPage.tsx` sang `features/profile/components/AnalyticsPanel.tsx`.
- **PR 6.3–6.5 (Tách God Pages từng domain một):** Lần lượt chuyển `exam` (`ExamPage` 1.173d), `dictation` (`DictationPage` 1.215d), `grammar-roadmap` (`ToeicGrammarRoadmapPage` 1.374d), `vocabulary` (`VocabularyPage` 983d + `CommonVocab1000Panel` 813d) về `src/features/<domain>/` đảm bảo mỗi file ≤ 400 dòng.
- **Rủi ro:** Vỡ lazy-import route hoặc mất state khi tách component.
- **DoD:** `npm run lint`, `npm run test`, `npm run build` đều xanh; kiểm tra thủ công luồng Thi thử, Nghe chép, Flashcard 3D, Lộ trình Ngữ pháp trên Desktop + Mobile.
- **Cách rollback:** Revert từng PR nhỏ độc lập, không ảnh hưởng các feature khác.

### Phase 7 (Tier 2 — Chỉ làm khi traffic/team mở rộng ≥ 2–3 dev)
- Chuyển dần Backend sang Package-by-Feature + ArchUnit test kiểm soát ranh giới package + Testcontainers PostgreSQL trong CI.
- Chuyển `CacheManager` & `AuthRateLimitFilter` sang Redis, tách SPA lên Cloudflare Pages, chuyển DB lên Managed Postgres có PITR & môi trường `staging` riêng.

---

## 7. Checklist Nghiệm Thu Chuẩn Production (Production Readiness Checklist)

### Bảo mật & Quyền thực thi
- [ ] Backend container chạy non-root: `docker exec ets-toeic-backend id` trả về `uid=10001(appuser)` (không phải `uid=0(root)`).
- [ ] File `.env` trên VPS có quyền chặt `600`: `stat -c '%a %U:%G' /opt/ets-toeic/.env` trả `600 deploy:deploy`.
- [ ] Swagger & OpenAPI bị chặn trên production: `curl -I https://toeic.adora.io.vn/swagger-ui/index.html` không trả giao diện Swagger; `curl -I https://toeic.adora.io.vn/v3/api-docs` không trả JSON schema.
- [ ] Security headers & `no-cache` SPA hoạt động trên mọi route con: `curl -sI https://toeic.adora.io.vn/tests` có đủ `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-cache, must-revalidate`, và `Content-Encoding: zstd` (khi gửi `-H "Accept-Encoding: zstd"`).
- [ ] Rate-limit đọc đúng IP thật: gửi request kèm `X-Real-IP` khác nhau không chặn chéo nhau; vượt ngưỡng 15 lần `/api/v1/auth/login` trong 5 phút trả HTTP `429` kèm `Retry-After`.
- [ ] Repo không còn hardcode IP/domain/password: `git grep -E '180\.93\.113\.222|DEPLOY_USER: root'` trả về rỗng.

### Ổn định Tài nguyên & Cơ sở dữ liệu
- [ ] Healthcheck kiểm tra thật DB: `curl -s https://toeic.adora.io.vn/api/v1/health` trả HTTP `200` kèm `"status":"UP","db":"UP"`.
- [ ] Flyway sạch không lỗi: `docker exec ets-toeic-postgres psql -U ets_toeic_user -d ets_toeic -c "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;"` tất cả `t` tới `V11`.
- [ ] Giới hạn RAM & Log rotation được áp dụng: `docker inspect -f '{{.Name}} mem={{.HostConfig.Memory}} log={{.HostConfig.LogConfig.Config}}' ets-toeic-postgres ets-toeic-backend ets-toeic-caddy` hiển thị đúng `384m` / `576m` / `128m` và `max-size:10m, max-file:3`.
- [ ] Tài nguyên VPS an toàn: `df -h /` dùng < 75% và `docker stats --no-stream` tổng 3 container `ets-toeic-*` < 1.1 GB RAM.

### CI/CD, Observability & Backup/DR
- [ ] CI chặn PR lỗi: `mvn -B clean test`, `npm run lint`, `npm run test`, `npm run build` và Trivy scan pass 100%.
- [ ] Rollback 1 lệnh đã kiểm chứng: đổi `IMAGE_TAG` về `PREVIOUS_TAG` và chạy `docker compose up -d` khôi phục bản trước trong < 30 giây.
- [ ] Structured logs có `requestId`: `docker logs --tail 20 ets-toeic-backend` hiển thị JSON log kèm trường `requestId` khớp header `X-Request-Id`.
- [ ] Backup & Restore đã diễn tập thành công: `/opt/ets-toeic/deploy/backup-postgres-r2.sh` chạy không lỗi, file xuất hiện trong **Private R2 bucket** (kiểm tra truy cập URL công khai trả `403/404`), và khôi phục thử vào DB tạm thành công.

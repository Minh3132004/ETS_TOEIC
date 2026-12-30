# ETS TOEIC Studio (2019–2027)

Hệ thống luyện thi ETS TOEIC toàn diện (85 đề ETS 2019–2027 · 17,000 câu hỏi · dịch song ngữ · giải thích 3 bước · bảng từ vựng IPA/CEFR · Flashcard SM-2 · Quản trị & Upload Audio MP3), triển khai hoàn chỉnh bằng **Docker Compose + PostgreSQL + Caddy** và giao diện áp dụng chuẩn animation **Phation Standard v1.0** (`phation.app`).

---

## Kiến trúc hệ thống & Shared Definitions

```text
ETS_TOEIC/
├── shared/config/               # Single Source of Truth (dùng chung cho BE, FE, Ingestion)
│   ├── toeic-scoring.json       # Bảng quy đổi điểm chuẩn ETS 990 + cấu trúc Part 1–7
│   ├── app-constants.json       # Roles, Exam modes, SM-2 ratings, highlight colors, years
│   └── design-tokens.json       # Brand palette & Phation Standard v1.0 motion tokens
├── backend/                     # Java 21 + Spring Boot 3.4 + Spring Security JWT + JPA + Flyway
├── frontend/                    # React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion (Phation)
├── ingestion/                   # Pipeline bóc tách PDF/WebP/Audio & nạp PostgreSQL tự động
│   ├── download_drive.py        # Tải đề từ Google Drive
│   ├── parse_toeic_pdfs.py      # Bóc tách 200 câu, ảnh WebP, dịch song ngữ, giải thích & từ vựng
│   └── seed_postgres.py         # Nạp idempotent vào PostgreSQL qua biến môi trường
├── deploy/ets-toeic.caddy       # File cấu hình Caddy gắn vào VPS (dễ đổi sang domain riêng)
├── Caddyfile                    # Caddy reverse proxy (/api/* -> Spring Boot, /media/* -> MP3/WebP, /* -> SPA)
├── docker-compose.yml           # Triển khai độc lập (PostgreSQL 16 + Backend + Caddy/Frontend)
├── docker-compose.prod.yml      # Override gắn mạng Caddy dùng chung trên VPS
└── .env.example                 # Mẫu cấu hình môi trường (không set cứng DB hardware)
```

---

## Tính năng chính

1. **Luyện thi ETS chuẩn cấu trúc:**
   - Trọn bộ **85 đề ETS TOEIC 2019–2027** (200 câu/đề, ảnh Part 1 & biểu đồ Part 3/4 dạng WebP sắc nét).
   - Chế độ **Full Test 120 phút** (quy đổi điểm chuẩn thang 10–990) và **Practice theo Part (1–7)** tùy chọn thời gian.
   - Trình phát Audio hỗ trợ tốc độ `0.75x–1.5x`, tua `-5s/+10s`, chọn nghe Full hoặc từng Part (bộ 2026), streaming HTTP Range qua Caddy.
   - Giao diện Reading Part 6–7 chia đôi màn hình (Split-Pane) kèm **bút Highlight nhiều màu**, gắn cờ câu phân vân, ghi chú từng câu và **tự động lưu nháp mỗi 15 giây**.
2. **Review chuyên sâu sau nộp bài:**
   - Chấm điểm chi tiết từng Part (1–7), lọc câu sai / đúng / bỏ trống / gắn cờ.
   - Đầy đủ **Transcript hội thoại/bài nói Listening**, **dịch song ngữ Anh–Việt**, **giải thích 3 bước / dẫn chứng / Paraphrase / Loại trừ** và **bảng từ vựng trọng tâm** (IPA US/UK kèm đọc phát âm, CEFR A1–C2, cụm từ, đồng/trái nghĩa, họ từ, Mẹo TOEIC).
3. **Sổ từ vựng & Flashcard SM-2 + Thống kê:**
   - Tra cứu toàn bộ kho từ điển ETS theo từ khóa, cấp độ CEFR, Part.
   - Lưu từ 1-click vào Sổ cá nhân và ôn tập bằng **Flashcard 3D lật mượt** theo thuật toán lặp lại ngắt quãng **SM-2**.
   - Biểu đồ xu hướng điểm số, độ chính xác từng Part và gợi ý Part yếu cần luyện thêm.
4. **Tài khoản JWT, Chế độ Khách & Trang Quản trị (Admin):**
   - Hỗ trợ **Guest mode** (luyện thử ngay không cần đăng ký) và đăng ký/đăng nhập JWT + Refresh Token.
   - **Trang Admin:** xem tổng quan độ phủ Audio theo năm, bật/tắt hiển thị đề, **upload bù file Audio MP3** cho các đề còn thiếu, quản lý người dùng.

---

## Khởi chạy bằng Docker Compose (Không set cứng DB)

1. Tạo file `.env` từ mẫu và điền mật khẩu PostgreSQL / JWT / Admin:
   ```bash
   cp .env.example .env
   ```
2. Khởi chạy toàn bộ stack (`postgres`, `backend`, `caddy`):
   ```bash
   docker compose up -d --build
   ```
3. Nạp dữ liệu đề thi đã parse vào PostgreSQL (đọc cấu hình từ `.env`):
   ```bash
   python ingestion/parse_toeic_pdfs.py
   python ingestion/seed_postgres.py
   ```
4. Mở trình duyệt tại `http://localhost:8088` (hoặc domain cấu hình trong `APP_DOMAIN`).

---

## Gắn tên miền riêng (HTTPS tự động với Caddy)

Khi đã trỏ bản ghi DNS `A` của tên miền về IP VPS `180.93.113.222`:
- Trên VPS, sửa file `/opt/alumnect/conf.d/ets-toeic.caddy` (từ mẫu `deploy/ets-toeic.caddy`) rồi reload Caddy:
  ```bash
  docker exec alumnect-caddy caddy validate --config /etc/caddy/Caddyfile
  docker exec alumnect-caddy caddy reload --config /etc/caddy/Caddyfile
  ```
- Caddy sẽ tự động cấp và gia hạn chứng chỉ SSL Let's Encrypt.

---

## Tự động Deploy qua GitHub Actions (CI/CD)

Workflow `.github/workflows/deploy.yml` tự động chạy mỗi khi `push` lên nhánh `main` (hoặc chạy tay qua **Actions → Run workflow**):
1. Build & chạy unit test Spring Boot (`mvn clean package`) + build Frontend (`tsc -b && vite build`) trên runner GitHub (không tốn CPU/RAM của VPS).
2. Upload file build sẵn (`app.jar`, `frontend_dist.tar.gz`) sang `/opt/ets-toeic/prebuilt/` trên VPS, khởi động lại stack bằng `docker-compose.prebuilt.yml`, tự đồng bộ `deploy/ets-toeic.caddy` nếu thay đổi, dọn dangling Docker layers và chạy smoke test `https://toeic.adora.io.vn/api/v1/health`.

Cấu hình **duy nhất 1 Repository Secret** tại **GitHub → Settings → Secrets and variables → Actions** (giống dự án `badminton-game`):
- `VPS_SSH_KEY`: nội dung private SSH key đã được cấp quyền trong `/root/.ssh/authorized_keys` trên VPS `180.93.113.222` *(không cần thêm IP, user hay mật khẩu root)*.

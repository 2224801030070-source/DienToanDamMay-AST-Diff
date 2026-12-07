# Hệ thống Phát hiện Thay đổi Thuần Định dạng trong Mã Nguồn bằng So sánh Cây Cú Pháp (AST)

Đề tài nghiên cứu & đồ án môn **Điện toán đám mây** — Hệ thống web hoàn chỉnh cho phép so sánh hai phiên bản mã nguồn, chuẩn hóa cây cú pháp (AST), băm cây con bằng **SHA-256**, kiểm chứng cấu trúc & chú thích để phân loại chính xác thành:
- **`PURE_FORMATTING`** (Xanh lá): Chỉ thay đổi khoảng trắng, thụt lề, xuống dòng, dấu cách hoặc format lại toàn tệp.
- **`COMMENT_ONLY`** (Vàng): Chỉ thêm, sửa hoặc xóa chú thích, không đổi logic.
- **`LOGIC_CHANGE`** (Đỏ): Thay đổi biến, hằng, toán tử, điều kiện, hàm hoặc cấu trúc thực thi (kể cả khi kết hợp với format lại code).
- **`PARSE_ERROR`** (Xám): Mã nguồn lỗi cú pháp (không bao giờ kết luận nhầm là `PURE_FORMATTING`).

## Công nghệ sử dụng

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Shadcn/UI style components, Monaco Editor, Recharts, Axios.
- **Backend**: Python 3.12+, FastAPI, Pydantic, SQLAlchemy, Alembic, Celery + Redis (tác vụ nền tùy chọn).
- **AST Parsers**:
  - **C, C++, Java, JavaScript**: Tree-sitter + grammars tương ứng.
  - **Python**: Python `ast` + `tokenize`.
- **Formatters (Cô lập)**: `clang-format` (C/C++/Java/JS), `black` & `autopep8` (Python).
- **Database & Cloud**: PostgreSQL 16 (fallback SQLite khi phát triển cục bộ không có Postgres), Redis 7, Docker, Docker Compose, GitHub Actions CI/CD, Cloud Run / Render / Vercel.

## Cấu trúc thư mục

```text
├── backend/
│   ├── alembic/                  # Database migrations (Alembic)
│   └── app/
│       ├── analyzers/            # Tree-sitter & Python AST parsers + chuẩn hóa + SHA-256
│       ├── classifiers/          # So sánh cấu trúc cây con, chú thích & phân loại
│       ├── core/                 # Config, DB, security guards, logging, Celery
│       ├── dataset/              # Bộ sinh dữ liệu tự động bằng formatter & validator
│       ├── evaluation/           # Đánh giá Accuracy, Precision, Recall, F1, Confusion Matrix
│       ├── models/               # 7 bảng SQLAlchemy (PostgreSQL JSONB)
│       ├── schemas/              # Pydantic request/response schemas
│       ├── services/             # Analysis & sandboxed formatter services
│       ├── api/                  # REST API routes
│       └── tests/                # 55 unit & integration tests (5 ngôn ngữ)
├── frontend/                     # React + Vite + TypeScript + Monaco + Recharts
├── database/schema.sql           # DDL tham chiếu PostgreSQL
├── docker/                       # Backend & Frontend Dockerfiles + Nginx config
├── docs/                         # Tài liệu kiến trúc & triển khai Cloud
├── scripts/                      # Script sinh dataset mẫu & benchmark thực tế
├── .github/workflows/ci.yml      # GitHub Actions CI
├── docker-compose.yml
├── render.yaml
└── .env.example
```

## Chạy cục bộ (Local Development)

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
Mở Swagger Docs tại: `http://localhost:8000/docs`

### 2. Sinh dữ liệu & Benchmark thực tế (tùy chọn)
```bash
# Từ thư mục backend/ với venv đang bật:
python ../scripts/seed_and_benchmark.py
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```
Truy cập ứng dụng tại: `http://localhost:5173`

## Chạy bằng Docker Compose

```bash
cp .env.example .env
docker compose up -d --build
```
- Web UI: `http://localhost:8080`
- Backend API & Swagger: `http://localhost:8000/docs`

## Chạy kiểm thử (Tests)

```bash
cd backend
pytest -v
```
Bộ kiểm thử kiểm tra toàn bộ 10 kịch bản bắt buộc trên cả 5 ngôn ngữ (`c`, `cpp`, `java`, `javascript`, `python`), thay đổi kết hợp (format + logic), formatter thực tế và luồng API tích hợp.


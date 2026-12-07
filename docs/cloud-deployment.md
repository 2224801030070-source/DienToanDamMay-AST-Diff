# Hướng dẫn triển khai Cloud (Docker Compose, Google Cloud Run, Render, Vercel)

## 1. Triển khai toàn hệ thống bằng Docker Compose

Yêu cầu: Đã cài đặt Docker & Docker Compose.

1. Tạo file `.env` từ mẫu:
   ```bash
   cp .env.example .env
   ```
   Cập nhật `POSTGRES_PASSWORD` và `SECRET_KEY` bằng giá trị bảo mật.

2. Build và khởi chạy các container (`postgres`, `redis`, `backend`, `frontend`):
   ```bash
   docker compose up -d --build
   ```
   (Nếu muốn bật thêm Celery worker xử lý nền với Redis, chạy kèm profile `async`):
   ```bash
   docker compose --profile async up -d --build
   ```

3. Kiểm tra trạng thái:
   - Frontend: `http://localhost:8080`
   - Backend Swagger UI: `http://localhost:8000/docs`
   - Health check: `http://localhost:8000/api/health`

Container `backend` tự động chạy `alembic upgrade head` trước khi khởi động `uvicorn`.

---

## 2. Triển khai Backend lên Google Cloud Run + Cloud SQL (PostgreSQL)

1. **Tạo Cloud SQL PostgreSQL**:
   - Tạo instance PostgreSQL 16 trên Google Cloud SQL.
   - Tạo database `ast_diff_db` và user `ast_user`.

2. **Build & Push Docker image lên Artifact Registry**:
   ```bash
   gcloud builds submit --tag REGION-docker.pkg.dev/PROJECT_ID/ast-repo/ast-backend:latest -f docker/backend.Dockerfile .
   ```

3. **Deploy lên Cloud Run**:
   ```bash
   gcloud run deploy ast-format-detector-api \
     --image REGION-docker.pkg.dev/PROJECT_ID/ast-repo/ast-backend:latest \
     --platform managed \
     --region REGION \
     --allow-unauthenticated \
     --port 8000 \
     --memory 1Gi \
     --cpu 1 \
     --min-instances 0 \
     --max-instances 10 \
     --add-cloudsql-instances PROJECT_ID:REGION:INSTANCE_NAME \
     --set-env-vars "APP_ENV=production,CORS_ORIGINS=https://your-app.vercel.app" \
     --set-secrets "DATABASE_URL=AST_DATABASE_URL:latest,SECRET_KEY=AST_SECRET_KEY:latest"
   ```
   Cloud Run tự động scale số instance từ 0 đến 10 theo tải HTTP thực tế.

---

## 3. Triển khai Backend lên Render

Dự án đã có sẵn file cấu hình [`render.yaml`](../render.yaml) ở thư mục gốc:
1. Push repository lên GitHub.
2. Trên Render Dashboard chọn **New -> Blueprint**, kết nối repo.
3. Render sẽ tự tạo PostgreSQL (`ast-diff-postgres`) và Web Service Docker (`ast-format-detector-api`) sử dụng `docker/backend.Dockerfile` với health check `/api/health`.
4. Cập nhật biến môi trường `CORS_ORIGINS` thành domain Vercel của frontend.

---

## 4. Triển khai Frontend lên Vercel

Dự án đã có sẵn [`frontend/vercel.json`](../frontend/vercel.json) hỗ trợ React Router SPA fallback:
1. Import repo vào Vercel, đặt **Root Directory** = `frontend`.
2. Framework Preset = `Vite`, Build Command = `npm run build`, Output Directory = `dist`.
3. Thêm Environment Variable trên Vercel:
   - `VITE_API_BASE_URL` = `https://<backend-cloud-run-or-render-domain>/api`
4. Deploy và kiểm tra kết nối từ Frontend tới Backend `/api/health`.


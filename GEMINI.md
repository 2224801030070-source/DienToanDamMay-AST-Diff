---
description: Quy tắc workspace cho dự án AST Format Detector - tự động khởi chạy và mở web khi người dùng gõ "chạy".
---

# Quy tắc khởi chạy nhanh dự án (`AST Format Detector`)

Khi người dùng nhắn `"chạy"` (hoặc `"chạy dự án"`, `"mở web"`):

1. Kiểm tra cổng `8000` (Backend FastAPI) và cổng `5173` (Frontend Vite):
   - Nếu cổng `8000` chưa chạy, khởi chạy daemon trong `backend/`:
     `.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000` (`IsDaemon=true`).
   - Nếu cổng `5173` chưa chạy, khởi chạy daemon trong `frontend/`:
     `npm run dev -- --host 0.0.0.0 --port 5173` (`IsDaemon=true`).
2. Mở trực tiếp trình duyệt Chrome tới `http://localhost:5173` bằng PowerShell với `IsDaemon=true` (để Job Object không tự đóng Chrome sau khi lệnh kết thúc):
   `if (Test-Path "C:\Program Files\Google\Chrome\Application\chrome.exe") { Start-Process "C:\Program Files\Google\Chrome\Application\chrome.exe" -ArgumentList "--new-window", "http://localhost:5173" } else { explorer.exe "http://localhost:5173" }; Start-Sleep -Seconds 3; Wait-Process -Name chrome -ErrorAction SilentlyContinue` (`IsDaemon=true`).
3. Trả lời ngắn gọn kèm link `http://localhost:5173` và `http://localhost:8000/docs`.


# Tài liệu Tổng quan, Nghiệp vụ, Vận hành & Thuyết trình Hệ thống AST Diff

Tài liệu này tổng hợp đầy đủ kiến thức về đề tài **"Phát hiện thay đổi thuần định dạng trong mã nguồn bằng so sánh cây cú pháp (AST)"** để bạn đọc hiểu, vận hành demo trực tiếp và thuyết trình trước giảng viên / hội đồng môn **Điện toán đám mây**.

---

## 1. Tổng quan đề tài & Bài toán nghiệp vụ

### 1.1. Vấn đề thực tế (Tại sao cần hệ thống này?)
Trong phát triển phần mềm và chấm bài lập trình:
- Khi lập trình viên chạy công cụ định dạng mã (`clang-format`, `Black`, `autopep8`) hoặc chỉnh lại dấu cách, thụt lề, xuống dòng, dấu ngoặc `{ }`, công cụ so sánh văn bản truyền thống (**Text Diff / `git diff`**) sẽ báo hàng chục đến hàng trăm dòng thay đổi.
- Người review code hoặc hệ thống kiểm thử tự động (CI/CD) **không phân biệt được** đó chỉ là sửa định dạng / sửa chú thích hay là thay đổi logic thực sự. Hậu quả là mất thời gian review, kích hoạt chạy lại build/test không cần thiết, hoặc bỏ sót lỗi logic ẩn bên trong một commit "reformat code".

### 1.2. Mục tiêu & 4 nhãn phân loại của hệ thống
Hệ thống nhận hai phiên bản mã nguồn (**Original** và **Modified**) của 5 ngôn ngữ (**C, C++, Java, JavaScript, Python**) và phân loại chính xác thành 4 nhóm:

1. **`PURE_FORMATTING` (Xanh lá — Thuần định dạng)**: Chỉ thay đổi khoảng trắng, tab, thụt lề, xuống dòng, dấu ngoặc kép JS hoặc chạy lại formatter; cây cú pháp logic và chú thích giống hệt nhau 100%.
2. **`COMMENT_ONLY` (Vàng — Chỉ sửa chú thích)**: Thêm, xóa hoặc sửa nội dung comment (`#`, `//`, `/* ... */`), không làm thay đổi cấu trúc thực thi của chương trình.
3. **`LOGIC_CHANGE` (Đỏ — Thay đổi logic)**: Thay đổi tên biến, giá trị hằng, toán tử (`+` -> `-`, `>` -> `>=`), điều kiện `if/else`, thêm/xóa hàm, đổi thứ tự câu lệnh — **kể cả trường hợp vừa format lại toàn tệp vừa sửa logic**.
4. **`PARSE_ERROR` (Xám — Lỗi cú pháp)**: Một trong hai phiên bản có lỗi cú pháp (`SyntaxError` hoặc Tree-sitter `has_error`). Hệ thống cảnh báo ngay vị trí lỗi và **tuyệt đối không** kết luận nhầm là `PURE_FORMATTING`.

---

## 2. Kiến trúc hệ thống & Điện toán đám mây

### 2.1. Kiến trúc 3 tầng tách biệt (Decoupled Architecture)
```text
[Frontend: React + TypeScript + Vite + Tailwind + Monaco + Recharts]
                         │  REST JSON (Axios)
                         ▼
[Backend API: Python + FastAPI + Pydantic + SQLAlchemy + Alembic]
                         │
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
[Tree-sitter]     [Python ast]    [Sandboxed Formatters]
(C, C++, Java,    (+ tokenize)    (clang-format, Black,
 JavaScript)                       autopep8)
        └────────────────┼────────────────┘
                         ▼
     [PostgreSQL 16 (JSONB)]  +  [Redis 7 / Celery Worker]
```

### 2.2. Thiết kế Cơ sở dữ liệu (7 bảng PostgreSQL)
Quản lý qua SQLAlchemy ORM ([db_models.py](file:///d:/DienToanDamMay/backend/app/models/db_models.py)) và Alembic migration ([0001_initial_schema.py](file:///d:/DienToanDamMay/backend/alembic/versions/0001_initial_schema.py)):
1. `users`: thông tin người thực hiện phân tích.
2. `analysis_history`: metadata mỗi lần so sánh (tiêu đề, ngôn ngữ, nhãn phân loại, mức độ thay đổi, số dòng Text Diff, số node AST đổi, % tương đồng, thời gian xử lý ms).
3. `source_files`: lưu nội dung bản gốc/bản sửa, mã băm SHA-256 của tệp, số dòng, dung lượng byte.
4. `analysis_results`: lưu cây AST JSONB hai phiên bản, root SHA-256 hash, danh sách `logic_hunks`, `comment_hunks` và `text_diff_unified`.
5. `dataset_pairs`: bộ dữ liệu gán nhãn phục vụ thực nghiệm (`ground_truth_label`, `predicted_label`, `source_type`, `split` = `development` hoặc `test`).
6. `evaluation_results`: kết quả các lần chạy đánh giá (Accuracy, Precision, Recall, F1-score, Confusion Matrix, đối chiếu Text Diff Baseline).
7. `processing_metrics`: ghi nhận thời gian và trạng thái thực thi từng lần phân tích.

### 2.3. Hạ tầng Cloud, Docker & Bảo mật
- **Container hóa**: [docker-compose.yml](file:///d:/DienToanDamMay/docker-compose.yml) điều phối `postgres`, `redis`, `backend`, `frontend` (Nginx reverse proxy) và profile `async` cho `celery_worker`.
- **CI/CD**: [ci.yml](file:///d:/DienToanDamMay/.github/workflows/ci.yml) tự động kiểm thử backend (`pytest`), kiểm tra migration PostgreSQL (`alembic upgrade head`), build frontend và kiểm tra Docker build.
- **Triển khai Cloud**: Hỗ trợ Backend lên **Google Cloud Run** hoặc **Render** ([render.yaml](file:///d:/DienToanDamMay/render.yaml)), Frontend lên **Vercel** ([vercel.json](file:///d:/DienToanDamMay/frontend/vercel.json)) — chi tiết tại [cloud-deployment.md](file:///d:/DienToanDamMay/docs/cloud-deployment.md).
- **Bảo mật ([security.py](file:///d:/DienToanDamMay/backend/app/core/security.py), [formatter_service.py](file:///d:/DienToanDamMay/backend/app/services/formatter_service.py))**:
  - Không bao giờ thực thi (`eval`/`exec`/compile-run) mã nguồn người dùng.
  - Whitelist phần mở rộng tệp, giới hạn dung lượng `512 KB`, lọc tên tệp chống Path Traversal.
  - Chạy `clang-format`, `black`, `autopep8` qua `subprocess` không `shell=True`, truyền dữ liệu qua `stdin`, timeout `5s`, biến môi trường tối giản (không lộ `DATABASE_URL`/`SECRET_KEY`), giới hạn CPU/RAM trên Linux.

---

## 3. Luồng thuật toán AST 9 bước (Trọng tâm thuyết trình)

Khi người dùng bấm **So sánh**, Backend thực thi pipeline trong [classifier.py](file:///d:/DienToanDamMay/backend/app/classifiers/classifier.py):

1. **Tiếp nhận & Kiểm tra an toàn**: Chuẩn hóa xuống dòng `\r\n` -> `\n`, kiểm tra ngôn ngữ và giới hạn kích thước.
2. **Phân tích cú pháp (Parse Guard)**:
   - Python dùng `ast.parse` + `tokenize.generate_tokens`.
   - C, C++, Java, JS dùng `Tree-sitter`.
   - Nếu có lỗi cú pháp -> trả về `PARSE_ERROR` ngay.
3. **Tách chú thích khỏi cây logic**: Mọi comment (`#`, `//`, `/* */`) được trích xuất sang danh sách `comments` riêng; cây logic không chứa comment.
4. **Chuẩn hóa cây (AST Normalization)**:
   - Loại bỏ thông tin vị trí dòng/cột khỏi cấu trúc so sánh và khỏi phép băm (chỉ giữ metadata vị trí để tô sáng dòng trên giao diện).
   - Loại bỏ khoảng trắng, tab, ký tự xuống dòng thừa.
   - Chuẩn hóa khoảng trắng thụt lề của từng comment để việc dời lề comment không bị hiểu nhầm là sửa nội dung comment.
5. **Băm cây con bottom-up bằng SHA-256**: Mỗi node tính `SHA256(node_type | value | child_hashes)`.
6. **So sánh kết hợp Hash + Cấu trúc + Token** ([ast_comparator.py](file:///d:/DienToanDamMay/backend/app/classifiers/ast_comparator.py)):
   - Không chỉ tin vào hash: kiểm chứng lại đệ quy `node_type`, `value`, số lượng con và chuỗi token chuẩn hóa.
   - Dùng `SequenceMatcher` căn chỉnh danh sách node con để nhận diện chính xác node `unchanged`, `added`, `removed`, `modified` và tính `% tương đồng AST`.
7. **Đối chiếu chú thích**: Dùng `SequenceMatcher` so sánh danh sách comment chuẩn hóa.
8. **Tính toán Text Diff đối chứng**: Dùng `difflib.unified_diff` đếm số dòng thay đổi theo văn bản.
9. **Ra quyết định phân loại**:
   - Lỗi cú pháp -> `PARSE_ERROR`.
   - Cây logic thay đổi -> `LOGIC_CHANGE` (dù có format hay sửa comment kèm theo).
   - Cây logic giữ nguyên nhưng comment đổi -> `COMMENT_ONLY`.
   - Cây logic và comment đều giữ nguyên -> `PURE_FORMATTING`.

---

## 4. Chức năng chi tiết & Cách vận hành Web (7 mục Menu)

### 4.1. Khởi chạy web
- **Cách 1 (Khuyến nghị trên máy bạn)**: Mở `d:\DienToanDamMay`, nhấp đúp **`Chay_Du_An.bat`** hoặc bấm **`Ctrl + Shift + B`** trong Antigravity.
- **Cách 2**: Nhắn **`chạy`** cho trợ lý AI trong Antigravity rồi mở `http://localhost:5173`.
- **Link API Swagger**: `http://localhost:8000/docs`.

### 4.2. Chi tiết 7 màn hình
1. **Dashboard** (`/`): Theo dõi tổng số lượt phân tích, tổng cặp Dataset, độ chính xác thực tế từ Evaluation, thời gian xử lý TB, số lượng từng loại thay đổi, biểu đồ tròn & biểu đồ theo ngày, và danh sách phân tích gần đây (bấm vào 1 dòng để mở lại ngay).
2. **Compare Code** (`/compare`):
   - Chọn ngôn ngữ (`Python`, `C`, `C++`, `Java`, `JavaScript`).
   - Dán code vào 2 khung Monaco Editor hoặc bấm **Nạp tệp**.
   - Dùng nhanh các nút **Mẫu thử nhanh** (*Chỉ đổi định dạng*, *Chỉ thêm chú thích*, *Sửa logic code*, *Lỗi cú pháp*) hoặc bấm **Chạy Formatter** (`clang-format` / `Black`) ở góc trên để tự động định dạng khung bên phải.
   - Bấm **So sánh (Compare)** -> xem kết luận màu sắc, chỉ số `Text Diff` vs `AST Nodes`, và 3 tab bên dưới (*Chi tiết thay đổi*, *Cây cú pháp AST*, *Text Diff*).
3. **AST Explorer** (`/ast-explorer`): So sánh hai cây cú pháp song song, tìm kiếm node/tên biến, lọc **Chỉ hiện node khác biệt**, xem mã hash SHA-256 từng node con.
4. **Dataset** (`/dataset`):
   - Xem tiến độ thực tế hướng tới mục tiêu **1.000 cặp** (hiện có **121 cặp** đã kiểm chứng).
   - Dùng mục **Sinh dữ liệu tự động bằng Formatter** để chạy `clang-format` / `Black` / `autopep8` tạo thêm mẫu mới (hệ thống tự kiểm tra cú pháp trước và sau formatter).
   - Cho phép thêm cặp thủ công, sửa nhãn trực tiếp trên bảng, xóa, xem trước code, nhập/xuất **CSV** hoặc **JSON**.
5. **Evaluation** (`/evaluation`):
   - Chọn tập (`Test`, `Development`, `Toàn bộ`) -> bấm **Chạy đánh giá**.
   - Hiển thị kiểm tra rò rỉ dữ liệu giữa `Development` và `Test`, các chỉ số **Accuracy, Precision, Recall, F1-score**, **Confusion Matrix 3×3**, biểu đồ đối chiếu **AST + SHA-256 vs Text Diff Baseline**, và biểu đồ theo từng ngôn ngữ.
6. **History** (`/history`): Lọc lịch sử theo ngôn ngữ, phân loại, trạng thái, tìm kiếm theo tiêu đề, mở lại vào Compare/AST Explorer hoặc xóa.
7. **Settings** (`/settings`): Xem trạng thái trực tiếp 5 parser, phiên bản formatter (`clang-format 20.1.8`, `black 25.12.0`, `autopep8 2.3.2`), database engine và các giới hạn bảo mật.

---

## 5. Kịch bản Demo nhanh khi thuyết trình (Gợi ý 5 phút)

1. **Mở Dashboard (`/`)**: Giới thiệu tổng quan bài toán, kiến trúc và các số liệu thực tế đang có trên hệ thống.
2. **Vào Compare Code (`/compare`)**:
   - Chọn ngôn ngữ **C** hoặc **Python**, bấm mẫu **Chỉ đổi định dạng** (hoặc bấm **Chạy Formatter** để máy tự format lại code lộn xộn).
   - Bấm **So sánh**: chỉ ra **Text Diff báo đổi nhiều dòng** nhưng hệ thống kết luận **`PURE_FORMATTING`** (màu xanh, `AST Nodes = 0`, tương đồng `100%`, SHA-256 gốc khớp nhau).
   - Chuyển sang mẫu **Sửa logic code** (đổi `>` thành `>=` hoặc đổi toán tử `+` thành `-`) rồi bấm **So sánh** -> hệ thống bắt chính xác **`LOGIC_CHANGE`** (màu đỏ) và tô sáng đúng dòng logic thay đổi trong Monaco Editor.
   - Chuyển sang tab **Cây cú pháp AST** (hoặc bấm **Mở toàn màn hình AST**) để chỉ rõ node nào trên cây bị đổi màu đỏ.
   - Thử nhanh mẫu **Lỗi cú pháp** -> chứng minh hệ thống trả về **`PARSE_ERROR`** chứ không kết luận sai.
3. **Vào Dataset (`/dataset`)**: Cho thấy tiến độ thực tế (**121 / 1.000**), thử sinh thêm 1–2 mẫu bằng formatter thật hoặc xem trước cặp code.
4. **Vào Evaluation (`/evaluation`)**: Chỉ vào biểu đồ **AST + SHA-256 vs Text Diff Baseline** (AST đạt **100%** trên 121 cặp kiểm chứng trong khi Text Diff chỉ đạt **17.36%** do nhầm toàn bộ các ca format & comment là sửa logic), cùng tốc độ xử lý trung bình **~1 ms/cặp**.

---

## 6. Cách kiểm thử (Testing)

### 6.1. Chạy bộ kiểm thử tự động Backend (`pytest`)
Mở PowerShell tại `d:\DienToanDamMay\backend` và chạy:
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
Bộ test gồm **55 test case** ([test_ast_classifier.py](file:///d:/DienToanDamMay/backend/app/tests/test_ast_classifier.py) và [test_api.py](file:///d:/DienToanDamMay/backend/app/tests/test_api.py)) kiểm tra đủ **10 kịch bản bắt buộc trên cả 5 ngôn ngữ** (`c`, `cpp`, `java`, `javascript`, `python`):
1. Chỉ đổi khoảng trắng -> `PURE_FORMATTING`
2. Chỉ đổi thụt lề -> `PURE_FORMATTING`
3. Chạy formatter thực (`clang-format`, `Black`, `autopep8`) -> `PURE_FORMATTING`
4. Chỉ thêm/sửa chú thích -> `COMMENT_ONLY`
5. Đổi tên biến -> `LOGIC_CHANGE`
6. Đổi giá trị biến -> `LOGIC_CHANGE`
7. Đổi điều kiện `if` -> `LOGIC_CHANGE`
8. Thêm hàm mới -> `LOGIC_CHANGE`
9. Đổi toán tử -> `LOGIC_CHANGE`
10. Lỗi cú pháp -> `PARSE_ERROR`
- Cộng thêm test thay đổi kết hợp (vừa format vừa sửa logic -> `LOGIC_CHANGE`), test chặn tệp đuôi lạ (`.exe`), và test luồng sinh Dataset + Evaluation qua REST API.

### 6.2. Chạy Benchmark trên Dataset & Kiểm tra Frontend / PostgreSQL Migration
- **Sinh dataset kiểm chứng & chạy benchmark**:
  ```powershell
  cd d:\DienToanDamMay\backend
  .\.venv\Scripts\python.exe ..\scripts\seed_and_benchmark.py
  ```
- **Kiểm tra Build Frontend (TypeScript + Vite)**:
  ```powershell
  cd d:\DienToanDamMay\frontend
  npm run build
  ```
- **Kiểm tra sinh DDL PostgreSQL từ Alembic**:
  ```powershell
  cd d:\DienToanDamMay\backend
  $env:DATABASE_URL="postgresql+psycopg://ast_user:pass@localhost:5432/ast_diff_db"
  .\.venv\Scripts\alembic.exe upgrade head --sql
  ```


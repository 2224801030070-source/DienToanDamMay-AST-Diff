# Kiến trúc hệ thống: Phát hiện thay đổi thuần định dạng trong mã nguồn bằng so sánh cây cú pháp (AST)

## 1. Tổng quan kiến trúc

Hệ thống được thiết kế theo mô hình **Cloud-Native Microservices / Decoupled 3-Tier Architecture**, tách biệt hoàn toàn Frontend (SPA), Backend (REST API + Analysis Engine), và tầng lưu trữ (PostgreSQL + Redis).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          CLIENT / BROWSER                               │
│   React 18 + TypeScript + Vite + Tailwind + Shadcn/UI + Monaco Editor   │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTPS / REST JSON (Axios)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     BACKEND API LAYER (FastAPI)                         │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │
│  │ /compare    │ │ /history    │ │ /dataset    │ │ /evaluation       │  │
│  └──────┬──────┘ └──────┬──────┘ └──────┬──────┘ └─────────┬─────────┘  │
│         └───────────────┴───────────────┴──────────────────┘            │
│                                    │                                    │
│  ┌─────────────────────────────────▼─────────────────────────────────┐  │
│  │                     ANALYSIS & AST ENGINE                         │  │
│  │  1. Security Validator (size, extension, traversal, no execution) │  │
│  │  2. Language Parser:                                              │  │
│  │     - Python: ast.parse + tokenize (comments)                     │  │
│  │     - C, C++, Java, JS: Tree-sitter grammars                      │  │
│  │  3. AST Normalizer (strip line/col, whitespace, isolate comments) │  │
│  │  4. Bottom-up SHA-256 Subtree Hasher                              │  │
│  │  5. Structural & Token Tree Comparator + Comment Differ           │  │
│  │  6. Sandboxed Formatter Runner (clang-format, black, autopep8)    │  │
│  └─────────────────────────────────┬─────────────────────────────────┘  │
└────────────────────────────────────┼────────────────────────────────────┘
                                     │
                 ┌───────────────────┴───────────────────┐
                 ▼                                       ▼
┌─────────────────────────────────┐     ┌─────────────────────────────────┐
│      PostgreSQL 16 Database     │     │     Redis 7 (Optional Queue)    │
│  - users                        │     │  - Celery / async batch jobs    │
│  - analysis_history             │     │  - Evaluation & generator cache │
│  - source_files                 │     └─────────────────────────────────┘
│  - analysis_results (JSONB)     │
│  - dataset_pairs                │
│  - evaluation_results           │
│  - processing_metrics           │
└─────────────────────────────────┘
```

## 2. Pipeline Thuật toán Phân loại (9 Bước)

1. **Tiếp nhận đầu vào**: Nhận 2 phiên bản mã nguồn (`original_code`, `modified_code`), kiểm tra dung lượng (`MAX_CODE_SIZE_BYTES`) và ngôn ngữ hợp lệ (`c`, `cpp`, `java`, `javascript`, `python`).
2. **Kiểm tra cú pháp (Parse Guard)**: Phân tích cú pháp bằng Tree-sitter (C/C++/Java/JS) hoặc `ast.parse` + `tokenize` (Python). Nếu phát hiện `SyntaxError` hoặc Tree-sitter `has_error` / `is_missing` -> trả về **`PARSE_ERROR`** ngay lập tức kèm vị trí dòng/cột lỗi.
3. **Trích xuất cây cú pháp & chú thích tách biệt**:
   - Mọi node chú thích (`comment`, `line_comment`, `block_comment`, `tokenize.COMMENT`) được tách khỏi cây logic để đưa vào luồng chuẩn hóa chú thích.
   - Cây logic giữ lại toàn bộ cấu trúc cú pháp, từ khóa, toán tử, định danh và giá trị hằng.
4. **Chuẩn hóa cây (AST Normalization)**:
   - Loại bỏ thông tin dòng/cột khỏi biểu diễn chuẩn hóa (nhưng giữ metadata dòng/cột riêng để highlight trên giao diện).
   - Loại bỏ khoảng trắng, tab, ký tự xuống dòng.
   - Chuẩn hóa chuỗi chú thích (bỏ khoảng trắng thụt lề đầu/cuối mỗi chú thích để việc format lại vị trí chú thích không bị nhầm là thay đổi nội dung chú thích).
5. **Băm cây con SHA-256 (Bottom-up Subtree Hashing)**:
   - Mỗi node được tính `subtree_hash = SHA256(node_type + ":" + normalized_value + ":" + join(child_hashes))`.
6. **So sánh cấu trúc cây & token (Không chỉ dựa vào hash)**:
   - Thực hiện đối chiếu đệ quy từng node (`type`, `value`, `children`) kết hợp với `subtree_hash` để xác định chính xác danh sách node `unchanged`, `modified`, `added`, `removed`.
7. **So sánh chú thích**:
   - So sánh danh sách chú thích chuẩn hóa bằng `SequenceMatcher` để tìm các chú thích thêm/xóa/sửa.
8. **Tính toán chỉ số**:
   - `text_diff_lines`: số dòng thêm/xóa theo `difflib.unified_diff`.
   - `ast_changed_nodes`: tổng số node logic thêm/xóa/sửa.
   - `ast_similarity`: tỷ lệ phần trăm tương đồng cấu trúc cây.
9. **Phân loại cuối cùng**:
   - Lỗi cú pháp ở bất kỳ phiên bản nào -> **`PARSE_ERROR`**.
   - Cây logic có sự khác biệt (kể cả khi có kèm format hoặc đổi chú thích) -> **`LOGIC_CHANGE`**.
   - Cây logic giống nhau hoàn toàn, chỉ có chú thích thay đổi -> **`COMMENT_ONLY`**.
   - Cây logic và chú thích đều giống nhau -> **`PURE_FORMATTING`**.

## 3. Bảo mật & Cô lập (Security by Design)

- **Không bao giờ thực thi mã nguồn người dùng** (`eval`, `exec`, compile & run bị cấm hoàn toàn).
- **Kiểm tra phần mở rộng & kích thước tệp**: Chỉ chấp nhận `.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp`, `.java`, `.js`, `.jsx`, `.mjs`, `.py`; giới hạn mặc định 512 KB.
- **Chống Path Traversal**: Làm sạch tên tệp bằng `os.path.basename` + regex whitelist, không ghi tệp người dùng trực tiếp theo đường dẫn đầu vào.
- **Cô lập Formatter**: `clang-format`, `black`, `autopep8` được gọi qua `subprocess` không dùng `shell=True`, truyền dữ liệu qua `stdin` hoặc thư mục tạm riêng, giới hạn timeout (5s) và giới hạn CPU/RAM (`resource.setrlimit` trên Linux).


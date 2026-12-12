#!/usr/bin/env node
// Xuất bản dữ liệu GỌN cho trình duyệt khách (thêm 12/12/2026).
//
// data.json chứa cả ~1.300 căn đã ẩn (~250 KB gzip) và nguon-anh.json chứa
// lịch sử phiên bản ảnh (~320 KB gzip) — trang chủ trước đây tải cả hai mỗi
// lượt xem. Script này sinh:
//   - data-web.json                 : chỉ các căn "Hiển thị trên Web" = Có
//   - anh-can-ho/nguon-anh-web.json : chỉ "items" của các căn đang hiển thị
// Trình duyệt ưu tiên hai file gọn; thiếu/hỏng thì tự quay về file gốc.
// KHÔNG sửa data.json hay nguon-anh.json. Cờ --thu: chỉ in kích thước.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DRY = process.argv.includes("--thu");
const txt = v => String(v == null ? "" : v).trim();
const hien = r => ["có", "co", "yes", "true"].includes(
  txt(r["Hiển thị trên Web"] || r["Hiển thị trên web"] || r["Hiển thị"]).toLowerCase());

function ghi(rel, value) {
  const body = JSON.stringify(value);
  const path = join(ROOT, rel);
  const old = existsSync(path) ? readFileSync(path, "utf8") : "";
  const kb = n => (n / 1024).toFixed(0) + " KB";
  console.log(`${rel}: ${kb(body.length)} (gzip ${kb(gzipSync(body).length)})` +
    (old === body ? " — không đổi" : ""));
  if (!DRY && old !== body) writeFileSync(path, body, "utf8");
}

const rows = JSON.parse(readFileSync(join(ROOT, "data.json"), "utf8"));
if (!Array.isArray(rows) || !rows.length) throw new Error("data.json rỗng/bất thường");
const visible = rows.filter(hien);
if (!visible.length) throw new Error("Không có căn hiển thị — không ghi data-web.json");
ghi("data-web.json", visible);

const manifestPath = join(ROOT, "anh-can-ho/nguon-anh.json");
if (existsSync(manifestPath)) {
  const m = JSON.parse(readFileSync(manifestPath, "utf8"));
  const codes = new Set(visible.map(r => txt(r["Mã nội bộ"])));
  const items = {};
  for (const [code, item] of Object.entries((m && m.items) || {}))
    if (codes.has(code)) items[code] = item;
  ghi("anh-can-ho/nguon-anh-web.json", { version: 1, items });
}

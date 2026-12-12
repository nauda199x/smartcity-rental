/* anh-bo-sung.js — tự hiện ảnh cho trang chi tiết đang báo "Căn này đang cập nhật ảnh"
 * (thêm 12/12/2026).
 *
 * Trang chi tiết là HTML tĩnh, chỉ được dựng lại vài lần mỗi ngày. Khi ảnh của
 * căn vừa được quét từ thư mục Drive của CTV (anh-can-ho/nguon-anh-web.json),
 * trang cũ vẫn hiện ô "đang cập nhật ảnh" tới lượt dựng sau. Script này chỉ chạy
 * khi trang có ô đó: tra mã căn → lấy danh sách ảnh → ưu tiên ảnh WebP trong
 * repo (anh-map.json), thiếu thì dùng thumbnail Drive → vẽ lại khung ảnh và
 * nối với trình xem toàn màn hình (window.MoGallery).
 * Lỗi ở bất kỳ bước nào: giữ nguyên ô thông báo cũ.
 */
(function () {
  "use strict";
  function chay() {
    var gallery = document.querySelector("main .gallery");
    if (!gallery || !gallery.querySelector(".ct-no-photo") || !window.fetch) return;
    var m = location.pathname.match(/^\/can-ho\/([^/]+)\/?$/);
    if (!m) return;
    var slug = decodeURIComponent(m[1]);
    var json = function (u) {
      return fetch(u, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    };
    Promise.all([json("/can-ho/danh-sach-trang.json"), json("/anh-can-ho/nguon-anh-web.json"),
                 json("/anh-can-ho/anh-map.json")]).then(function (kq) {
      var trang = kq[0], nguon = kq[1], map = kq[2] || {};
      var ma = trang && trang[slug] && trang[slug].ma;
      var item = ma && nguon && nguon.items && nguon.items[ma];
      var ids = item && Array.isArray(item.photos) ? item.photos.filter(function (x) {
        return /^[A-Za-z0-9_-]{10,}$/.test(x);
      }) : [];
      if (!ids.length) return;
      var urls = ids.map(function (id) {
        var p = map[id];
        return p && /^\/anh-can-ho\/[^"'<>]+\.webp$/.test(p) ? p
          : "https://drive.google.com/thumbnail?id=" + id + "&sz=w1000";
      });
      var h1 = document.querySelector("main h1");
      var ten = h1 ? h1.textContent.trim() : "Căn hộ Vinhomes Smart City";
      gallery.querySelectorAll(".ct-no-photo,.ct-gallery-all").forEach(function (el) { el.remove(); });
      gallery.classList.remove("ct-gallery-empty-source");
      gallery.classList.add("ct-gallery");
      var dau = gallery.firstChild;
      urls.forEach(function (u, i) {
        var img = document.createElement("img");
        img.src = u;
        img.alt = "Ảnh " + (i + 1) + " – " + ten;
        img.loading = i ? "lazy" : "eager";
        img.decoding = "async";
        img.width = 800; img.height = 600;
        img.setAttribute("role", "button");
        img.setAttribute("tabindex", "0");
        var mo = function () { if (typeof window.MoGallery === "function") window.MoGallery(urls, i); };
        img.addEventListener("click", mo);
        img.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); mo(); }
        });
        gallery.insertBefore(img, dau);
      });
      var nut = document.createElement("button");
      nut.type = "button";
      nut.className = "ct-gallery-all";
      nut.textContent = "Xem tất cả " + urls.length + " ảnh";
      nut.addEventListener("click", function () {
        if (typeof window.MoGallery === "function") window.MoGallery(urls, 0);
      });
      gallery.appendChild(nut);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", chay);
  else chay();
})();

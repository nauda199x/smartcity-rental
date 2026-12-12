/*!
 * dong-bo-can.js  v3 — Đồng bộ HAI CHIỀU cho 25 trang danh mục tĩnh
 * timthuesmartcity.com
 *
 * v1 chỉ ẩn căn đã thuê. v2 dựng lại toàn bộ lưới căn từ data.json:
 *   - Căn đã tắt "Hiển thị trên Web"  -> biến mất
 *   - Căn mới nhập vào Sheet          -> tự xuất hiện
 *   - Giá / diện tích / nội thất đổi  -> tự cập nhật theo dữ liệu mới
 * v3 thêm album ảnh: thẻ căn hộ nào có ảnh trong "Danh sách ảnh" thì bấm
 *   được để xem toàn bộ ảnh, giống hệt trang chủ. Trước đây trang danh mục
 *   chỉ hiện 1 ảnh bìa và không bấm được gì.
 *
 * AN TOÀN: nếu tải data.json thất bại hoặc trang không khai báo bộ lọc
 * -> KHÔNG đụng gì vào trang, giữ nguyên 100% nội dung tĩnh.
 *
 * Mỗi trang khai báo điều kiện lọc riêng trong thẻ:
 *   <script type="application/json" id="bo-loc-trang">{...}</script>
 * Các khóa hỗ trợ: loai, phanKhu, noiThat, giaTren (lớn hơn), giaMax (nhỏ hơn hoặc bằng)
 */
(function () {
  "use strict";

  var NGUON = "/data.json";
  var NGUON_ANH = "/anh-can-ho/anh-map.json";
  var NGUON_TRANG_CT = "/can-ho/danh-sach-trang.json";
  var SDT = "0977923284";

  /* Bảng tra ảnh đã di dời về repo: drive_id -> đường dẫn ảnh trong repo.
     Nạp một lần lúc script khởi động. Nếu nạp lỗi thì để rỗng — site vẫn chạy
     bình thường với ảnh Drive như trước. */
  var anhTrongRepo = {};
  var videoTheoMa = {};

    // Snapshot thư mục Drive được quét riêng; Sheet mới hơn luôn được ưu tiên.
    let anhTheoMa = {};
    async function napNguonAnh() {
      try {
        let response = await fetch("/anh-can-ho/nguon-anh-web.json", { cache: "no-cache" });
        if (!response.ok) response = await fetch("/anh-can-ho/nguon-anh.json", { cache: "no-cache" });
        if (!response.ok) return;
        const data = await response.json();
        if (data && data.version === 1 && data.items) anhTheoMa = data.items;
      } catch (err) { /* Dùng dữ liệu Sheet khi snapshot không tải được. */ }
    }
    function apDungAnh(row) {
      const text = value => String(value == null ? "" : value).trim();
      const ident = value => {
        const url = text(value), match = url.match(/(?:[?&]id=|\/file\/d\/)([A-Za-z0-9_-]+)/);
        return match ? match[1] : url;
      };
      const parts = [ident(row["Ảnh đại diện"])].concat(
        text(row["Danh sách ảnh"]).split(/\r?\n/).filter(x => x.trim()).map(ident));
      if (text(row["Thư mục ảnh CTV"])) parts.push("folder:" + text(row["Thư mục ảnh CTV"]));
      const source = parts.join("|");
      const item = anhTheoMa[text(row["Mã nội bộ"])];
      if (!item || item.source !== source || !Array.isArray(item.photos) ||
          item.photos.some(id => typeof id !== "string" || !/^[A-Za-z0-9_-]{10,}$/.test(id)) ||
          item.cover !== (item.photos[0] || item.poster || "") ||
          (item.cover && !/^[A-Za-z0-9_-]{10,}$/.test(item.cover))) return row;
      const url = id => id ? "https://drive.google.com/thumbnail?id=" + id + "&sz=w1000" : "";
      return { ...row, "Ảnh đại diện": url(item.cover), "Danh sách ảnh": item.photos.map(url).join("\n") };
    }


  function napVideo() {
    return fetch("/video-can-ho/manifest.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.version === 1 && d.items) videoTheoMa = d.items;
      }).catch(function () {});
  }

  function videoCuaCan(r) {
    var media = videoTheoMa[chuan(r["Mã nội bộ"])] || {};
    return {
      cover: /^\/video-can-ho\/[a-f0-9]{20}\.webp$/.test(media.cover || "") ? media.cover : "",
      videos: (Array.isArray(media.videos) ? media.videos : []).map(function (url) {
        var source = media.sources && media.sources[url];
        return source && /^\/video-can-ho\/[a-f0-9]{20}\.mp4$/.test(source.src || "") ? source.src : "";
      }).filter(Boolean)
    };
  }

  /* Bảng tra ngược mã nội bộ -> slug trang chi tiết, dựng từ
     can-ho/danh-sach-trang.json. Nạp một lần lúc script khởi động. Nếu nạp
     lỗi thì để rỗng — lưới căn vẫn dựng bình thường, chỉ là không có liên
     kết sang trang chi tiết. */
  var trangChiTiet = {};

  /* Luôn resolve, kể cả khi file không tồn tại hoặc hỏng: lưới căn phải được
     dựng trong mọi trường hợp. */
  function napBanDoAnh() {
    return fetch(NGUON_ANH, { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && typeof d === "object") anhTrongRepo = d; })
      .catch(function () { /* giữ nguyên map rỗng -> dùng ảnh Drive */ });
  }

  /* Luôn resolve, kể cả khi file không tồn tại hoặc hỏng — cùng khuôn mẫu
     napBanDoAnh(): một file phụ không được phép làm hỏng lưới căn. */
  function napTrangChiTiet() {
    return fetch(NGUON_TRANG_CT, { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || typeof d !== "object") return;
        var bang = {};
        for (var slug in d) {
          if (!d.hasOwnProperty(slug)) continue;
          var ma = d[slug] && d[slug].ma;
          if (ma) bang[ma] = slug;
        }
        trangChiTiet = bang;
      })
      .catch(function () { /* giữ nguyên bảng rỗng -> không có liên kết */ });
  }

  function chuan(v) { return String(v == null ? "" : v).trim(); }
  // Thu Thảo: mã hiện cho khách là STT (4127), không phải khóa TT.2N.4127.
  function maCanHienThi(r) {
    var id = chuan(r["Mã nội bộ"]);
    var m = /^TT\.(?:ST|1N|2N|2NP|3N)\.(\d{3,6})$/.exec(id);
    if (!m) return id;
    var stt = chuan(r["Mã căn"]);
    return /^\d{3,6}$/.test(stt) ? stt : m[1];
  }
  function khoa(v) { return chuan(v).toLowerCase(); }
  function esc(v) {
    return chuan(v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function laCanHopLe(r) {
    var v = khoa(r["Hiển thị trên Web"] || r["Hiển thị trên web"] || r["Hiển thị"]);
    return v === "có" || v === "co" || v === "yes" || v === "true";
  }

  function soTien(v) {
    if (typeof v === "number") return v;
    return Number(chuan(v).replace(/[^\d]/g, "") || 0);
  }

  function dienTich(v) {
    if (typeof v === "number") return v;
    return parseFloat(chuan(v).replace(",", ".").replace(/[^\d.]/g, "")) || 0;
  }

  function dinhDangGia(p) {
    if (!p) return "Liên hệ";
    if (p % 1000000 === 0) return (p / 1000000) + " triệu";
    return String(Math.round(p / 100000) / 10).replace(".", ",") + " triệu";
  }

  /* ---------- Tách & chuẩn hoá link ảnh/video (giống hệt logic trang chủ) ---------- */
  function splitLinks(v) {
    if (Array.isArray(v)) {
      var raMang = [];
      for (var j = 0; j < v.length; j++) if (v[j]) raMang.push(v[j]);
      return raMang;
    }
    var s = chuan(v);
    if (!s) return [];
    var mieng = s.split(/[\n,;]+/);
    var ra = [];
    for (var i = 0; i < mieng.length; i++) {
      var p = String(mieng[i]).trim();
      if (p) ra.push(p);
    }
    return ra;
  }

  /* Ảnh trên Google Drive không xem trực tiếp được -> đổi sang dạng thumbnail xem được.
     Mọi nơi cần link ảnh PHẢI đi qua hàm này, không được ghép cứng tên miền Drive,
     để sau này chuyển ảnh về host riêng chỉ cần sửa một chỗ.
     Ảnh nào đã di dời về repo (có trong anh-map.json) thì trả về đường dẫn repo —
     Drive chặn crawler nên ảnh host ở đó không bao giờ được Google Images index. */
  function driveUrlToViewUrl(v) {
    var text = chuan(v);
    if (!text) return "";
    var m = text.match(/\/file\/d\/([^/]+)/) || text.match(/[?&]id=([^&]+)/);
    if (m) {
      var trongRepo = anhTrongRepo[m[1]];
      if (trongRepo) return trongRepo;
      return "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w1000";
    }
    return text;
  }

  /* Khung ảnh thẻ: ~170px trên mobile, nửa cột ở tablet, một phần ba ở desktop. */
  var SIZES_ANH_THE = "(max-width:640px) 170px, (max-width:1080px) 50vw, 33vw";

  /* Ảnh đã về repo có kèm bản rộng 400px (hậu tố -400 trước phần mở rộng) cho
     khung ảnh nhỏ trên mobile. Ảnh còn trỏ Drive không có biến thể nào nên
     giữ nguyên chỉ src, không sinh srcset. */
  function srcsetAnhThe(url) {
    if (url.indexOf("/anh-can-ho/") !== 0 || !/\.webp$/.test(url)) return "";
    var banNho = url.replace(/\.webp$/, "-400.webp");
    return ' srcset="' + esc(banNho) + " 400w, " + esc(url) + ' 800w"' +
      ' sizes="' + SIZES_ANH_THE + '"';
  }

  function laVideo(url) {
    return /\.(mp4|mov|m4v|webm)(\?|$)/i.test(chuan(url));
  }

  /* Ghép "Ảnh đại diện" + "Danh sách ảnh" thành một danh sách không trùng lặp,
     tách riêng "Video". Đây là toàn bộ media của một căn hộ dùng cho album. */
  function danhSachMedia(r) {
    var daThay = {};
    var anh = [];
    function themAnh(u) {
      var v = driveUrlToViewUrl(u);
      if (!v || daThay[v]) return;
      daThay[v] = true;
      anh.push(v);
    }
    themAnh(r["Ảnh đại diện"]);
    var dsAnhTho = splitLinks(r["Danh sách ảnh"]);
    for (var i = 0; i < dsAnhTho.length; i++) themAnh(dsAnhTho[i]);

    var video = [];
    var dsVideoTho = splitLinks(r["Video"]);
    for (var k = 0; k < dsVideoTho.length; k++) {
      var vv = driveUrlToViewUrl(dsVideoTho[k]);
      if (vv) video.push(vv);
    }
    var nativeVideos = videoCuaCan(r).videos;
    return { anh: anh, video: nativeVideos.length ? nativeVideos : video };
  }

  /* Ánh xạ mã tòa -> tên phân khu (giống hệt trang chủ, tiền tố dài đứng trước) */
  function tenPhanKhu(toa) {
    var t = chuan(toa).toUpperCase().replace(/[\s.\-_]/g, "");
    if (!t) return "";
    if (t === "LUMIERE") return "Lumiere";
    if (t === "SOLAPARK") return "Sola Park";
    if (t === "IMPERIA") return "Imperia";
    if (t.indexOf("MAS") === 0 || t.indexOf("WEST") === 0) return "Masteri";
    if (t.indexOf("SA") === 0) return "Sakura";
    if (t.indexOf("GS") === 0) return "Miami";
    if (t.indexOf("TC") === 0) return "Canopy";
    if (t.indexOf("TK") === 0) return "Tonkin";
    if (/^I\d/.test(t)) return "Imperia";
    if (/^A\d/.test(t)) return "Lumiere";
    if (/^V\d/.test(t)) return "Victoria";
    if (/^S\d/.test(t)) return "Sapphire";
    if (/^G\d/.test(t)) return "Sola Park";
    return "";
  }

  function laNgayDaQua(s) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(chuan(s));
    if (!m) return false;
    var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    var nay = new Date(); nay.setHours(0, 0, 0, 0);
    return d <= nay;
  }

  function vaoONgay(r) {
    var s = chuan(r["Ngày vào ở"]);
    if (!s) return true;
    if (["luôn", "ở ngay", "o ngay", "ngay"].indexOf(khoa(s)) !== -1) return true;
    return laNgayDaQua(s);
  }

  /* Căn vừa được nhập trong 72 tiếng - giống hệt ngưỡng "Mới" của trang chủ */
  function laCanMoi(r) {
    var s = chuan(r["Ngày thêm vào hệ thống"]);
    if (!s) return false;
    var moc = NaN;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      moc = Date.parse(s);
    } else {
      var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
      if (m) moc = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
    }
    return !isNaN(moc) && (Date.now() - moc) < 72 * 60 * 60 * 1000;
  }

  /* Rút ngày còn ngày/tháng - năm là thông tin thừa trong khuôn khổ một thẻ */
  function ngayNganGon(s) {
    var m = /^(\d{1,2})\/(\d{1,2})/.exec(chuan(s));
    return m ? m[1] + "/" + m[2] : chuan(s);
  }

  /* Chữ trên huy hiệu tình trạng. Mỗi thẻ chỉ hiện ĐÚNG MỘT huy hiệu: căn vừa
     về ưu tiên nhãn "Mới", còn lại hiện tình trạng trống. Luôn kèm nhãn -
     con số ngày đứng trần rất dễ bị hiểu nhầm. */
  function nhanTinhTrang(r) {
    if (laCanMoi(r)) return "✨ Mới";
    if (vaoONgay(r)) return "Vào ngay";
    return "Trống từ " + ngayNganGon(r["Ngày vào ở"]);
  }

  /* Giá trị trong data.json là URL Drive thô, phải đi qua driveUrlToViewUrl thì
     ảnh bìa mới được áp bảng tra ảnh repo (và mới xem trực tiếp được). */
  function anhBia(r) {
    var a = chuan(r["Ảnh đại diện"]);
    if (!a) {
      var ds = chuan(r["Danh sách ảnh"]).split(/\s*\n\s*/);
      a = ds[0] || "";
    }
    return driveUrlToViewUrl(a) || videoCuaCan(r).cover;
  }

  function homNay() {
    var d = new Date(), h = function (n) { return (n < 10 ? "0" : "") + n; };
    return h(d.getDate()) + "/" + h(d.getMonth() + 1) + "/" + d.getFullYear();
  }

  /* =====================================================================
   * ALBUM ẢNH (lightbox) — toàn bộ CSS + HTML do script này tự tạo ra,
   * tiền tố "dbc-" để không đụng độ với CSS sẵn có của 25 trang tĩnh.
   * ===================================================================== */

  var dbcTrang = {
    media: [],       // danh sách url ảnh/video của căn đang xem
    chiSo: 0,        // ảnh đang xem, 0-based
    dangMo: false,
    cuonTruoc: "",   // overflow cũ của <body>, để khôi phục khi đóng
    phanTuTruoc: null // phần tử đang có focus trước khi mở album, để trả focus lại
  };

  var dbcDom = null; // cache tham chiếu DOM sau khi dựng lần đầu

  function dbcChenCss() {
    if (document.getElementById("dbc-style")) return;
    var css =
      /* Dáng của .dbc-xem-duoc, .dbc-huy-hieu, .the-anh và hiệu ứng phóng ảnh
         khi rê chuột đã chuyển hẳn sang /assets/v3.css. Để lại ở đây thì khối
         style chèn lúc chạy sẽ đè lên file dùng chung và thẻ căn trên trang
         danh mục lệch khỏi thẻ căn trang chủ. Chỉ giữ phần album ảnh. */
      ".dbc-huy-hieu{pointer-events:none}" +
      ".dbc-nen{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.92);" +
        "display:none;align-items:center;justify-content:center;padding:0}" +
      ".dbc-nen.dbc-mo{display:flex}" +
      ".dbc-hop{width:100%;height:100%;max-width:960px;max-height:100vh;display:flex;" +
        "flex-direction:column;background:transparent}" +
      "@media(min-width:760px){.dbc-hop{height:92vh;margin:4vh auto}}" +
      ".dbc-dau{display:flex;align-items:center;gap:10px;padding:12px 14px;color:#fff;" +
        "font-family:inherit}" +
      ".dbc-dem{font-size:13px;font-weight:700;background:rgba(255,255,255,.15);" +
        "border-radius:999px;padding:3px 10px;flex:0 0 auto}" +
      ".dbc-ten{flex:1;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;" +
        "white-space:nowrap}" +
      ".dbc-dong{flex:0 0 auto;width:44px;height:44px;border:0;background:rgba(255,255,255,.12);" +
        "color:#fff;border-radius:999px;font-size:22px;line-height:1;cursor:pointer}" +
      ".dbc-dong:hover{background:rgba(255,255,255,.24)}" +
      ".dbc-than{position:relative;flex:1;display:flex;align-items:center;justify-content:center;" +
        "min-height:0;touch-action:pan-y}" +
      ".dbc-khung-anh{width:100%;height:100%;display:flex;align-items:center;justify-content:center;" +
        "min-height:0}" +
      ".dbc-media{max-width:100%;max-height:100%;-o-object-fit:contain;object-fit:contain;display:block}" +
      ".dbc-loi{color:#e5e7eb;background:#1f2937;border-radius:8px;padding:26px 20px;" +
        "font-size:14px;text-align:center}" +
      ".dbc-truoc,.dbc-sau{position:absolute;top:50%;margin-top:-22px;width:44px;height:44px;" +
        "border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font-size:22px;" +
        "cursor:pointer;z-index:2}" +
      ".dbc-truoc{left:8px}.dbc-sau{right:8px}" +
      ".dbc-truoc:hover,.dbc-sau:hover{background:rgba(255,255,255,.28)}" +
      "@media(max-width:539px){.dbc-truoc,.dbc-sau{display:none}}" +
      ".dbc-chan{padding:14px;text-align:center}" +
      ".dbc-zalo{display:inline-flex;align-items:center;justify-content:center;height:44px;" +
        "padding:0 22px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;" +
        "font-size:14.5px;text-decoration:none}" +
      ".dbc-zalo:hover{background:#1e3a8a}";
    var st = document.createElement("style");
    st.id = "dbc-style";
    st.appendChild(document.createTextNode(css));
    document.head.appendChild(st);
  }

  function dbcTaoKhung() {
    if (dbcDom) return dbcDom;
    dbcChenCss();

    var nen = document.createElement("div");
    nen.className = "dbc-nen";

    var hop = document.createElement("div");
    hop.className = "dbc-hop";
    hop.setAttribute("role", "dialog");
    hop.setAttribute("aria-modal", "true");

    var dau = document.createElement("div");
    dau.className = "dbc-dau";
    var dem = document.createElement("span");
    dem.className = "dbc-dem";
    var ten = document.createElement("span");
    ten.className = "dbc-ten";
    var dong = document.createElement("button");
    dong.type = "button";
    dong.className = "dbc-dong";
    dong.setAttribute("aria-label", "Đóng album ảnh");
    dong.innerHTML = "&times;";
    dau.appendChild(dem);
    dau.appendChild(ten);
    dau.appendChild(dong);

    var than = document.createElement("div");
    than.className = "dbc-than";
    var truoc = document.createElement("button");
    truoc.type = "button";
    truoc.className = "dbc-truoc";
    truoc.setAttribute("aria-label", "Ảnh trước");
    truoc.innerHTML = "&lsaquo;";
    var khungAnh = document.createElement("div");
    khungAnh.className = "dbc-khung-anh";
    var sau = document.createElement("button");
    sau.type = "button";
    sau.className = "dbc-sau";
    sau.setAttribute("aria-label", "Ảnh sau");
    sau.innerHTML = "&rsaquo;";
    than.appendChild(truoc);
    than.appendChild(khungAnh);
    than.appendChild(sau);

    var chan = document.createElement("div");
    chan.className = "dbc-chan";
    var zalo = document.createElement("a");
    zalo.className = "dbc-zalo";
    zalo.href = "https://zalo.me/" + SDT;
    zalo.target = "_blank";
    zalo.rel = "noopener";
    zalo.textContent = "Nhắn Zalo về căn này";
    chan.appendChild(zalo);

    hop.appendChild(dau);
    hop.appendChild(than);
    hop.appendChild(chan);
    nen.appendChild(hop);
    document.body.appendChild(nen);

    dong.addEventListener("click", dbcDong);
    truoc.addEventListener("click", function () { dbcHien(dbcTrang.chiSo - 1); });
    sau.addEventListener("click", function () { dbcHien(dbcTrang.chiSo + 1); });
    nen.addEventListener("click", function (ev) {
      if (ev.target === nen) dbcDong();
    });

    /* Vuốt trái/phải trên điện thoại để chuyển ảnh */
    var chamX = 0, chamY = 0;
    than.addEventListener("touchstart", function (ev) {
      if (!ev.touches || !ev.touches.length) return;
      chamX = ev.touches[0].clientX;
      chamY = ev.touches[0].clientY;
    }, { passive: true });
    than.addEventListener("touchend", function (ev) {
      if (!ev.changedTouches || !ev.changedTouches.length) return;
      var dx = ev.changedTouches[0].clientX - chamX;
      var dy = ev.changedTouches[0].clientY - chamY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) dbcHien(dbcTrang.chiSo + 1); else dbcHien(dbcTrang.chiSo - 1);
      }
    }, { passive: true });

    document.addEventListener("keydown", function (ev) {
      if (!dbcTrang.dangMo) return;
      var phim = ev.key;
      if (phim === "Escape" || phim === "Esc") { dbcDong(); }
      else if (phim === "ArrowLeft") { dbcHien(dbcTrang.chiSo - 1); }
      else if (phim === "ArrowRight") { dbcHien(dbcTrang.chiSo + 1); }
    });

    dbcDom = { nen: nen, dem: dem, ten: ten, khungAnh: khungAnh };
    return dbcDom;
  }

  /* Chỉ tải ảnh đang xem + 1 ảnh kế tiếp, không tải cả album cùng lúc */
  function dbcTaiTruoc(url) {
    if (!url || laVideo(url)) return;
    var im = new Image();
    im.src = url;
  }

  function dbcHien(chiSoMoi) {
    var tong = dbcTrang.media.length;
    if (!tong) return;
    var i = ((chiSoMoi % tong) + tong) % tong; // vòng tròn, kể cả số âm
    dbcTrang.chiSo = i;
    var url = dbcTrang.media[i];
    var d = dbcDom;

    d.khungAnh.innerHTML = "";
    if (laVideo(url)) {
      var v = document.createElement("video");
      v.className = "dbc-media";
      v.src = url;
      v.controls = true;
      v.setAttribute("playsinline", "");
      d.khungAnh.appendChild(v);
    } else {
      var img = document.createElement("img");
      img.className = "dbc-media";
      img.alt = dbcTrang.tieuDe || "Ảnh căn hộ";
      img.onerror = function () {
        d.khungAnh.innerHTML = '<div class="dbc-loi">Ảnh không tải được</div>';
      };
      img.src = url;
      d.khungAnh.appendChild(img);
    }

    dbcTaiTruoc(dbcTrang.media[(i + 1) % tong]);
    d.dem.textContent = (i + 1) + " / " + tong;
  }

  function dbcMo(media, tieuDe, gia, chiSoBatDau) {
    if (!media || !media.length) return;
    /* Gallery toàn màn hình dùng chung (assets/gallery.js). Khung xem ảnh cũ
       của riêng trang danh mục giữ nguyên bên dưới làm phương án dự phòng. */
    if (typeof window.MoGallery === "function") {
      window.MoGallery(media, chiSoBatDau || 0);
      return;
    }
    var d = dbcTaoKhung();
    dbcTrang.media = media;
    dbcTrang.tieuDe = tieuDe;
    dbcTrang.dangMo = true;
    dbcTrang.phanTuTruoc = document.activeElement;
    dbcTrang.cuonTruoc = document.body.style.overflow;

    d.ten.textContent = gia ? (tieuDe + " — " + gia + "/tháng") : tieuDe;
    dbcHien(chiSoBatDau || 0);

    d.nen.className = "dbc-nen dbc-mo";
    document.body.style.overflow = "hidden";
  }

  function dbcDong() {
    if (!dbcTrang.dangMo || !dbcDom) return;
    dbcTrang.dangMo = false;
    dbcDom.nen.className = "dbc-nen";
    document.body.style.overflow = dbcTrang.cuonTruoc || "";
    if (dbcTrang.phanTuTruoc && typeof dbcTrang.phanTuTruoc.focus === "function") {
      dbcTrang.phanTuTruoc.focus();
    }
  }

  /* ---------- Ruột khung ảnh của căn CHƯA có ảnh ----------
     Trước đây ô này chỉ có một dòng chữ do CSS vẽ báo ảnh đang bổ sung: khách
     không biết làm gì tiếp, và 57/262 căn coi như vô hình. Nay ô đó nói thật
     là chưa có ảnh, rồi mời nhắn Zalo để nhận ảnh/video thực tế.

     CẢNH BÁO: chuỗi trả về phải TRÙNG TỪNG KÝ TỰ với khoi_khong_anh() của
     scripts/dung-lai-trang-danh-muc.py. Script đó dựng bản HTML tĩnh mà
     Googlebot đọc, còn hàm này dựng lại đúng thẻ ấy trong trình duyệt; lệch
     một ký tự là trang nhảy layout ngay khi JS chạy xong. */
  function khoiKhongAnh(toa) {
    return '<div class="ka-trong">' +
      /* Mã tòa rỗng thì bỏ hẳn watermark, không in thẻ span rỗng. */
      (toa ? '<span class="ka-toa" aria-hidden="true">' + esc(toa) + "</span>" : "") +
      '<svg class="ka-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M5.6 7.6h1.9l1.2-2h6.6l1.2 2h1.9A1.7 1.7 0 0 1 20 9.3v8A1.7 1.7 0 0 1 18.3 19H5.7A1.7 1.7 0 0 1 4 17.3v-8a1.7 1.7 0 0 1 1.6-1.7Z"/>' +
      '<circle cx="12" cy="13.1" r="3.1"/>' +
      '<path d="M3.6 3.6 20.4 20.4" stroke-linecap="round"/></svg>' +
      '<span class="ka-chu">Căn này chưa có ảnh</span>' +
      '<a class="ka-cta" href="https://zalo.me/' + SDT + '" target="_blank" rel="noopener">' +
      '<span class="ka-dai">Nhắn Zalo để nhận ảnh &amp; video thực tế</span>' +
      '<span class="ka-ngan">Nhắn Zalo xem ảnh</span></a></div>';
  }

  /* ---------- Dựng thẻ căn hộ, đúng markup sẵn có của trang tĩnh ---------- */
  function dungThe(r) {
    var ma = chuan(r["Mã nội bộ"]);
    var maHienThi = maCanHienThi(r);
    var toa = chuan(r["Tòa"]);
    var loai = chuan(r["Loại"]);
    var dt = dienTich(r["Diện tích"]);
    var noiThat = chuan(r["Nội thất"]);
    var pk = tenPhanKhu(toa);
    var anh = anhBia(r);
    var folderCTV = chuan(r["Thư mục ảnh CTV"]);
    if (!/^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]{10,}(?:[?&#].*)?$/.test(folderCTV)) folderCTV = "";
    var huyHieuTinhTrang = '<span class="tinh-trang">' + esc(nhanTinhTrang(r)) + "</span>";

    /* Thứ tự thông tin theo đúng cái khách thuê cân nhắc: loại căn + diện tích
       nổi nhất, mã tòa hạ xuống dòng phụ đi kèm phân khu. */
    var tenHtml = esc(loai) + (dt ? " · " + Math.round(dt) + " m²" : "");
    var viTri = pk ? pk + " · " + toa : toa;

    var media = danhSachMedia(r);
    var toanBoMedia = media.anh.concat(media.video);
    var soMedia = toanBoMedia.length;

    var alt = "Cho thuê " + loai + " " + toa + " Vinhomes Smart City" + (dt ? " " + Math.round(dt) + "m2" : "");

    /* Giao diện v3: nhãn nội thất là huy hiệu nằm trên ảnh, ngay dưới huy hiệu
       tình trạng. Chỉ "Full nội thất" được tô xanh dương — căn cơ bản hay
       nguyên bản dùng màu trung tính để huy hiệu không hứa quá thực tế. */
    var huyHieuNoiThat = noiThat
      ? '<span class="badge-nt' + (khoa(noiThat) === "full nội thất" ? "" : " thuong") + '">' +
        esc(noiThat) + "</span>"
      : "";

    var khungAnh;
    if (anh) {
      /* Số ảnh: icon do CSS vẽ bằng mask, nên chuỗi chỉ còn con số + chữ "ảnh". */
      var huyHieu = soMedia > 0
        ? '<span class="dbc-huy-hieu">' + (media.anh.length ? media.anh.length + ' ảnh' : '') +
          (media.anh.length && media.video.length ? ' · ' : '') + (media.video.length ? media.video.length + ' video' : '') + '</span>'
        : "";
      khungAnh = '<div class="the-anh"><img src="' + esc(anh) + '"' + srcsetAnhThe(anh) +
        ' alt="' + esc(alt) + '" loading="lazy" ' +
        'decoding="async" width="400" height="300" ' +
        "onerror=\"this.closest('.the').classList.add('khong-anh');" +
        "var b=this.parentNode.querySelector('.dbc-huy-hieu');if(b)b.parentNode.removeChild(b);" +
        "this.remove()\">" + huyHieu + huyHieuTinhTrang + huyHieuNoiThat + "</div>";
    } else {
      /* Ruột đứng TRƯỚC hai huy hiệu, đúng chỗ thẻ <img> vẫn nằm ở nhánh có
         ảnh — để bản Python chỉ cần thay <img> tại chỗ là ra markup y hệt. */
      khungAnh = '<div class="the-anh">' + khoiKhongAnh(toa) +
        huyHieuTinhTrang + huyHieuNoiThat + "</div>";
    }

    var slugCT = ma ? trangChiTiet[ma] : undefined;
    var noiDungTen = slugCT
      ? '<a href="/can-ho/' + esc(slugCT) + '/">' + tenHtml + "</a>"
      : tenHtml;

    var el = document.createElement("article");
    el.className = anh ? "the" : "the khong-anh";
    el.setAttribute("data-ma-noi-bo", ma);
    el.innerHTML =
      khungAnh +
      '<div class="than">' +
        '<h3 class="ten">' + noiDungTen + "</h3>" +
        '<p class="vi-tri">' + esc(viTri) + "</p>" +
        '<div class="card-chips">' +
          (noiThat
            ? '<span class="cc-nt' + (khoa(noiThat) === "full nội thất" ? "" : " thuong") + '">' + esc(noiThat) + "</span>"
            : "") +
          (maHienThi ? '<span class="cc-ma">' + esc(maHienThi) + "</span>" : "") +
        "</div>" +
        '<div class="chan-the">' +
          '<div class="gia">' + esc(dinhDangGia(soTien(r["Giá thuê"]))) + "<small>/tháng</small></div>" +
          '<div class="the-actions' + ((slugCT || folderCTV) ? ' co-chi-tiet' : '') + '">' +
            (slugCT ? '<a class="detail-card-link" href="/can-ho/' + esc(slugCT) + '/">Xem chi tiết</a>' :
              folderCTV ? '<a class="detail-card-link" href="' + esc(folderCTV) +
              '" target="_blank" rel="noopener noreferrer">Xem ảnh</a>' : '') +
            '<a class="zalo" href="https://zalo.me/' + SDT + '" target="_blank" rel="noopener">Nhắn Zalo</a>' +
          "</div>" +
        "</div>" +
        /* Căn chưa có mã nội bộ thì ẩn hẳn dòng này, không hiện nhãn rỗng. */
        (maHienThi ? '<p class="ma-can">Mã căn: <b>' + esc(maHienThi) + "</b></p>" : "") +
      "</div>";

    /* Vuốt ảnh trực tiếp trên card ở điện thoại. Không thay đổi dữ liệu và
       không tải cả album cùng lúc; chỉ đổi src khi người dùng chủ động vuốt. */
    var chiSoAnhThe = 0;
    var vuaVuotAnh = false;
    if (media.anh.length > 1) {
      var khungVuot = el.querySelector(".the-anh");
      var anhVuotEl = khungVuot ? khungVuot.querySelector("img") : null;
      var demVuot = khungVuot ? khungVuot.querySelector(".dbc-huy-hieu") : null;
      var batDauX = 0, batDauY = 0;

      if (demVuot && window.matchMedia && window.matchMedia("(max-width:640px)").matches) {
        demVuot.textContent = "1/" + media.anh.length;
      }

      if (khungVuot && anhVuotEl) {
        khungVuot.addEventListener("touchstart", function (ev) {
          if (!ev.touches || !ev.touches.length) return;
          batDauX = ev.touches[0].clientX;
          batDauY = ev.touches[0].clientY;
        }, { passive: true });

        khungVuot.addEventListener("touchend", function (ev) {
          if (!ev.changedTouches || !ev.changedTouches.length) return;
          var dx = ev.changedTouches[0].clientX - batDauX;
          var dy = ev.changedTouches[0].clientY - batDauY;
          if (Math.abs(dx) < 38 || Math.abs(dx) <= Math.abs(dy)) return;

          chiSoAnhThe = dx < 0
            ? (chiSoAnhThe + 1) % media.anh.length
            : (chiSoAnhThe - 1 + media.anh.length) % media.anh.length;

          anhVuotEl.src = media.anh[chiSoAnhThe];
          anhVuotEl.removeAttribute("srcset");
          anhVuotEl.removeAttribute("sizes");
          if (demVuot) demVuot.textContent = (chiSoAnhThe + 1) + "/" + media.anh.length;

          vuaVuotAnh = true;
          window.setTimeout(function () { vuaVuotAnh = false; }, 350);
        }, { passive: true });
      }
    }

    /* Thẻ bấm được để mở album — chỉ khi có ít nhất 1 ảnh/video.
       Bỏ qua khi bấm vào nút Zalo để nút đó vẫn hoạt động bình thường. */
    if (soMedia > 0) {
      el.classList.add("dbc-xem-duoc");
      el.setAttribute("tabindex", "0");
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", "Xem ảnh và video căn " + loai + " " + toa);

      var giaHienThi = dinhDangGia(soTien(r["Giá thuê"]));
      var tieuDeAlbum = (loai + " · " + toa);
      el.addEventListener("click", function (ev) {
        if (ev.target.closest("a")) return;
        if (vuaVuotAnh) return;
        dbcMo(toanBoMedia, tieuDeAlbum, giaHienThi, chiSoAnhThe);
      });
      el.addEventListener("keydown", function (ev) {
        if (ev.target.closest("a")) return;
        if (ev.key === "Enter" || ev.key === " " || ev.key === "Spacebar") {
          ev.preventDefault();
          dbcMo(toanBoMedia, tieuDeAlbum, giaHienThi, chiSoAnhThe);
        }
      });
    }

    return el;
  }

  /* ---------- Thứ tự thẻ trên lưới ----------
     Căn CHƯA có ảnh luôn xếp sau toàn bộ căn có ảnh. Đây là luật SẮP XẾP,
     không phải luật lọc: căn chưa ảnh vẫn nằm trong kết quả của bộ lọc trang,
     chỉ đứng cuối lưới. Trong từng nhóm, thứ tự theo giá tăng dần được giữ
     nguyên vì cả hai nhánh đều push theo chiều duyệt.
     index.html và scripts/dung-lai-trang-danh-muc.py có bản cùng nghĩa —
     sửa đây thì phải sửa cả hai, lệch nhau là bản tĩnh và lưới sau khi JS
     chạy sẽ xếp khác nhau. */
  function dayCanChuaAnhXuongCuoi(ds) {
    var coAnh = [], chuaAnh = [];
    for (var i = 0; i < ds.length; i++) {
      if (anhBia(ds[i])) coAnh.push(ds[i]);
      else chuaAnh.push(ds[i]);
    }
    return coAnh.concat(chuaAnh);
  }

  /* ---------- Bộ lọc riêng của từng trang ---------- */
  function docBoLoc() {
    var el = document.getElementById("bo-loc-trang");
    if (!el) return null;
    try { return JSON.parse(el.textContent); } catch (e) { return null; }
  }

  function khopBoLoc(r, bl) {
    if (bl.loai && khoa(r["Loại"]) !== khoa(bl.loai)) return false;
    if (bl.phanKhu && khoa(tenPhanKhu(r["Tòa"])) !== khoa(bl.phanKhu)) return false;
    if (bl.noiThat && khoa(r["Nội thất"]) !== khoa(bl.noiThat)) return false;
    var g = soTien(r["Giá thuê"]);
    if (bl.giaTren && !(g > bl.giaTren)) return false;
    if (bl.giaMax && !(g > 0 && g <= bl.giaMax)) return false;
    return true;
  }

  function capNhatO(nhan, giaTri) {
    var ds = document.querySelectorAll(".sl .o");
    for (var i = 0; i < ds.length; i++) {
      var s = ds[i].querySelector("span"), b = ds[i].querySelector("b");
      if (s && b && s.textContent.indexOf(nhan) !== -1) { b.textContent = giaTri; return; }
    }
  }

  /* ---------- Chạy ---------- */
  function chay(duLieu, bl) {
    var luoi = document.querySelector(".luoi");
    if (!luoi || !duLieu || !duLieu.length) return;

    /* Chèn CSS ngay khi biết chắc sẽ dựng lưới - không chờ tới lúc khách mở
       album mới chèn, vì huy hiệu số ảnh và hiệu ứng hover cần CSS này ngay
       khi thẻ xuất hiện lần đầu. */
    dbcChenCss();

    var dsCan = [];
    for (var i = 0; i < duLieu.length; i++) {
      if (laCanHopLe(duLieu[i]) && chuan(duLieu[i]["Mã nội bộ"]) && khopBoLoc(duLieu[i], bl)) {
        dsCan.push(duLieu[i]);
      }
    }

    /* An toàn: dữ liệu về rỗng bất thường thì không phá trang tĩnh */
    var soCu = luoi.querySelectorAll("article.the").length;
    if (dsCan.length === 0 && soCu > 0) return;

    dsCan.sort(function (a, b) { return soTien(a["Giá thuê"]) - soTien(b["Giá thuê"]); });

    dsCan = dayCanChuaAnhXuongCuoi(dsCan);

    var moi = document.createDocumentFragment();
    for (var j = 0; j < dsCan.length; j++) moi.appendChild(dungThe(dsCan[j]));
    luoi.innerHTML = "";
    luoi.appendChild(moi);

    /* Thống kê */
    var soCan = dsCan.length, giaMin = 0, dtMin = 0, dtMax = 0, pk = {};
    for (var k = 0; k < dsCan.length; k++) {
      var g = soTien(dsCan[k]["Giá thuê"]);
      if (g > 0 && (giaMin === 0 || g < giaMin)) giaMin = g;
      var dt = dienTich(dsCan[k]["Diện tích"]);
      if (dt > 0) {
        if (dtMin === 0 || dt < dtMin) dtMin = dt;
        if (dt > dtMax) dtMax = dt;
      }
      var t = tenPhanKhu(dsCan[k]["Tòa"]); if (t) pk[t] = 1;
    }
    var soPk = 0; for (var x in pk) if (pk.hasOwnProperty(x)) soPk++;
    var chuoiDt = dtMin > 0 ? (dtMin === dtMax ? Math.round(dtMin) + "m²"
      : Math.round(dtMin) + "–" + Math.round(dtMax) + "m²") : "";

    capNhatO("căn đang trống", String(soCan));
    if (giaMin > 0) capNhatO("giá thấp nhất", dinhDangGia(giaMin));
    if (chuoiDt) capNhatO("diện tích", chuoiDt);
    if (soPk > 0) capNhatO("phân khu", String(soPk));

    var h2 = document.querySelector(".tieu-de-luoi");
    if (h2) h2.textContent = "Danh sách " + soCan + " căn đang cho thuê";

    var tt = document.querySelector(".tt");
    if (tt) {
      var s = tt.textContent;
      s = s.replace(/Danh sách\s+\d+\s+căn/, "Danh sách " + soCan + " căn");
      if (chuoiDt) s = s.replace(/diện tích\s*[\d.,]+\s*[–-]\s*[\d.,]+\s*m²/i, "diện tích " + chuoiDt);
      s = s.replace(/cập nhật\s*\d{1,2}\/\d{1,2}\/\d{4}/i, "cập nhật " + homNay());
      s = s.replace(/Cập nhật\s*\d{1,2}\/\d{1,2}\/\d{4}/, "Cập nhật " + homNay());
      tt.textContent = s;
    }

    if (soCan === 0) {
      luoi.innerHTML =
        '<p style="padding:22px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;line-height:1.7;margin:0">' +
        "Nhóm căn này vừa được thuê hết. Kho căn hộ cập nhật liên tục mỗi ngày — " +
        '<a href="/" style="color:#1d4ed8;font-weight:600">xem toàn bộ căn còn trống tại đây</a>' +
        " hoặc nhắn Zalo <b>" + SDT + "</b> để được báo ngay khi có căn phù hợp.</p>";
    }
  }

  function batDau() {
    var bl = docBoLoc();
    if (!bl || !window.fetch) return;
    /* Nạp bảng tra ảnh và bảng tra trang chi tiết trước rồi mới dựng lưới, để
       thẻ căn hộ không kịp hiện ảnh Drive/thiếu liên kết rồi mới đổi lại.
       Nạp lỗi ở bảng nào cũng vẫn đi tiếp. */
    Promise.all([napBanDoAnh(), napTrangChiTiet(), napVideo(), napNguonAnh()]).then(function () {
      // 12/12/2026: ưu tiên data-web.json (chỉ căn đang hiển thị), lỗi thì dùng data.json.
      var docJson = function (url) {
        return fetch(url, { cache: "no-cache" })
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      };
      return docJson("/data-web.json")
        .then(function (d) { return Array.isArray(d) && d.length ? d : docJson(NGUON); })
        .then(function (d) { if (Array.isArray(d)) chay(d.map(apDungAnh), bl); });
    }).catch(function () { /* giữ nguyên nội dung tĩnh */ });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", batDau);
  } else {
    batDau();
  }
})();

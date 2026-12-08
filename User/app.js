// Pustaka bersama untuk halaman user: pemanggil API, format tampilan, modal, notifikasi, navigasi.
(function () {
  const TK = (window.TK = {});

  // ---------- format ----------
  TK.esc = (s) =>
    String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  TK.rupiah = (n) => "Rp " + Number(n).toLocaleString("id-ID");
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  TK.tgl = (s) => {
    if (!s) return "";
    const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
    return `${d} ${BULAN[m - 1]} ${y}`;
  };
  TK.tglHari = (s) => {
    const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
    return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${BULAN[m - 1]} ${y}`;
  };
  TK.jam = (s) => String(s).slice(11, 16);
  TK.tglJam = (s) => `${TK.tgl(s)}, ${TK.jam(s)}`;
  TK.durasi = (menit) => `${Math.floor(menit / 60)}j ${String(menit % 60).padStart(2, "0")}m`;
  TK.hariIni = (tambah = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + tambah);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  TK.mmss = (detik) => `${String(Math.floor(detik / 60)).padStart(2, "0")}:${String(detik % 60).padStart(2, "0")}`;

  // ---------- API ----------
  TK.api = async function (url, opsi = {}) {
    const init = { method: opsi.method || "GET", headers: {}, credentials: "same-origin" };
    if (opsi.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opsi.body);
    }
    let res;
    try {
      res = await fetch(url, init);
    } catch (e) {
      throw Object.assign(new Error("Tidak bisa terhubung ke server"), { status: 0 });
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* tanpa isi */ }
    if (res.status === 401) {
      window.location.href = "/formlogin.html";
      throw Object.assign(new Error("Sesi berakhir, silakan login lagi"), { status: 401 });
    }
    if (!res.ok) throw Object.assign(new Error(data.message || "Terjadi kesalahan"), { status: res.status });
    return data;
  };

  // ---------- toast ----------
  TK.toast = function (pesan, jenis) {
    let wadah = document.getElementById("tk-toast");
    if (!wadah) {
      wadah = document.createElement("div");
      wadah.id = "tk-toast";
      wadah.className = "fixed top-24 right-4 z-[100] flex flex-col gap-2 max-w-sm";
      wadah.setAttribute("role", "status");
      document.body.appendChild(wadah);
    }
    const t = document.createElement("div");
    t.className =
      "px-4 py-3 rounded-xl shadow-lg text-body-sm text-white " + (jenis === "galat" ? "bg-error" : "bg-on-surface");
    t.textContent = pesan;
    wadah.appendChild(t);
    setTimeout(() => t.remove(), 4500);
  };

  // ---------- modal ----------
  TK.modal = function (judul, isiHtml, opsi = {}) {
    const lapis = document.createElement("div");
    lapis.className = "fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4";
    lapis.innerHTML = `
      <div class="bg-surface rounded-2xl shadow-2xl w-full ${opsi.lebar || "max-w-lg"} max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true">
        <div class="flex items-center justify-between p-space-lg border-b border-surface-container">
          <h3 class="font-headline-sm text-headline-sm text-on-surface">${TK.esc(judul)}</h3>
          <button type="button" data-tutup class="material-symbols-outlined text-on-surface-variant" aria-label="Tutup">close</button>
        </div>
        <div class="p-space-lg" data-isi>${isiHtml}</div>
      </div>`;
    document.body.appendChild(lapis);
    const tutup = () => lapis.remove();
    lapis.addEventListener("click", (e) => { if (e.target === lapis) tutup(); });
    lapis.querySelector("[data-tutup]").addEventListener("click", tutup);
    return { el: lapis.querySelector("[data-isi]"), tutup };
  };

  TK.konfirmasi = (pesan, tombol = "Ya") =>
    new Promise((selesai) => {
      const m = TK.modal(
        "Konfirmasi",
        `<p class="text-body-md text-on-surface mb-space-lg">${TK.esc(pesan)}</p>
         <div class="flex justify-end gap-space-sm">
           <button type="button" data-tidak class="px-space-lg py-space-sm rounded-full bg-surface-container text-on-surface font-label-md">Batal</button>
           <button type="button" data-ya class="px-space-lg py-space-sm rounded-full bg-primary text-on-primary font-label-md">${TK.esc(tombol)}</button>
         </div>`,
        { lebar: "max-w-sm" }
      );
      m.el.querySelector("[data-ya]").addEventListener("click", () => { m.tutup(); selesai(true); });
      m.el.querySelector("[data-tidak]").addEventListener("click", () => { m.tutup(); selesai(false); });
    });

  // ---------- navigasi ----------
  const TUJUAN = {
    beranda: "/User/Userdashboard.html",
    "destinasi-tersimpan": "/User/Tersimpan.html",
    "riwayat-pesanan": "/User/Riwayat.html",
    checkout: "/User/Transaksi.html",
  };
  const AKTIF = "transition-colors bg-primary-container text-on-primary font-semibold rounded-full px-space-md py-space-xs";
  const BIASA = "text-body-md text-on-surface-variant hover:text-on-surface transition-colors px-space-md py-space-xs";

  function pasangNavigasi() {
    document.querySelectorAll("a[data-path]").forEach((a) => {
      const tujuan = TUJUAN[a.dataset.path];
      if (tujuan) a.setAttribute("href", tujuan);
    });
    const halaman = location.pathname.toLowerCase();
    document.querySelectorAll("header nav a[data-path]").forEach((a) => {
      const tujuan = TUJUAN[a.dataset.path];
      if (!tujuan) return;
      const aktif = halaman === tujuan.toLowerCase();
      a.className = aktif ? AKTIF : BIASA;
      if (aktif) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  // Menu bawah untuk layar kecil (menu atas disembunyikan oleh desain di bawah 768px)
  function pasangMenuPonsel() {
    if (!document.querySelector("header nav a[data-path]")) return;
    const item = [["beranda", "home", "Beranda"], ["destinasi-tersimpan", "favorite", "Tersimpan"], ["riwayat-pesanan", "receipt_long", "Pesanan"], ["checkout", "shopping_cart", "Checkout"]];
    const halaman = location.pathname.toLowerCase();
    const bar = document.createElement("nav");
    bar.className = "md:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t border-surface-container flex justify-around py-2";
    bar.setAttribute("aria-label", "Menu utama");
    bar.innerHTML = item.map(([k, ikon, nama]) => {
      const aktif = halaman === TUJUAN[k].toLowerCase();
      return `<a href="${TUJUAN[k]}" class="flex flex-col items-center text-label-sm ${aktif ? "text-primary font-semibold" : "text-on-surface-variant"}"><span class="material-symbols-outlined">${ikon}</span>${nama}</a>`;
    }).join("");
    document.body.appendChild(bar);
    document.body.classList.add("pb-16", "md:pb-0");
  }

  // ---------- notifikasi (lonceng) ----------
  function pasangLonceng() {
    const masuk = document.querySelector('a[data-path="masuk"]');
    if (!masuk) return;
    const kotak = document.createElement("div");
    kotak.className = "relative";
    kotak.innerHTML = `
      <button type="button" id="tk-bell" class="relative flex items-center text-on-surface-variant hover:text-on-surface" aria-label="Notifikasi">
        <span class="material-symbols-outlined">notifications</span>
        <span id="tk-bell-badge" class="hidden absolute -top-1 -right-1 bg-error text-on-error text-[10px] leading-none rounded-full px-1.5 py-1"></span>
      </button>
      <div id="tk-notif" class="hidden absolute right-0 mt-3 w-80 max-h-96 overflow-y-auto bg-surface rounded-2xl shadow-2xl border border-surface-container z-[80]"></div>`;
    masuk.parentElement.insertBefore(kotak, masuk);
    const panel = kotak.querySelector("#tk-notif");
    const badge = kotak.querySelector("#tk-bell-badge");

    async function muat() {
      try {
        const d = await TK.api("/api/notifications");
        const n = Number(d.belum_dibaca);
        badge.textContent = n > 99 ? "99+" : n;
        badge.classList.toggle("hidden", n === 0);
        panel.innerHTML =
          `<div class="flex items-center justify-between px-space-md py-space-sm border-b border-surface-container">
             <span class="font-label-md text-on-surface">Notifikasi</span>
             <button type="button" data-semua class="text-label-sm text-primary">Tandai semua dibaca</button>
           </div>` +
          (d.items.length
            ? d.items
                .map(
                  (i) => `<button type="button" data-id="${i.id}" class="w-full text-left px-space-md py-space-sm border-b border-surface-container ${i.dibaca ? "" : "bg-primary-fixed/40"}">
                    <div class="text-body-sm text-on-surface">${TK.esc(i.pesan)}</div>
                    <div class="text-label-sm text-outline">${TK.esc(TK.tglJam(i.created_at))}</div></button>`
                )
                .join("")
            : `<div class="px-space-md py-space-lg text-body-sm text-outline text-center">Belum ada notifikasi</div>`);
      } catch (e) { /* abaikan, coba lagi nanti */ }
    }
    panel.addEventListener("click", async (e) => {
      const semua = e.target.closest("[data-semua]");
      const satu = e.target.closest("[data-id]");
      try {
        if (semua) await TK.api("/api/notifications/read-all", { method: "POST" });
        else if (satu && satu.classList.contains("bg-primary-fixed/40")) await TK.api(`/api/notifications/${satu.dataset.id}/read`, { method: "POST" });
      } catch (err) { /* abaikan */ }
      muat();
    });
    kotak.querySelector("#tk-bell").addEventListener("click", () => { panel.classList.toggle("hidden"); muat(); });
    document.addEventListener("click", (e) => { if (!kotak.contains(e.target)) panel.classList.add("hidden"); });
    muat();
    setInterval(muat, 30000);
    TK.segarkanNotif = muat;
  }

  document.addEventListener("DOMContentLoaded", () => { pasangNavigasi(); pasangMenuPonsel(); pasangLonceng(); });
})();

// Riwayat pesanan user.
(function () {
  const { esc, rupiah, api, toast, tglJam, mmss } = TK;
  const STATUS = {
    pending: ["Menunggu pembayaran", "bg-amber-50 text-amber-700"],
    paid: ["Lunas", "bg-emerald-50 text-emerald-600"],
    expired: ["Kedaluwarsa", "bg-surface-container-high text-outline"],
    cancelled: ["Dibatalkan", "bg-error-container text-on-error-container"],
  };
  const FILTER = [["semua", "Semua"], ["pending", "Belum dibayar"], ["paid", "Lunas"], ["batal", "Batal / kedaluwarsa"]];
  let semua = [], aktif = "semua";

  function judulItem(b) {
    return b.tipe === "flight"
      ? `${esc(b.maskapai)} ${esc(b.kode_flight)} · ${esc(b.asal)} → ${esc(b.tujuan)}`
      : `${esc(b.hotel_nama)} · ${esc(b.kamar_tipe)}`;
  }
  function keterangan(b) {
    return b.tipe === "flight" ? `Berangkat ${esc(tglJam(b.berangkat))}` : `${esc(TK.tgl(b.check_in))} – ${esc(TK.tgl(b.check_out))}`;
  }

  function gambar() {
    document.getElementById("filter").innerHTML = FILTER.map(([k, t]) =>
      `<button type="button" data-f="${k}" class="px-space-md py-space-xs rounded-full font-label-md ${aktif === k ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface"}">${esc(t)}</button>`).join("");
    const lolos = semua.filter((b) => aktif === "semua" || (aktif === "batal" ? ["expired", "cancelled"].includes(b.status) : b.status === aktif));
    document.getElementById("daftar").innerHTML = lolos.length
      ? lolos.map((b) => {
          const [nama, kelas] = STATUS[b.status];
          return `<a href="Transaksi.html?kode=${encodeURIComponent(b.kode_booking)}" class="bg-surface-container-low rounded-2xl p-space-lg shadow-sm hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-space-md">
            <div class="flex items-center gap-space-md"><div class="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary"><span class="material-symbols-outlined">${b.tipe === "flight" ? "flight" : "hotel"}</span></div>
              <div><div class="font-label-md text-on-surface">${judulItem(b)}</div>
                <div class="text-body-sm text-on-surface-variant">${esc(b.kode_booking)} · ${keterangan(b)}</div>
                <div class="text-label-sm text-outline">Dipesan ${esc(tglJam(b.created_at))}${b.status === "pending" ? ` · sisa ${esc(mmss(Number(b.sisa_detik)))}` : ""}</div></div></div>
            <div class="flex items-center gap-space-md md:justify-end"><div class="font-headline-sm text-headline-sm text-primary">${rupiah(b.total)}</div>
              <span class="px-space-md py-space-xs rounded-full text-label-md font-semibold ${kelas}">${esc(nama)}</span></div></a>`;
        }).join("")
      : `<div class="bg-surface-container-low rounded-2xl p-space-xl text-center text-on-surface-variant">Belum ada pesanan di sini. <a class="text-primary font-semibold" href="Userdashboard.html">Cari penerbangan atau hotel</a></div>`;
  }

  document.getElementById("filter").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (b) { aktif = b.dataset.f; gambar(); }
  });
  api("/api/bookings").then((d) => { semua = d.bookings; gambar(); }).catch((e) => { toast(e.message, "galat"); document.getElementById("daftar").textContent = e.message; });
})();

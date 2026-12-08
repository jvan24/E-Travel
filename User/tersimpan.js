// Destinasi tersimpan: penerbangan dan hotel yang disimpan user.
(function () {
  const { esc, rupiah, api, toast, tglJam, jam } = TK;
  const KARTU = "bg-surface-container-low rounded-2xl p-space-lg shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-space-md";

  const hapus = (tipe, id) => `<button type="button" data-hapus="${tipe}:${id}" class="px-space-md py-space-sm rounded-full bg-surface-container text-error font-label-md">Hapus</button>`;

  function gambar(d) {
    document.getElementById("listPesawat").innerHTML = d.flights.length
      ? d.flights.map((f) => `<div class="${KARTU}">
          <div><div class="font-label-md text-on-surface">${esc(f.maskapai)} ${esc(f.kode_flight)} · ${esc(f.asal_kota)} → ${esc(f.tujuan_kota)}</div>
            <div class="text-body-sm text-on-surface-variant">${esc(tglJam(f.berangkat))} – ${esc(jam(f.tiba))}${Number(f.masih_ada) ? "" : " · sudah berangkat"}</div></div>
          <div class="flex items-center gap-space-md"><div class="font-headline-sm text-primary">${rupiah(f.harga)}</div>
            ${Number(f.masih_ada) ? `<a href="Transaksi.html?tipe=flight&id=${f.item_id}&jumlah=1" class="bg-primary text-on-primary px-space-lg py-space-sm rounded-full font-label-md">Pesan</a>` : ""}
            ${hapus("flight", f.item_id)}</div></div>`).join("")
      : '<div class="text-on-surface-variant">Belum ada penerbangan tersimpan. Tekan ikon hati di hasil pencarian untuk menyimpan.</div>';
    document.getElementById("listHotel").innerHTML = d.hotels.length
      ? d.hotels.map((h) => `<div class="${KARTU}">
          <div><div class="font-label-md text-on-surface">${esc(h.nama)} · ${"★".repeat(h.bintang)}</div>
            <div class="text-body-sm text-on-surface-variant">${esc(h.kota)}${h.alamat ? " · " + esc(h.alamat) : ""}</div></div>
          <div class="flex items-center gap-space-md"><div class="font-headline-sm text-primary">${rupiah(h.harga_mulai)}<span class="text-body-sm text-on-surface-variant font-normal"> /malam</span></div>
            <a href="Userdashboard.html" class="bg-primary text-on-primary px-space-lg py-space-sm rounded-full font-label-md">Cari kamar</a>
            ${hapus("hotel", h.item_id)}</div></div>`).join("")
      : '<div class="text-on-surface-variant">Belum ada hotel tersimpan.</div>';
  }

  async function muat() {
    try { gambar(await api("/api/saved")); } catch (e) { toast(e.message, "galat"); }
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-hapus]"); if (!b) return;
    const [tipe, id] = b.dataset.hapus.split(":");
    try { await api(`/api/saved/${tipe}/${id}`, { method: "DELETE" }); toast("Dihapus dari simpanan"); } catch (err) { toast(err.message, "galat"); }
    muat();
  });
  muat();
})();

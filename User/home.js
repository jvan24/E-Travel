// Beranda user: pencarian pesawat/hotel, hasil, voucher, hotel pilihan, penerbangan terdekat.
(function () {
  const { esc, rupiah, api, toast, tgl, jam, durasi } = TK;
  const $ = (id) => document.getElementById(id);

  const INPUT = "bg-transparent outline-none w-full font-body-md text-on-surface placeholder:text-outline";
  const KOTAK = "bg-surface-container p-space-md rounded-xl flex flex-col";
  const LABEL = "font-label-md text-on-surface-variant mb-space-xs";
  const TOMBOL = "bg-primary hover:bg-primary-container text-on-primary py-4 rounded-xl font-label-md flex items-center justify-center gap-space-sm transition-all shadow-md";
  const TAB_AKTIF = "flex items-center gap-space-xs px-space-md py-space-xs bg-primary text-on-primary rounded-full font-label-md transition-all";
  const TAB_BIASA = "flex items-center gap-space-xs px-space-md py-space-xs bg-surface-container hover:bg-surface-container-high text-on-surface rounded-full font-label-md transition-all";

  const state = { mode: "flight", airports: [], kota: [], tersimpan: new Set(), cari: null };

  const kunci = (tipe, id) => `${tipe}:${id}`;
  const bintang = (n) => "★".repeat(n) + "☆".repeat(5 - n);

  // ---------------------------------------------------------------- form
  function renderForm() {
    const f = $("formCari");
    $("tabPesawat").className = state.mode === "flight" ? TAB_AKTIF : TAB_BIASA;
    $("tabHotel").className = state.mode === "hotel" ? TAB_AKTIF : TAB_BIASA;
    if (state.mode === "flight") {
      const opsi = (pilih) =>
        state.airports
          .map((a) => `<option value="${esc(a.kode)}" ${a.kode === pilih ? "selected" : ""}>${esc(a.kota)} (${esc(a.kode)})</option>`)
          .join("");
      f.innerHTML = `
        <div class="${KOTAK}"><label class="${LABEL}" for="asal">ASAL</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">flight_takeoff</span>
          <select id="asal" class="${INPUT}">${opsi("CGK")}</select></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="tujuan">TUJUAN</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">flight_land</span>
          <select id="tujuan" class="${INPUT}">${opsi("DPS")}</select></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="tanggal">TANGGAL BERANGKAT</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">calendar_month</span>
          <input id="tanggal" type="date" min="${TK.hariIni()}" class="${INPUT}" /></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="penumpang">PENUMPANG</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">group</span>
          <input id="penumpang" type="number" min="1" max="9" value="1" class="${INPUT}" /></div></div>
        <button type="submit" id="btnCari" class="${TOMBOL}"><span class="material-symbols-outlined">search</span>Cari</button>`;
    } else {
      f.innerHTML = `
        <div class="${KOTAK}"><label class="${LABEL}" for="q">KOTA / NAMA HOTEL</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">location_on</span>
          <input id="q" type="text" list="daftarKota" placeholder="Mau menginap di mana?" class="${INPUT}" />
          <datalist id="daftarKota">${state.kota.map((k) => `<option value="${esc(k)}"></option>`).join("")}</datalist></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="checkin">CHECK-IN</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">login</span>
          <input id="checkin" type="date" min="${TK.hariIni()}" value="${TK.hariIni(1)}" class="${INPUT}" /></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="checkout">CHECK-OUT</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">logout</span>
          <input id="checkout" type="date" min="${TK.hariIni(1)}" value="${TK.hariIni(2)}" class="${INPUT}" /></div></div>
        <div class="${KOTAK}"><label class="${LABEL}" for="kamar">KAMAR</label>
          <div class="flex items-center gap-space-sm"><span class="material-symbols-outlined text-primary">bed</span>
          <input id="kamar" type="number" min="1" max="10" value="1" class="${INPUT}" /></div></div>
        <button type="submit" id="btnCari" class="${TOMBOL}"><span class="material-symbols-outlined">search</span>Cari</button>`;
    }
  }

  function bacaForm() {
    if (state.mode === "flight") {
      const asal = $("asal").value, tujuan = $("tujuan").value;
      if (asal === tujuan) throw new Error("Asal dan tujuan tidak boleh sama");
      const penumpang = Number($("penumpang").value);
      if (!Number.isInteger(penumpang) || penumpang < 1 || penumpang > 9) throw new Error("Penumpang harus 1 sampai 9");
      return { mode: "flight", asal, tujuan, tanggal: $("tanggal").value, penumpang, urut: "berangkat" };
    }
    const checkin = $("checkin").value, checkout = $("checkout").value;
    const kamar = Number($("kamar").value);
    if (!checkin || !checkout) throw new Error("Isi tanggal check-in dan check-out");
    if (checkout <= checkin) throw new Error("Check-out harus setelah check-in");
    if (!Number.isInteger(kamar) || kamar < 1 || kamar > 10) throw new Error("Kamar harus 1 sampai 10");
    return { mode: "hotel", q: $("q").value.trim(), checkin, checkout, kamar, urut: "nama" };
  }

  // ------------------------------------------------------------ kartu
  const hati = (tipe, id) => {
    const aktif = state.tersimpan.has(kunci(tipe, id));
    return `<button type="button" data-simpan="${tipe}:${id}" aria-pressed="${aktif}" title="${aktif ? "Hapus dari simpanan" : "Simpan"}"
      class="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center ${aktif ? "text-error" : "text-on-surface-variant"} hover:bg-surface-container-high">
      <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' ${aktif ? 1 : 0}">favorite</span></button>`;
  };

  function kartuPenerbangan(f, jumlah) {
    return `<div class="bg-surface rounded-2xl shadow-md hover:shadow-xl transition-all p-space-lg flex flex-col md:flex-row md:items-center justify-between gap-space-md" data-flight="${f.id}">
      <div class="flex items-center gap-space-md md:w-1/4">
        <div class="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary"><span class="material-symbols-outlined">flight</span></div>
        <div><div class="font-headline-sm text-headline-sm text-on-surface">${esc(f.maskapai)}</div>
          <div class="text-body-sm text-on-surface-variant">${esc(f.kode_flight)}</div></div>
      </div>
      <div class="flex items-center gap-space-md md:flex-1 justify-center">
        <div class="text-center"><div class="font-headline-sm text-headline-sm">${esc(jam(f.berangkat))}</div>
          <div class="text-body-sm text-on-surface-variant">${esc(f.asal)} · ${esc(f.asal_kota)}</div></div>
        <div class="text-center text-label-sm text-outline"><div>${esc(durasi(f.durasi_menit))}</div>
          <div class="border-t border-outline-variant w-16 my-1"></div><div>Langsung</div></div>
        <div class="text-center"><div class="font-headline-sm text-headline-sm">${esc(jam(f.tiba))}</div>
          <div class="text-body-sm text-on-surface-variant">${esc(f.tujuan)} · ${esc(f.tujuan_kota)}</div></div>
      </div>
      <div class="flex items-center gap-space-md md:justify-end">
        <div class="text-right"><div class="text-label-sm text-outline">${esc(tgl(f.berangkat))} · sisa ${esc(f.kursi_tersedia)} kursi</div>
          <div class="font-headline-sm text-headline-sm text-primary">${rupiah(f.harga)}</div>
          <div class="text-label-sm text-outline">/ orang</div></div>
        ${hati("flight", f.id)}
        <a href="Transaksi.html?tipe=flight&id=${f.id}&jumlah=${jumlah}" class="bg-primary hover:bg-primary-container text-on-primary px-space-lg py-space-sm rounded-full font-label-md transition-colors">Pilih</a>
      </div></div>`;
  }

  function kartuHotel(h) {
    return `<div class="bg-surface rounded-2xl shadow-md hover:shadow-xl transition-all flex flex-col md:flex-row items-stretch overflow-hidden" data-hotel="${h.id}">
      <div class="md:w-1/4 h-40 md:h-auto bg-gradient-to-br from-primary-fixed to-secondary-fixed flex items-center justify-center text-primary">
        <span class="material-symbols-outlined text-[64px]">hotel</span></div>
      <div class="p-space-lg md:w-3/4 flex flex-col justify-between gap-space-md">
        <div><div class="flex items-center justify-between mb-space-xs">
            <span class="font-label-md text-primary bg-primary-fixed px-space-sm py-space-xs rounded-md">${esc(h.kota)}</span>
            <span class="text-secondary font-label-md" title="${esc(h.bintang)} bintang">${bintang(h.bintang)}</span></div>
          <h3 class="font-headline-sm text-headline-sm text-on-surface mb-space-xs">${esc(h.nama)}</h3>
          <p class="text-body-sm text-on-surface-variant">${esc(h.alamat || "")}</p>
          <p class="text-body-md text-on-surface-variant mt-space-xs">${esc(h.deskripsi || "")}</p></div>
        <div class="flex items-center justify-between gap-space-md">
          <div><span class="text-body-sm text-on-surface-variant">Mulai dari</span>
            <div class="font-headline-sm text-headline-sm text-primary">${rupiah(h.harga_mulai)} <span class="text-body-sm text-on-surface-variant font-normal">/ malam</span></div></div>
          <div class="flex items-center gap-space-md">${hati("hotel", h.id)}
            <button type="button" data-buka-hotel="${h.id}" class="bg-primary hover:bg-primary-container text-on-primary px-space-lg py-space-sm rounded-full font-label-md transition-colors">Lihat Kamar</button></div>
        </div></div></div>`;
  }

  function kartuVoucher(v) {
    const potongan = v.tipe === "persen"
      ? `Diskon ${v.nilai}%${v.maks_diskon ? ` (maks ${rupiah(v.maks_diskon)})` : ""}` : `Potongan ${rupiah(v.nilai)}`;
    const untuk = { pesawat: "Tiket pesawat", hotel: "Hotel", semua: "Pesawat & hotel" }[v.berlaku_untuk];
    return `<div class="rounded-2xl overflow-hidden bg-gradient-to-br from-primary to-primary-container text-on-primary p-space-lg shadow-md flex flex-col justify-between gap-space-md">
      <div><div class="text-label-md opacity-80">${esc(untuk)}</div>
        <div class="font-headline-md text-headline-md tracking-wider">${esc(v.kode)}</div>
        <div class="font-body-lg mt-space-xs">${esc(potongan)}</div>
        <div class="text-body-sm opacity-80 mt-space-xs">${v.min_belanja > 0 ? `Min. belanja ${rupiah(v.min_belanja)} · ` : ""}Berlaku sampai ${esc(tgl(v.berlaku_sampai))} · sisa ${esc(v.sisa_kuota)}</div></div>
      <button type="button" data-salin="${esc(v.kode)}" class="self-start bg-on-primary text-primary px-space-lg py-space-sm rounded-full font-label-md hover:bg-surface-container-low transition-colors">Salin kode</button></div>`;
  }

  // -------------------------------------------------------------- data
  async function tandaiSimpanan() {
    try {
      const d = await api("/api/saved/ids");
      state.tersimpan = new Set(d.items.map((i) => kunci(i.tipe, i.item_id)));
    } catch (e) { /* abaikan */ }
  }

  function tampilHasil(judul, urutOpsi, html) {
    $("hasil").classList.remove("hidden");
    $("hasilJudul").textContent = judul;
    $("urut").innerHTML = urutOpsi.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("");
    $("urut").value = state.cari.urut;
    $("hasilList").innerHTML = html;
  }

  async function jalankanCari() {
    const c = state.cari;
    const tombol = $("btnCari");
    if (tombol) tombol.disabled = true;
    try {
      if (c.mode === "flight") {
        const p = new URLSearchParams({ asal: c.asal, tujuan: c.tujuan, penumpang: c.penumpang, urut: c.urut });
        if (c.tanggal) p.set("tanggal", c.tanggal);
        const d = await api("/api/flights?" + p);
        const judul = `${c.asal} → ${c.tujuan}${c.tanggal ? ", " + tgl(c.tanggal) : ""} (${d.flights.length} penerbangan)`;
        tampilHasil(judul, [["berangkat", "Waktu berangkat"], ["harga", "Harga terendah"]],
          d.flights.length
            ? d.flights.map((f) => kartuPenerbangan(f, c.penumpang)).join("")
            : `<div class="bg-surface rounded-2xl p-space-xl text-center text-on-surface-variant">Tidak ada penerbangan yang cocok. Coba tanggal atau rute lain.</div>`);
      } else {
        const p = new URLSearchParams({ urut: c.urut });
        if (c.q) p.set("q", c.q);
        const d = await api("/api/hotels?" + p);
        tampilHasil(`Hotel${c.q ? " di " + c.q : ""} (${d.hotels.length} hotel)`,
          [["nama", "Nama"], ["harga", "Harga terendah"], ["bintang", "Bintang tertinggi"]],
          d.hotels.length
            ? d.hotels.map(kartuHotel).join("")
            : `<div class="bg-surface rounded-2xl p-space-xl text-center text-on-surface-variant">Tidak ada hotel yang cocok dengan pencarian Anda.</div>`);
      }
      $("hasil").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      toast(e.message, "galat");
    } finally {
      if ($("btnCari")) $("btnCari").disabled = false;
    }
  }

  // ------------------------------------------------------- modal hotel
  async function bukaHotel(id) {
    let d;
    try { d = await api(`/api/hotels/${id}`); } catch (e) { return toast(e.message, "galat"); }
    const c = state.cari && state.cari.mode === "hotel" ? state.cari : null;
    const m = TK.modal(d.hotel.nama,
      `<div class="text-body-sm text-on-surface-variant mb-space-xs">${esc(d.hotel.kota)} · ${bintang(d.hotel.bintang)}</div>
       <p class="text-body-md text-on-surface-variant mb-space-md">${esc(d.hotel.deskripsi || "")}</p>
       <div class="grid grid-cols-3 gap-space-sm mb-space-md">
         <label class="${KOTAK} text-label-sm">Check-in<input id="mIn" type="date" min="${TK.hariIni()}" value="${esc(c ? c.checkin : TK.hariIni(1))}" class="bg-transparent outline-none mt-1"></label>
         <label class="${KOTAK} text-label-sm">Check-out<input id="mOut" type="date" min="${TK.hariIni(1)}" value="${esc(c ? c.checkout : TK.hariIni(2))}" class="bg-transparent outline-none mt-1"></label>
         <label class="${KOTAK} text-label-sm">Kamar<input id="mKamar" type="number" min="1" max="10" value="${c ? c.kamar : 1}" class="bg-transparent outline-none mt-1"></label>
       </div>
       <div class="flex flex-col gap-space-sm">${d.rooms.length ? d.rooms.map((r) => `
         <div class="flex items-center justify-between gap-space-md bg-surface-container rounded-xl p-space-md">
           <div><div class="font-label-md text-on-surface">${esc(r.tipe)}</div>
             <div class="text-label-sm text-on-surface-variant">Maks ${esc(r.kapasitas)} tamu · sisa ${esc(r.stok)} kamar</div></div>
           <div class="flex items-center gap-space-md"><div class="font-label-md text-primary">${rupiah(r.harga)}<span class="text-on-surface-variant font-normal"> /malam</span></div>
             <button type="button" data-kamar="${r.id}" ${r.stok < 1 ? "disabled" : ""} class="px-space-md py-space-xs rounded-full font-label-md ${r.stok < 1 ? "bg-surface-container-high text-outline" : "bg-primary text-on-primary"}">${r.stok < 1 ? "Habis" : "Pesan"}</button></div>
         </div>`).join("") : '<div class="text-body-sm text-outline">Belum ada kamar tersedia.</div>'}</div>`, { lebar: "max-w-xl" });
    m.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-kamar]");
      if (!b || b.disabled) return;
      const cin = m.el.querySelector("#mIn").value, cout = m.el.querySelector("#mOut").value;
      const kamar = Number(m.el.querySelector("#mKamar").value);
      if (!cin || !cout || cout <= cin) return toast("Check-out harus setelah check-in", "galat");
      if (cin < TK.hariIni()) return toast("Check-in tidak boleh di masa lalu", "galat");
      if (!Number.isInteger(kamar) || kamar < 1 || kamar > 10) return toast("Kamar harus 1 sampai 10", "galat");
      location.href = `Transaksi.html?tipe=hotel&hotel=${d.hotel.id}&id=${b.dataset.kamar}&jumlah=${kamar}&in=${cin}&out=${cout}`;
    });
  }

  // ------------------------------------------------------------ simpan
  async function toggleSimpan(tombol) {
    const [tipe, id] = tombol.dataset.simpan.split(":");
    const sudah = state.tersimpan.has(kunci(tipe, id));
    try {
      if (sudah) await api(`/api/saved/${tipe}/${id}`, { method: "DELETE" });
      else await api("/api/saved", { method: "POST", body: { tipe, item_id: Number(id) } });
      if (sudah) state.tersimpan.delete(kunci(tipe, id)); else state.tersimpan.add(kunci(tipe, id));
      document.querySelectorAll(`[data-simpan="${tipe}:${id}"]`).forEach((b) => b.replaceWith(
        Object.assign(document.createElement("div"), { innerHTML: hati(tipe, id) }).firstElementChild));
      toast(sudah ? "Dihapus dari simpanan" : "Disimpan ke Destinasi Tersimpan");
    } catch (e) { toast(e.message, "galat"); }
  }

  // -------------------------------------------------------------- awal
  async function init() {
    try {
      const [a, k] = await Promise.all([api("/api/airports"), api("/api/hotels/kota")]);
      state.airports = a.airports; state.kota = k.kota;
    } catch (e) { toast(e.message, "galat"); }
    renderForm();
    await tandaiSimpanan();

    api("/api/vouchers/aktif").then((d) => {
      $("promoList").innerHTML = d.vouchers.length
        ? d.vouchers.slice(0, 6).map(kartuVoucher).join("")
        : '<div class="text-body-md text-on-surface-variant md:col-span-3">Belum ada voucher aktif.</div>';
    }).catch((e) => { $("promoList").textContent = e.message; });
    api("/api/hotels?urut=bintang&batas=3").then((d) => {
      $("hotelList").innerHTML = d.hotels.length ? d.hotels.map(kartuHotel).join("") : '<div class="text-body-md text-on-surface-variant">Belum ada hotel.</div>';
    }).catch((e) => { $("hotelList").textContent = e.message; });
    api("/api/flights?urut=berangkat").then((d) => {
      $("terdekatList").innerHTML = d.flights.length
        ? d.flights.slice(0, 4).map((f) => kartuPenerbangan(f, 1)).join("")
        : '<div class="text-body-md text-on-surface-variant">Belum ada jadwal penerbangan.</div>';
    }).catch((e) => { $("terdekatList").textContent = e.message; });
  }

  $("tabPesawat").addEventListener("click", () => { state.mode = "flight"; renderForm(); });
  $("tabHotel").addEventListener("click", () => { state.mode = "hotel"; renderForm(); });
  $("formCari").addEventListener("submit", (e) => {
    e.preventDefault();
    try { state.cari = bacaForm(); } catch (err) { return toast(err.message, "galat"); }
    jalankanCari();
  });
  $("urut").addEventListener("change", () => { state.cari.urut = $("urut").value; jalankanCari(); });
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-simpan]"); if (s) return toggleSimpan(s);
    const h = e.target.closest("[data-buka-hotel]"); if (h) return bukaHotel(h.dataset.bukaHotel);
    const v = e.target.closest("[data-salin]");
    if (v) {
      const kode = v.dataset.salin;
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(kode) : Promise.reject())
        .then(() => toast(`Kode ${kode} disalin`)).catch(() => toast(`Kode voucher: ${kode}`));
    }
  });

  init();
})();

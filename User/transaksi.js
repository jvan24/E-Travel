// Checkout: pesan pesawat/hotel (isi data, pilih kursi, voucher), bayar dalam 15 menit, lihat e-tiket.
(function () {
  const { esc, rupiah, api, toast, tgl, tglHari, jam, durasi, mmss } = TK;
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);

  const KARTU = "bg-surface-container-low rounded-2xl p-space-lg shadow-sm";
  const BTN = "w-full bg-primary hover:bg-primary-container text-on-primary py-space-md rounded-xl font-label-md flex items-center justify-center gap-space-sm transition-all shadow-md disabled:opacity-60";
  const METODE = [
    ["Virtual Account", "account_balance", "Otomatis terverifikasi"],
    ["Kartu Kredit/Debit", "credit_card", "Visa, MasterCard, JCB"],
    ["E-Wallet", "wallet", "Instan via QRIS"],
  ];
  const STATUS = {
    pending: ["Menunggu pembayaran", "bg-amber-50 text-amber-700"],
    paid: ["Lunas", "bg-emerald-50 text-emerald-600"],
    expired: ["Kedaluwarsa", "bg-surface-container-high text-outline"],
    cancelled: ["Dibatalkan", "bg-error-container text-on-error-container"],
  };

  const menit = (a, b) => {
    const p = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16));
    return Math.round((p(b) - p(a)) / 60000);
  };
  const malamAntara = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);

  function judul(j, sub) { $("judul").textContent = j; $("subjudul").textContent = sub || ""; }
  function tampil(kiri, kanan) {
    $("muat").classList.add("hidden");
    $("isi").classList.remove("hidden");
    $("kiri").innerHTML = kiri;
    $("kanan").innerHTML = kanan;
  }
  function pesanKosong(teks, tombol) {
    $("muat").classList.add("hidden");
    $("isi").classList.add("hidden");
    const w = document.createElement("div");
    w.className = KARTU + " text-center";
    w.innerHTML = `<p class="text-body-lg text-on-surface-variant mb-space-md">${esc(teks)}</p>
      <a href="Userdashboard.html" class="inline-block bg-primary text-on-primary px-space-lg py-space-sm rounded-full font-label-md">${esc(tombol || "Cari penerbangan atau hotel")}</a>`;
    $("muat").after(w);
  }

  // ---------------------------------------------------- potongan tampilan
  function kartuItemPenerbangan(f) {
    return `<div class="${KARTU}">
      <div class="flex items-center justify-between mb-space-lg">
        <div class="flex items-center gap-space-md">
          <div class="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary"><span class="material-symbols-outlined">flight_takeoff</span></div>
          <div><span class="text-label-sm text-outline uppercase">Penerbangan</span>
            <h3 class="font-headline-sm text-headline-sm text-on-surface">${esc(f.maskapai)} • ${esc(f.kode_flight)}</h3></div>
        </div></div>
      <div class="grid grid-cols-3 gap-space-md items-center">
        <div><span class="text-label-sm text-outline">Keberangkatan</span>
          <div class="font-headline-md text-headline-md">${esc(jam(f.berangkat))}</div>
          <p class="text-body-sm text-on-surface-variant">${esc(f.asal_kota)} (${esc(f.asal)})</p>
          <span class="text-label-sm text-outline">${esc(tglHari(f.berangkat))}</span></div>
        <div class="text-center text-label-sm text-outline"><div>${esc(durasi(menit(f.berangkat, f.tiba)))}</div>
          <div class="border-t border-outline-variant my-1"></div><div>Langsung</div></div>
        <div class="text-right"><span class="text-label-sm text-outline">Kedatangan</span>
          <div class="font-headline-md text-headline-md">${esc(jam(f.tiba))}</div>
          <p class="text-body-sm text-on-surface-variant">${esc(f.tujuan_kota)} (${esc(f.tujuan)})</p>
          <span class="text-label-sm text-outline">${esc(tglHari(f.tiba))}</span></div>
      </div></div>`;
  }

  function kartuItemHotel(h, kamarTipe, cin, cout, jumlah) {
    const malam = malamAntara(cin, cout);
    return `<div class="${KARTU}">
      <div class="flex items-center gap-space-md mb-space-lg">
        <div class="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary"><span class="material-symbols-outlined">hotel</span></div>
        <div><span class="text-label-sm text-outline uppercase">Hotel</span>
          <h3 class="font-headline-sm text-headline-sm text-on-surface">${esc(h.nama)}</h3>
          <p class="text-body-sm text-on-surface-variant">${esc(h.kota)}${h.alamat ? " · " + esc(h.alamat) : ""}</p></div></div>
      <div class="grid grid-cols-3 gap-space-md">
        <div><span class="text-label-sm text-outline">Check-in</span><div class="font-label-md">${esc(tglHari(cin))}</div></div>
        <div><span class="text-label-sm text-outline">Check-out</span><div class="font-label-md">${esc(tglHari(cout))}</div></div>
        <div><span class="text-label-sm text-outline">Kamar</span><div class="font-label-md">${esc(jumlah)}× ${esc(kamarTipe)} · ${malam} malam</div></div>
      </div></div>`;
  }

  function ringkasan(rows, total) {
    return `<div class="${KARTU}"><h3 class="font-headline-sm text-headline-sm text-on-surface mb-space-md">Ringkasan Pembayaran</h3>
      <div class="flex flex-col gap-space-sm text-body-md text-on-surface-variant mb-space-md">
        ${rows.map((r) => `<div class="flex justify-between"><span>${esc(r[0])}</span><span class="${r[2] || "text-on-surface"}">${esc(r[1])}</span></div>`).join("")}</div>
      <div class="flex justify-between items-center pt-space-md border-t border-outline-variant">
        <span class="font-label-md text-on-surface">Total Pembayaran</span>
        <span id="total" class="font-headline-sm text-headline-sm text-primary">${rupiah(total)}</span></div></div>`;
  }

  const pilihMetode = (terpilih) => `<div class="flex flex-col gap-space-sm">
    <span class="font-label-md text-on-surface-variant">Metode Pembayaran</span>
    ${METODE.map(([nama, ikon, ket]) => `<label class="flex items-center justify-between gap-space-md p-space-md rounded-xl bg-surface-container cursor-pointer">
      <div class="flex items-center gap-space-md"><span class="material-symbols-outlined text-primary">${ikon}</span>
        <div><div class="font-label-md text-on-surface">${esc(nama)}</div><div class="text-label-sm text-on-surface-variant">${esc(ket)}</div></div></div>
      <input type="radio" name="metode" value="${esc(nama)}" ${nama === terpilih ? "checked" : ""}></label>`).join("")}</div>`;

  const metodeDipilih = () => { const r = document.querySelector('input[name="metode"]:checked'); return r ? r.value : null; };

  // ================================================================ BARU
  async function modeBaru() {
    const tipe = q.get("tipe");
    const id = Number(q.get("id"));
    const jumlah = Number(q.get("jumlah") || 1);
    if (!["flight", "hotel"].includes(tipe) || !Number.isInteger(id) || id < 1) return pesanKosong("Pesanan tidak ditemukan. Pilih penerbangan atau hotel terlebih dahulu.");
    if (tipe === "flight") return baruPesawat(id, jumlah);
    return baruHotel(id, jumlah);
  }

  const S = { voucher: null, subtotal: 0, tipe: null };

  function bagianVoucher() {
    return `<div class="${KARTU}"><label class="font-label-md text-on-surface-variant" for="kodeVoucher">Kode voucher</label>
      <div class="flex gap-space-sm mt-space-xs">
        <input id="kodeVoucher" type="text" maxlength="30" placeholder="Masukkan kode promo" class="flex-1 min-w-0 bg-surface-container rounded-xl px-space-md py-space-sm outline-none uppercase">
        <button type="button" id="btnVoucher" class="px-space-lg bg-primary-container text-on-primary-container rounded-xl font-label-md">Pakai</button></div>
      <p id="infoVoucher" class="text-label-sm mt-space-xs"></p></div>`;
  }

  function hitungUlang() {
    const diskon = S.voucher ? S.voucher.diskon : 0;
    $("rowDiskon").classList.toggle("hidden", !S.voucher);
    $("nilaiDiskon").textContent = "- " + rupiah(diskon);
    $("namaDiskon").textContent = S.voucher ? `Voucher ${S.voucher.kode}` : "";
    $("total").textContent = rupiah(S.subtotal - diskon);
  }

  function ringkasanBaru(label, subtotal) {
    S.subtotal = subtotal; S.voucher = null;
    return `<div class="${KARTU}"><h3 class="font-headline-sm text-headline-sm text-on-surface mb-space-md">Ringkasan Pembayaran</h3>
      <div class="flex flex-col gap-space-sm text-body-md text-on-surface-variant mb-space-md">
        <div class="flex justify-between"><span>${esc(label)}</span><span class="text-on-surface">${rupiah(subtotal)}</span></div>
        <div id="rowDiskon" class="hidden flex justify-between"><span id="namaDiskon"></span><span id="nilaiDiskon" class="text-emerald-600"></span></div></div>
      <div class="flex justify-between items-center pt-space-md border-t border-outline-variant">
        <span class="font-label-md text-on-surface">Total Pembayaran</span>
        <span id="total" class="font-headline-sm text-headline-sm text-primary">${rupiah(subtotal)}</span></div></div>`;
  }

  function pasangVoucher() {
    $("btnVoucher").addEventListener("click", async () => {
      const kode = $("kodeVoucher").value.trim();
      const info = $("infoVoucher");
      if (S.voucher) { S.voucher = null; $("kodeVoucher").disabled = false; $("kodeVoucher").value = ""; $("btnVoucher").textContent = "Pakai"; info.textContent = ""; hitungUlang(); return; }
      if (!kode) { info.textContent = "Masukkan kode voucher"; info.className = "text-label-sm mt-space-xs text-error"; return; }
      try {
        const d = await api("/api/vouchers/check", { method: "POST", body: { kode, tipe: S.tipe, subtotal: S.subtotal } });
        S.voucher = d;
        $("kodeVoucher").value = d.kode; $("kodeVoucher").disabled = true; $("btnVoucher").textContent = "Lepas";
        info.textContent = `Voucher ${d.kode} dipakai, hemat ${rupiah(d.diskon)}`;
        info.className = "text-label-sm mt-space-xs text-emerald-600";
        hitungUlang();
      } catch (e) { info.textContent = e.message; info.className = "text-label-sm mt-space-xs text-error"; }
    });
  }

  async function kirimPesanan(badan, tombol) {
    tombol.disabled = true;
    try {
      const d = await api("/api/bookings", { method: "POST", body: badan });
      location.replace(`Transaksi.html?kode=${encodeURIComponent(d.kode_booking)}`);
    } catch (e) {
      toast(e.message, "galat");
      tombol.disabled = false;
      return e;
    }
  }

  // ---- pesawat
  async function baruPesawat(id, jumlah) {
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 9) return pesanKosong("Jumlah penumpang harus 1 sampai 9.");
    let f, kursi;
    try {
      [f, kursi] = await Promise.all([api(`/api/flights/${id}`), api(`/api/flights/${id}/seats`)]);
    } catch (e) { return pesanKosong(e.message); }
    f = f.flight;
    const st = { seats: kursi.seats, pilih: Array(jumlah).fill(""), aktif: 0 };
    S.tipe = "flight";
    judul("Konfirmasi & Pembayaran", "Isi data penumpang dan pilih kursi, lalu lanjut ke pembayaran.");

    const kolom = (kode) => kode.replace(/^\d+/, "");
    const baris = (kode) => Number(kode.replace(/\D+$/, ""));

    function petaKursi() {
      const huruf = [...new Set(st.seats.map((s) => kolom(s.kode_kursi)))].sort();
      const tengah = Math.ceil(huruf.length / 2);
      const nomor = [...new Set(st.seats.map((s) => baris(s.kode_kursi)))].sort((a, b) => a - b);
      const tiap = (b, h) => {
        const s = st.seats.find((x) => x.kode_kursi === `${b}${h}`);
        if (!s) return '<span class="w-10 h-10"></span>';
        const dipilih = st.pilih.indexOf(s.kode_kursi);
        if (s.status !== "available") return `<button type="button" disabled title="Sudah terisi" class="w-10 h-10 rounded-lg bg-outline-variant text-outline text-label-sm line-through">${esc(s.kode_kursi)}</button>`;
        return `<button type="button" data-kursi="${esc(s.kode_kursi)}" class="w-10 h-10 rounded-lg text-label-sm ${dipilih >= 0 ? "bg-primary text-on-primary" : "bg-surface-container hover:bg-primary-fixed text-on-surface"}">${esc(s.kode_kursi)}</button>`;
      };
      return `<div class="flex flex-col gap-space-xs items-center overflow-x-auto">${nomor.map((b) =>
        `<div class="flex items-center gap-space-xs">${huruf.map((h, i) => (i === tengah ? '<span class="w-6"></span>' : "") + tiap(b, h)).join("")}</div>`).join("")}</div>
        <div class="flex gap-space-md justify-center mt-space-md text-label-sm text-on-surface-variant">
          <span><span class="inline-block w-3 h-3 rounded bg-surface-container align-middle"></span> Tersedia</span>
          <span><span class="inline-block w-3 h-3 rounded bg-primary align-middle"></span> Dipilih</span>
          <span><span class="inline-block w-3 h-3 rounded bg-outline-variant align-middle"></span> Terisi</span></div>`;
    }

    function barisPenumpang() {
      return st.pilih.map((k, i) => `<div data-p="${i}" class="flex flex-col md:flex-row md:items-center gap-space-sm p-space-md rounded-xl ${st.aktif === i ? "bg-primary-fixed" : "bg-surface"}">
        <div class="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label-md shrink-0">${i + 1}</div>
        <input type="text" data-nama="${i}" maxlength="100" placeholder="Nama penumpang ${i + 1} (sesuai KTP/paspor)" class="flex-1 min-w-0 bg-surface-container rounded-xl px-space-md py-space-sm outline-none">
        <button type="button" data-aktif="${i}" class="px-space-md py-space-sm rounded-xl font-label-md ${k ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant"}">${k ? "Kursi " + esc(k) : "Pilih kursi"}</button></div>`).join("");
    }

    function gambar() {
      const nama = [...document.querySelectorAll("[data-nama]")].map((i) => i.value);
      $("daftarPenumpang").innerHTML = barisPenumpang();
      document.querySelectorAll("[data-nama]").forEach((el, i) => { el.value = nama[i] || ""; });
      $("peta").innerHTML = petaKursi();
    }

    tampil(
      kartuItemPenerbangan(f) +
        `<div class="${KARTU}"><div class="flex items-center gap-space-sm mb-space-md"><span class="material-symbols-outlined text-primary">group</span>
          <h3 class="font-headline-sm text-headline-sm">Data Penumpang</h3></div>
          <div id="daftarPenumpang" class="flex flex-col gap-space-sm"></div></div>
        <div class="${KARTU}"><div class="flex items-center gap-space-sm mb-space-md"><span class="material-symbols-outlined text-primary">event_seat</span>
          <h3 class="font-headline-sm text-headline-sm">Pilih Kursi</h3></div><div id="peta"></div></div>`,
      ringkasanBaru(`Tiket pesawat (${jumlah} × ${rupiah(f.harga)})`, f.harga * jumlah) +
        bagianVoucher() +
        `<div class="${KARTU}">${pilihMetode("Virtual Account")}</div>
         <button type="button" id="btnPesan" class="${BTN}"><span>Pesan &amp; Lanjut Bayar</span><span class="material-symbols-outlined">arrow_forward</span></button>
         <p class="text-label-sm text-on-surface-variant text-center">Anda punya 15 menit untuk membayar setelah memesan.</p>`
    );
    gambar();
    pasangVoucher();

    $("kiri").addEventListener("click", (e) => {
      const a = e.target.closest("[data-aktif]");
      if (a) { st.aktif = Number(a.dataset.aktif); return gambar(); }
      const baris = e.target.closest("[data-p]");
      const k = e.target.closest("[data-kursi]");
      if (k) {
        const kode = k.dataset.kursi;
        const sudah = st.pilih.indexOf(kode);
        if (sudah >= 0) st.pilih[sudah] = "";
        else {
          st.pilih[st.aktif] = kode;
          const berikut = st.pilih.findIndex((x) => !x);
          if (berikut >= 0) st.aktif = berikut;
        }
        return gambar();
      }
      if (baris && !e.target.closest("input")) { st.aktif = Number(baris.dataset.p); gambar(); }
    });

    $("btnPesan").addEventListener("click", async () => {
      const nama = [...document.querySelectorAll("[data-nama]")].map((i) => i.value.trim());
      const kurang = nama.findIndex((n) => n.length < 2);
      if (kurang >= 0) { document.querySelector(`[data-nama="${kurang}"]`).focus(); return toast(`Isi nama penumpang ${kurang + 1} (minimal 2 huruf)`, "galat"); }
      const belum = st.pilih.findIndex((k) => !k);
      if (belum >= 0) { st.aktif = belum; gambar(); return toast(`Pilih kursi untuk penumpang ${belum + 1}`, "galat"); }
      const galat = await kirimPesanan({
        tipe: "flight", item_id: id, jumlah, metode: metodeDipilih(),
        voucher_kode: S.voucher ? S.voucher.kode : undefined,
        penumpang: nama.map((n, i) => ({ nama: n, kursi: st.pilih[i] })),
      }, $("btnPesan"));
      if (galat && galat.status === 409) {
        // kursi/voucher berubah: segarkan peta kursi
        try { st.seats = (await api(`/api/flights/${id}/seats`)).seats; } catch (e) { /* abaikan */ }
        st.pilih = st.pilih.map((k) => (st.seats.find((s) => s.kode_kursi === k && s.status === "available") ? k : ""));
        st.aktif = Math.max(0, st.pilih.findIndex((k) => !k));
        gambar();
      }
    });
  }

  // ---- hotel
  async function baruHotel(roomId, jumlah) {
    const hotelId = Number(q.get("hotel")), cin = q.get("in"), cout = q.get("out");
    const tglOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
    if (!Number.isInteger(hotelId) || hotelId < 1 || !tglOk(cin) || !tglOk(cout)) return pesanKosong("Data pemesanan hotel tidak lengkap. Pilih hotel dan tanggal terlebih dahulu.");
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 10) return pesanKosong("Jumlah kamar harus 1 sampai 10.");
    const malam = malamAntara(cin, cout);
    if (malam < 1 || malam > 30) return pesanKosong("Tanggal menginap tidak valid (1 sampai 30 malam).");
    let d;
    try { d = await api(`/api/hotels/${hotelId}`); } catch (e) { return pesanKosong(e.message); }
    const kamar = d.rooms.find((r) => r.id === roomId);
    if (!kamar) return pesanKosong("Kamar tidak ditemukan.");
    S.tipe = "hotel";
    judul("Konfirmasi & Pembayaran", "Isi nama tamu, lalu lanjut ke pembayaran.");
    tampil(
      kartuItemHotel(d.hotel, kamar.tipe, cin, cout, jumlah) +
        `<div class="${KARTU}"><div class="flex items-center gap-space-sm mb-space-md"><span class="material-symbols-outlined text-primary">group</span>
          <h3 class="font-headline-sm text-headline-sm">Data Tamu</h3></div>
          <div class="flex flex-col gap-space-sm">${Array.from({ length: jumlah }, (_, i) =>
            `<input type="text" data-nama="${i}" maxlength="100" placeholder="Nama tamu kamar ${i + 1}" class="bg-surface-container rounded-xl px-space-md py-space-sm outline-none">`).join("")}</div>
          <p class="text-label-sm text-on-surface-variant mt-space-sm">Kapasitas ${esc(kamar.kapasitas)} tamu per kamar.</p></div>`,
      ringkasanBaru(`${jumlah} kamar × ${malam} malam × ${rupiah(kamar.harga)}`, kamar.harga * jumlah * malam) +
        bagianVoucher() +
        `<div class="${KARTU}">${pilihMetode("Virtual Account")}</div>
         <button type="button" id="btnPesan" class="${BTN}"><span>Pesan &amp; Lanjut Bayar</span><span class="material-symbols-outlined">arrow_forward</span></button>
         <p class="text-label-sm text-on-surface-variant text-center">Anda punya 15 menit untuk membayar setelah memesan.</p>`
    );
    pasangVoucher();
    $("btnPesan").addEventListener("click", () => {
      const nama = [...document.querySelectorAll("[data-nama]")].map((i) => i.value.trim());
      const kurang = nama.findIndex((n) => n.length < 2);
      if (kurang >= 0) { document.querySelector(`[data-nama="${kurang}"]`).focus(); return toast(`Isi nama tamu kamar ${kurang + 1} (minimal 2 huruf)`, "galat"); }
      kirimPesanan({
        tipe: "hotel", item_id: roomId, jumlah, check_in: cin, check_out: cout, metode: metodeDipilih(),
        voucher_kode: S.voucher ? S.voucher.kode : undefined,
        penumpang: nama.map((n) => ({ nama: n })),
      }, $("btnPesan"));
    });
  }

  // ================================================================ KODE
  let timer = null;

  async function modeKode(kode) {
    if (timer) { clearInterval(timer); timer = null; }
    let d;
    try { d = await api(`/api/bookings/${encodeURIComponent(kode)}`); } catch (e) { return pesanKosong(e.message, "Ke beranda"); }
    const b = d.booking;
    const [namaStatus, kelasStatus] = STATUS[b.status];
    judul(b.status === "paid" ? "E-Tiket Anda" : "Konfirmasi & Pembayaran",
      b.status === "pending" ? "Selesaikan pembayaran untuk mengamankan pesanan Anda."
        : b.status === "paid" ? "Pembayaran berhasil. Tunjukkan kode booking ini saat check-in." : "Pesanan ini sudah tidak aktif.");

    const item = b.tipe === "flight"
      ? kartuItemPenerbangan(b)
      : kartuItemHotel({ nama: b.hotel_nama, kota: b.hotel_kota, alamat: b.hotel_alamat }, b.kamar_tipe, b.check_in, b.check_out, b.jumlah);

    const penumpang = `<div class="${KARTU}"><div class="flex items-center gap-space-sm mb-space-md"><span class="material-symbols-outlined text-primary">group</span>
      <h3 class="font-headline-sm text-headline-sm">${b.tipe === "flight" ? "Data Penumpang" : "Data Tamu"}</h3></div>
      <div class="flex flex-col gap-space-sm">${d.penumpang.map((p, i) => `<div class="flex items-center justify-between bg-surface rounded-xl p-space-md">
        <div class="flex items-center gap-space-md"><div class="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label-md">${i + 1}</div>
        <span class="font-label-md">${esc(p.nama)}</span></div>
        ${p.kursi ? `<span class="font-label-md text-primary">Kursi ${esc(p.kursi)}</span>` : ""}</div>`).join("")}</div></div>`;

    const tiket = b.status === "paid" ? `<div class="${KARTU} border-2 border-primary">
      <div class="flex items-center justify-between mb-space-md"><div class="flex items-center gap-space-sm text-primary"><span class="material-symbols-outlined">confirmation_number</span>
        <h3 class="font-headline-sm text-headline-sm">E-Tiket</h3></div><span class="px-space-md py-space-xs rounded-full text-label-md font-semibold bg-emerald-50 text-emerald-600">Terbit</span></div>
      <div class="text-label-sm text-outline">Kode Booking</div>
      <div class="font-headline-lg text-headline-lg tracking-widest text-on-surface" id="kodeBooking">${esc(b.kode_booking)}</div>
      <p class="text-body-sm text-on-surface-variant mt-space-sm">Dibayar ${esc(TK.tglJam(b.dibayar_pada))} via ${esc(b.metode)}.</p>
      <button type="button" id="btnCetak" class="mt-space-md px-space-lg py-space-sm rounded-full bg-primary text-on-primary font-label-md">Cetak E-Tiket</button></div>` : "";

    const rows = [[b.tipe === "flight" ? `Tiket pesawat (${b.jumlah} penumpang)` : `Hotel (${b.jumlah} kamar)`, rupiah(b.subtotal)]];
    if (b.diskon > 0) rows.push([`Voucher ${b.voucher_kode}`, "- " + rupiah(b.diskon), "text-emerald-600"]);

    let aksi = "";
    if (b.status === "pending") {
      aksi = `<div class="${KARTU} text-center"><div class="text-label-md text-on-surface-variant">Bayar dalam</div>
        <div id="hitung" class="font-headline-lg text-headline-lg text-primary">${mmss(Number(b.sisa_detik))}</div></div>
        <div class="${KARTU}">${pilihMetode(b.metode)}</div>
        <button type="button" id="btnBayar" class="${BTN}"><span>Bayar Sekarang</span><span class="material-symbols-outlined">arrow_forward</span></button>
        <button type="button" id="btnBatal" class="w-full text-error font-label-md py-space-sm">Batalkan pesanan</button>`;
    } else if (b.status !== "paid") {
      aksi = `<a href="Userdashboard.html" class="${BTN}">Cari lagi</a>`;
    }

    tampil(item + penumpang + tiket,
      `<div class="${KARTU}"><div class="flex items-center justify-between"><div><div class="text-label-sm text-outline">Kode Booking</div>
        <div class="font-label-md">${esc(b.kode_booking)}</div></div>
        <span id="statusPesanan" class="px-space-md py-space-xs rounded-full text-label-md font-semibold ${kelasStatus}">${esc(namaStatus)}</span></div></div>` +
        ringkasan(rows, b.total) + aksi);

    if (b.status === "pending") {
      let sisa = Number(b.sisa_detik);
      timer = setInterval(() => {
        sisa -= 1;
        if (sisa <= 0) { clearInterval(timer); timer = null; $("hitung").textContent = "00:00"; setTimeout(() => modeKode(kode), 800); return; }
        $("hitung").textContent = mmss(sisa);
      }, 1000);
      $("btnBayar").addEventListener("click", async () => {
        $("btnBayar").disabled = true;
        try {
          await api(`/api/bookings/${encodeURIComponent(kode)}/pay`, { method: "POST", body: { metode: metodeDipilih() } });
          toast("Pembayaran berhasil! E-tiket sudah terbit.");
        } catch (e) { toast(e.message, "galat"); }
        if (TK.segarkanNotif) TK.segarkanNotif();
        modeKode(kode);
      });
      $("btnBatal").addEventListener("click", async () => {
        if (!(await TK.konfirmasi("Batalkan pesanan ini? Kursi/kamar akan dilepas.", "Ya, batalkan"))) return;
        try { await api(`/api/bookings/${encodeURIComponent(kode)}/cancel`, { method: "POST" }); toast("Pesanan dibatalkan"); }
        catch (e) { toast(e.message, "galat"); }
        if (TK.segarkanNotif) TK.segarkanNotif();
        modeKode(kode);
      });
    }
    if (b.status === "paid") $("btnCetak").addEventListener("click", () => window.print());
  }

  // =============================================================== DAFTAR
  async function modeDaftar() {
    judul("Checkout", "Pesanan yang menunggu pembayaran.");
    let d;
    try { d = await api("/api/bookings"); } catch (e) { return pesanKosong(e.message); }
    const tertunda = d.bookings.filter((b) => b.status === "pending");
    if (!tertunda.length) return pesanKosong("Tidak ada pesanan yang menunggu pembayaran.");
    $("muat").classList.add("hidden");
    $("isi").classList.remove("hidden");
    $("kiri").classList.replace("lg:col-span-8", "lg:col-span-12");
    $("kiri").innerHTML = tertunda.map((b) => `<a href="Transaksi.html?kode=${encodeURIComponent(b.kode_booking)}" class="${KARTU} flex items-center justify-between hover:shadow-md">
      <div><div class="font-label-md">${esc(b.kode_booking)} · ${b.tipe === "flight" ? esc(`${b.maskapai} ${b.kode_flight}`) : esc(b.hotel_nama)}</div>
        <div class="text-body-sm text-on-surface-variant">Sisa waktu ${esc(mmss(Number(b.sisa_detik)))}</div></div>
      <div class="font-headline-sm text-primary">${rupiah(b.total)}</div></a>`).join("");
  }

  const cetak = document.createElement("style");
  cetak.textContent = "@media print { header, footer, #kanan, nav, #btnCetak, #tk-toast { display: none !important; } main { padding-top: 0 !important; } #kiri { grid-column: 1 / -1; } }";
  document.head.appendChild(cetak);

  const kode = q.get("kode");
  if (kode) modeKode(kode);
  else if (q.get("tipe")) modeBaru();
  else modeDaftar();
})();

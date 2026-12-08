// Panel admin: ringkasan, kelola penerbangan, hotel, voucher, dan lihat pesanan.
(function () {
  const { esc, rupiah, api, toast, tgl, tglJam, jam } = TK;
  const $ = (id) => document.getElementById(id);

  const SEKSI = {
    "dashboard-admin": ["sec-dashboard", "Dashboard Administrator"],
    penerbangan: ["sec-penerbangan", "Kelola Penerbangan"],
    hotel: ["sec-hotel", "Kelola Hotel"],
    voucher: ["sec-voucher", "Kelola Voucher"],
    pesanan: ["sec-pesanan", "Lihat Pesanan"],
  };
  const NAV_AKTIF = "flex items-center px-space-md py-space-sm rounded-xl bg-primary-container text-on-primary-container font-semibold transition-all";
  const NAV_BIASA = "flex items-center px-space-md py-space-sm rounded-xl text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all";
  const BADGE = {
    pending: ["Menunggu bayar", "bg-amber-50 text-amber-700"],
    paid: ["Lunas", "bg-emerald-50 text-emerald-600"],
    expired: ["Kedaluwarsa", "bg-surface-container-high text-outline"],
    cancelled: ["Dibatalkan", "bg-error-container text-on-error-container"],
  };
  const pil = (teks, kelas) => `<span class="inline-flex items-center justify-center whitespace-nowrap px-3 py-1 rounded-full text-label-md font-semibold ${kelas}">${esc(teks)}</span>`;
  const IKON = "p-2 rounded-xl hover:bg-surface-container-high text-on-surface-variant transition-all";
  const aksiIkon = (aksi, id, ikon, judul, kelas = "") =>
    `<button type="button" data-aksi="${aksi}" data-id="${esc(id)}" title="${esc(judul)}" class="${IKON} ${kelas}"><span class="material-symbols-outlined">${ikon}</span></button>`;

  const data = { flights: [], hotels: [], vouchers: [], bookings: [], airports: [], hari: 7 };
  let seksiAktif = "dashboard-admin";

  // ------------------------------------------------------------ dashboard
  async function muatStat() {
    const s = await api(`/api/admin/stats?hari=${data.hari}`);
    const kartu = (ikon, nama, nilai, baris1, baris2) => `
      <div class="bg-surface-container-low rounded-2xl p-6 shadow-sm relative overflow-hidden">
        <div class="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary mb-4"><span class="material-symbols-outlined">${ikon}</span></div>
        <span class="text-label-md text-outline">${nama}</span>
        <h3 class="text-headline-md text-on-surface mt-1">${nilai}</h3>
        <div class="text-body-sm text-outline mt-3">${baris1}</div>
        <div class="text-body-sm text-outline">${baris2}</div></div>`;
    $("kartuStat").innerHTML =
      kartu("shopping_cart", "Total Pesanan Aktif", esc(s.pesanan_aktif), `Menunggu pembayaran: <b>${esc(s.pesanan_pending)}</b>`, `Pengguna terdaftar: ${esc(s.pengguna)}`) +
      kartu("payments", "Pendapatan Bulan Ini", rupiah(s.pendapatan_bulan_ini), "Dari pesanan lunas", `Penerbangan aktif: ${esc(s.penerbangan_aktif)}`) +
      kartu("local_offer", "Voucher Digunakan", `${esc(s.voucher_terpakai)} Kupon`, `Diskon total: <b>${rupiah(s.diskon_total)}</b>`, "Dari pesanan lunas") +
      kartu("hotel", "Hotel Terdaftar", esc(s.hotel_total), `Kamar tersedia: <b>${esc(s.kamar_tersedia)}</b>`, "Jumlah stok semua tipe kamar");
    const maks = Math.max(1, ...s.seri.map((x) => Number(x.total)));
    $("grafik").innerHTML = s.seri.map((x, i) => {
      const tinggi = Number(x.total) > 0 ? Math.max(4, Math.round((Number(x.total) / maks) * 100)) : 1;
      const label = data.hari === 7 || i % 5 === 0 ? x.tgl.slice(8, 10) + "/" + x.tgl.slice(5, 7) : "";
      return `<div class="flex-1 flex flex-col items-center justify-end h-full gap-1" title="${esc(tgl(x.tgl))}: ${rupiah(x.total)}">
        <div class="w-full bg-primary rounded-t-md" style="height:${tinggi}%"></div><span class="text-[10px] text-outline h-3">${label}</span></div>`;
    }).join("");
    $("subGrafik").textContent = `Pembayaran lunas per hari, ${data.hari} hari terakhir`;
    document.querySelectorAll("[data-hari]").forEach((b) => {
      b.className = "px-3 py-1 rounded-lg text-label-md " + (Number(b.dataset.hari) === data.hari ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface-variant");
    });
    $("aktivitas").innerHTML = s.aktivitas.length
      ? s.aktivitas.map((a) => `<div><p class="text-body-sm text-on-surface">${esc(a.pesan)}</p><span class="text-label-sm text-outline">${esc(tglJam(a.created_at))}</span></div>`).join("")
      : '<p class="text-body-sm text-outline">Belum ada aktivitas.</p>';
    const n = Number(s.pesanan_pending);
    $("badgeLonceng").textContent = n;
    $("badgeLonceng").classList.toggle("hidden", n === 0);
  }

  // ------------------------------------------------------------- tabel
  function isiTabel(id, baris) {
    $("tb-" + id).innerHTML = baris.join("");
    $("kosong-" + id).classList.toggle("hidden", baris.length > 0);
  }

  async function muatPenerbangan() {
    data.flights = (await api("/api/admin/flights")).flights;
    isiTabel("penerbangan", data.flights.map((f) => {
      const persen = f.kursi_total ? Math.round((f.kursi_terisi / f.kursi_total) * 100) : 0;
      return `<tr class="hover:bg-surface-container transition-colors">
        <td class="py-4 px-4"><div class="font-medium">${esc(f.maskapai)}</div><div class="text-outline text-[12px]">${esc(f.asal)} (${esc(f.asal_kota)}) → ${esc(f.tujuan)} (${esc(f.tujuan_kota)})</div></td>
        <td class="py-4 px-4 font-mono font-medium">${esc(f.kode_flight)}</td>
        <td class="py-4 px-4"><div>${esc(tglJam(f.berangkat))}</div><div class="text-outline text-[12px]">Tiba: ${esc(jam(f.tiba))} · ${rupiah(f.harga)}</div></td>
        <td class="py-4 px-4"><div class="flex items-center gap-2"><div class="w-24 bg-surface-container-high h-2 rounded-full overflow-hidden"><div class="bg-primary h-full" style="width:${persen}%"></div></div>
          <span class="text-[12px] text-outline">${esc(f.kursi_terisi)}/${esc(f.kursi_total)}</span></div></td>
        <td class="py-4 px-4">${pil(f.status, f.status === "Terjadwal" ? "bg-emerald-50 text-emerald-600" : "bg-surface-container-high text-outline")}</td>
        <td class="py-4 px-4 text-right whitespace-nowrap">${aksiIkon("edit-flight", f.id, "edit", "Ubah")}${aksiIkon("hapus-flight", f.id, "delete", "Hapus", "text-error")}</td></tr>`;
    }));
  }

  async function muatHotel() {
    data.hotels = (await api("/api/admin/hotels")).hotels;
    isiTabel("hotel", data.hotels.map((h) => `<tr class="hover:bg-surface-container transition-colors align-top">
      <td class="py-4 px-4"><div class="font-medium">${esc(h.nama)}</div><div class="text-outline text-[12px]">${esc(h.kota)}${h.alamat ? " · " + esc(h.alamat) : ""}</div></td>
      <td class="py-4 px-4">${h.rooms.length ? h.rooms.map((r) => `<div class="flex items-center gap-1 mb-1"><span>${esc(r.tipe)} <span class="text-outline text-[12px]">(${esc(r.kapasitas)} tamu · ${rupiah(r.harga)} · stok ${esc(r.stok)})</span></span>
        ${aksiIkon("edit-room", r.id, "edit", "Ubah kamar", "!p-1")}${aksiIkon("hapus-room", r.id, "close", "Hapus kamar", "!p-1 text-error")}</div>`).join("") : '<span class="text-outline">Belum ada kamar</span>'}
        <button type="button" data-aksi="tambah-room" data-id="${esc(h.id)}" class="text-primary text-label-md">+ Tambah kamar</button></td>
      <td class="py-4 px-4">${pil(`${h.kamar_tersedia} Kamar`, Number(h.kamar_tersedia) > 0 ? "bg-emerald-50 text-emerald-600" : "bg-error-container text-on-error-container")}</td>
      <td class="py-4 px-4">${rupiah(h.harga_mulai)}</td>
      <td class="py-4 px-4"><span class="text-secondary">${"★".repeat(h.bintang)}</span></td>
      <td class="py-4 px-4 text-right whitespace-nowrap">${aksiIkon("edit-hotel", h.id, "edit", "Ubah")}${aksiIkon("hapus-hotel", h.id, "delete", "Hapus", "text-error")}</td></tr>`));
  }

  async function muatVoucher() {
    data.vouchers = (await api("/api/admin/vouchers")).vouchers;
    isiTabel("voucher", data.vouchers.map((v) => `<tr class="hover:bg-surface-container transition-colors">
      <td class="py-4 px-4"><div class="font-mono font-medium">${esc(v.kode)}</div><div class="text-outline text-[12px]">${esc({ pesawat: "Pesawat", hotel: "Hotel", semua: "Pesawat & hotel" }[v.berlaku_untuk])}${v.min_belanja > 0 ? " · min " + rupiah(v.min_belanja) : ""}</div></td>
      <td class="py-4 px-4">${v.tipe === "persen" ? esc(v.nilai) + "%" + (v.maks_diskon ? ` (maks ${rupiah(v.maks_diskon)})` : "") : rupiah(v.nilai)}</td>
      <td class="py-4 px-4">${esc(tgl(v.berlaku_sampai))}</td>
      <td class="py-4 px-4">${esc(v.terpakai)} / ${esc(v.kuota)} kuota</td>
      <td class="py-4 px-4">${pil(v.status, v.status === "Aktif" ? "bg-emerald-50 text-emerald-600" : "bg-surface-container-high text-outline")}</td>
      <td class="py-4 px-4 text-right whitespace-nowrap">${aksiIkon("edit-voucher", v.kode, "edit", "Ubah")}${aksiIkon("hapus-voucher", v.kode, "delete", "Hapus", "text-error")}</td></tr>`));
  }

  async function muatPesanan() {
    const st = $("filterStatus").value;
    data.bookings = (await api("/api/admin/bookings" + (st ? `?status=${st}` : ""))).bookings;
    isiTabel("pesanan", data.bookings.map((b) => {
      const [nama, kelas] = BADGE[b.status];
      return `<tr class="hover:bg-surface-container transition-colors">
        <td class="py-4 px-4"><div class="font-mono font-medium">${esc(b.kode_booking)}</div><div class="text-outline text-[12px]">${b.tipe === "flight" ? "Tiket Pesawat (" + esc(b.kode_flight) + ")" : "Hotel " + esc(b.hotel_nama) + " (" + esc(b.kamar_tipe) + ")"}</div></td>
        <td class="py-4 px-4"><div class="font-medium">${esc(b.user_nama)}</div><div class="text-outline text-[12px]">${esc(b.user_email)}</div></td>
        <td class="py-4 px-4">${esc(tglJam(b.created_at))}</td>
        <td class="py-4 px-4">${rupiah(b.total)}${b.diskon > 0 ? `<div class="text-outline text-[12px]">Voucher ${esc(b.voucher_kode)}</div>` : ""}</td>
        <td class="py-4 px-4">${pil(nama, kelas)}</td>
        <td class="py-4 px-4 text-right">${b.status === "pending" ? aksiIkon("batal-pesanan", b.kode_booking, "cancel", "Batalkan pesanan", "text-error") : ""}</td></tr>`;
    }));
  }

  const MUAT = {
    "dashboard-admin": muatStat, penerbangan: muatPenerbangan, hotel: muatHotel, voucher: muatVoucher, pesanan: muatPesanan,
  };
  async function muat(seksi) {
    try { await MUAT[seksi](); } catch (e) { toast(e.message, "galat"); }
    terapkanCari();
  }

  function terapkanCari() {
    const k = $("cariAdmin").value.trim().toLowerCase();
    const sec = $(SEKSI[seksiAktif][0]);
    sec.querySelectorAll("tbody tr").forEach((tr) => { tr.classList.toggle("hidden", k !== "" && !tr.textContent.toLowerCase().includes(k)); });
  }

  // ------------------------------------------------------------- navigasi
  function buka(seksi) {
    if (!SEKSI[seksi]) seksi = "dashboard-admin";
    seksiAktif = seksi;
    document.querySelectorAll("[data-sec]").forEach((el) => el.classList.toggle("hidden", el.id !== SEKSI[seksi][0]));
    $("judulHalaman").textContent = SEKSI[seksi][1];
    document.querySelectorAll("aside nav a[data-path]").forEach((a) => {
      if (SEKSI[a.dataset.path]) {
        a.className = a.dataset.path === seksi ? NAV_AKTIF : NAV_BIASA;
        if (a.dataset.path === seksi) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      }
    });
    if (location.hash !== "#" + seksi) history.replaceState(null, "", "#" + seksi);
    muat(seksi);
  }

  // --------------------------------------------------------------- form
  function medan(f) {
    const id = "f_" + f.nama;
    const dasar = "w-full bg-surface-container rounded-xl px-space-md py-space-sm outline-none text-on-surface";
    let input;
    if (f.pilihan) {
      input = `<select id="${id}" class="${dasar}">${f.pilihan.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(f.nilai) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    } else if (f.jenis === "textarea") {
      input = `<textarea id="${id}" rows="3" class="${dasar}">${esc(f.nilai ?? "")}</textarea>`;
    } else {
      input = `<input id="${id}" type="${f.jenis || "text"}" value="${esc(f.nilai ?? "")}" ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.tidakBisaUbah ? "disabled" : ""} class="${dasar}">`;
    }
    return `<label class="flex flex-col gap-1 text-label-md text-on-surface-variant" for="${id}">${esc(f.label)}${input}</label>`;
  }

  function bukaForm(judul, medanList, kirim, tombol = "Simpan") {
    const m = TK.modal(judul,
      `<form id="formAdmin" class="grid grid-cols-2 gap-space-md" novalidate>
        ${medanList.map((f) => `<div class="${f.penuh ? "col-span-2" : ""}">${medan(f)}</div>`).join("")}
        <p id="galatForm" class="col-span-2 text-error text-body-sm min-h-[1.25rem]"></p>
        <div class="col-span-2 flex justify-end gap-space-sm">
          <button type="button" data-batal class="px-space-lg py-space-sm rounded-full bg-surface-container text-on-surface font-label-md">Batal</button>
          <button type="submit" class="px-space-lg py-space-sm rounded-full bg-primary text-on-primary font-label-md">${esc(tombol)}</button></div>
      </form>`, { lebar: "max-w-2xl" });
    m.el.querySelector("[data-batal]").addEventListener("click", m.tutup);
    m.el.querySelector("#formAdmin").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nilai = {};
      medanList.forEach((f) => { nilai[f.nama] = m.el.querySelector("#f_" + f.nama).value; });
      const tmb = e.target.querySelector('[type="submit"]');
      tmb.disabled = true;
      try { await kirim(nilai); m.tutup(); }
      catch (err) { m.el.querySelector("#galatForm").textContent = err.message; tmb.disabled = false; }
    });
  }

  const dt = (s) => String(s || "").replace(" ", "T").slice(0, 16);
  const bandara = () => data.airports.map((a) => [a.kode, `${a.kota} (${a.kode})`]);
  const BINTANG = [1, 2, 3, 4, 5].map((n) => [n, "★".repeat(n)]);

  function formPenerbangan(f) {
    const baru = !f;
    bukaForm(baru ? "Tambah Penerbangan" : "Ubah Penerbangan", [
      { nama: "kode_flight", label: "Kode penerbangan (mis. GA-402)", nilai: f && f.kode_flight },
      { nama: "maskapai", label: "Maskapai", nilai: f && f.maskapai },
      { nama: "asal", label: "Asal", pilihan: bandara(), nilai: f ? f.asal : "CGK" },
      { nama: "tujuan", label: "Tujuan", pilihan: bandara(), nilai: f ? f.tujuan : "DPS" },
      { nama: "berangkat", label: "Waktu berangkat", jenis: "datetime-local", nilai: f && dt(f.berangkat) },
      { nama: "tiba", label: "Waktu tiba", jenis: "datetime-local", nilai: f && dt(f.tiba) },
      { nama: "harga", label: "Harga per orang (Rp)", jenis: "number", min: 1, nilai: f && f.harga },
      ...(baru ? [{ nama: "baris", label: "Jumlah baris kursi (6 kursi/baris)", jenis: "number", min: 1, nilai: 10 }] : []),
    ], async (v) => {
      await api(baru ? "/api/admin/flights" : `/api/admin/flights/${f.id}`, { method: baru ? "POST" : "PUT", body: v });
      toast(baru ? "Penerbangan ditambahkan" : "Penerbangan diperbarui");
      muat("penerbangan");
    });
  }

  function formHotel(h) {
    const baru = !h;
    bukaForm(baru ? "Tambah Hotel" : "Ubah Hotel", [
      { nama: "nama", label: "Nama hotel", nilai: h && h.nama },
      { nama: "kota", label: "Kota", nilai: h && h.kota },
      { nama: "alamat", label: "Alamat", nilai: h && h.alamat, penuh: true },
      { nama: "bintang", label: "Bintang", pilihan: BINTANG, nilai: h ? h.bintang : 3 },
      { nama: "deskripsi", label: "Deskripsi", jenis: "textarea", nilai: h && h.deskripsi, penuh: true },
      ...(baru ? [
        { nama: "k_tipe", label: "Kamar pertama: tipe", nilai: "Standard" },
        { nama: "k_kapasitas", label: "Kapasitas (tamu)", jenis: "number", min: 1, nilai: 2 },
        { nama: "k_harga", label: "Harga per malam (Rp)", jenis: "number", min: 1 },
        { nama: "k_stok", label: "Stok kamar", jenis: "number", min: 0, nilai: 5 },
      ] : []),
    ], async (v) => {
      const badan = { nama: v.nama, kota: v.kota, alamat: v.alamat, bintang: v.bintang, deskripsi: v.deskripsi };
      if (baru) badan.kamar = { tipe: v.k_tipe, kapasitas: v.k_kapasitas, harga: v.k_harga, stok: v.k_stok };
      await api(baru ? "/api/admin/hotels" : `/api/admin/hotels/${h.id}`, { method: baru ? "POST" : "PUT", body: badan });
      toast(baru ? "Hotel ditambahkan" : "Hotel diperbarui");
      muat("hotel");
    });
  }

  function formKamar(hotelId, r) {
    const baru = !r;
    bukaForm(baru ? "Tambah Kamar" : "Ubah Kamar", [
      { nama: "tipe", label: "Tipe kamar", nilai: r && r.tipe },
      { nama: "kapasitas", label: "Kapasitas (tamu)", jenis: "number", min: 1, nilai: r ? r.kapasitas : 2 },
      { nama: "harga", label: "Harga per malam (Rp)", jenis: "number", min: 1, nilai: r && r.harga },
      { nama: "stok", label: "Stok kamar", jenis: "number", min: 0, nilai: r ? r.stok : 5 },
    ], async (v) => {
      await api(baru ? `/api/admin/hotels/${hotelId}/rooms` : `/api/admin/rooms/${r.id}`, { method: baru ? "POST" : "PUT", body: v });
      toast(baru ? "Kamar ditambahkan" : "Kamar diperbarui");
      muat("hotel");
    });
  }

  function formVoucher(v) {
    const baru = !v;
    bukaForm(baru ? "Buat Voucher" : `Ubah Voucher ${v.kode}`, [
      { nama: "kode", label: "Kode voucher", nilai: v && v.kode, tidakBisaUbah: !baru },
      { nama: "tipe", label: "Jenis diskon", pilihan: [["persen", "Persen (%)"], ["nominal", "Nominal (Rp)"]], nilai: v ? v.tipe : "persen" },
      { nama: "nilai", label: "Nilai (10 = 10% atau Rp10)", jenis: "number", min: 1, nilai: v && v.nilai },
      { nama: "maks_diskon", label: "Maksimal diskon (khusus persen)", jenis: "number", min: 1, nilai: v && v.maks_diskon },
      { nama: "min_belanja", label: "Minimal belanja (Rp)", jenis: "number", min: 0, nilai: v ? v.min_belanja : 0 },
      { nama: "berlaku_untuk", label: "Berlaku untuk", pilihan: [["semua", "Pesawat & hotel"], ["pesawat", "Pesawat"], ["hotel", "Hotel"]], nilai: v ? v.berlaku_untuk : "semua" },
      { nama: "kuota", label: "Kuota", jenis: "number", min: 0, nilai: v && v.kuota },
      { nama: "berlaku_sampai", label: "Berlaku sampai", jenis: "date", nilai: v && v.berlaku_sampai },
    ], async (nilai) => {
      if (!baru) nilai.kode = v.kode;
      await api(baru ? "/api/admin/vouchers" : `/api/admin/vouchers/${encodeURIComponent(v.kode)}`, { method: baru ? "POST" : "PUT", body: nilai });
      toast(baru ? "Voucher dibuat" : "Voucher diperbarui");
      muat("voucher");
    });
  }

  async function hapus(pesan, url, seksi) {
    if (!(await TK.konfirmasi(pesan, "Ya, hapus"))) return;
    try { await api(url, { method: "DELETE" }); toast("Data dihapus"); }
    catch (e) { toast(e.message, "galat"); }
    muat(seksi);
  }

  // ------------------------------------------------------------- event
  document.addEventListener("click", async (e) => {
    const tambah = e.target.closest("[data-tambah]");
    if (tambah) { return { flight: formPenerbangan, hotel: formHotel, voucher: formVoucher }[tambah.dataset.tambah](); }
    const nav = e.target.closest("aside nav a[data-path]");
    if (nav && SEKSI[nav.dataset.path]) { e.preventDefault(); return buka(nav.dataset.path); }
    const hari = e.target.closest("[data-hari]");
    if (hari) { data.hari = Number(hari.dataset.hari); return muat("dashboard-admin"); }
    const a = e.target.closest("[data-aksi]");
    if (!a) return;
    const id = a.dataset.id;
    switch (a.dataset.aksi) {
      case "edit-flight": return formPenerbangan(data.flights.find((f) => String(f.id) === id));
      case "hapus-flight": return hapus("Hapus penerbangan ini beserta kursinya?", `/api/admin/flights/${id}`, "penerbangan");
      case "edit-hotel": return formHotel(data.hotels.find((h) => String(h.id) === id));
      case "hapus-hotel": return hapus("Hapus hotel ini beserta semua kamarnya?", `/api/admin/hotels/${id}`, "hotel");
      case "tambah-room": return formKamar(id, null);
      case "edit-room": return formKamar(null, data.hotels.flatMap((h) => h.rooms).find((r) => String(r.id) === id));
      case "hapus-room": return hapus("Hapus tipe kamar ini?", `/api/admin/rooms/${id}`, "hotel");
      case "edit-voucher": return formVoucher(data.vouchers.find((v) => v.kode === id));
      case "hapus-voucher": return hapus(`Hapus voucher ${id}?`, `/api/admin/vouchers/${encodeURIComponent(id)}`, "voucher");
      case "batal-pesanan":
        if (!(await TK.konfirmasi(`Batalkan pesanan ${id}? Kursi/kamar dikembalikan.`, "Ya, batalkan"))) return;
        try { await api(`/api/admin/bookings/${encodeURIComponent(id)}/cancel`, { method: "POST" }); toast("Pesanan dibatalkan"); }
        catch (err) { toast(err.message, "galat"); }
        return muat("pesanan");
    }
  });

  $("btnTambah").addEventListener("click", () => {
    const peta = { penerbangan: formPenerbangan, hotel: formHotel, voucher: formVoucher };
    if (peta[seksiAktif]) return peta[seksiAktif]();
    const m = TK.modal("Tambah Entri Baru", `<div class="flex flex-col gap-space-sm">
      <button type="button" data-p="flight" class="text-left p-space-md rounded-xl bg-surface-container font-label-md">✈ Penerbangan</button>
      <button type="button" data-p="hotel" class="text-left p-space-md rounded-xl bg-surface-container font-label-md">🏨 Hotel</button>
      <button type="button" data-p="voucher" class="text-left p-space-md rounded-xl bg-surface-container font-label-md">🏷 Voucher</button></div>`, { lebar: "max-w-sm" });
    m.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-p]"); if (!b) return;
      m.tutup();
      ({ flight: formPenerbangan, hotel: formHotel, voucher: formVoucher })[b.dataset.p]();
    });
  });
  $("filterStatus").addEventListener("change", () => muat("pesanan"));
  $("cariAdmin").addEventListener("input", terapkanCari);
  $("lonceng").addEventListener("click", () => { $("filterStatus").value = "pending"; buka("pesanan"); });
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (SEKSI[h] && h !== seksiAktif) buka(h); });

  document.addEventListener("DOMContentLoaded", async () => {
    $("hariIni").textContent = "Hari Ini: " + tgl(TK.hariIni());
    try { data.airports = (await api("/api/airports")).airports; } catch (e) { toast(e.message, "galat"); }
    buka(location.hash.slice(1));
  });
})();

// Dipasang di halaman dashboard (user dan admin).
// - Memastikan sesi login masih aktif
// - Mengubah tautan "Masuk" menjadi "Keluar" (halaman user)
// - Menambahkan menu "Keluar" di sidebar (halaman admin)

(function () {
  async function keluar(event) {
    event.preventDefault();
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      // abaikan: tetap arahkan ke halaman login
    }
    window.location.href = "/formlogin.html";
  }

  async function pasangTombolKeluar() {
    let user;
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) {
        window.location.href = "/formlogin.html";
        return;
      }
      user = (await res.json()).user;
    } catch (e) {
      return;
    }

    // Halaman user: ubah tautan "Masuk" menjadi "Keluar"
    const masuk = document.querySelector('a[data-path="masuk"]');
    if (masuk) {
      masuk.textContent = "Keluar";
      masuk.title = user.nama;
      masuk.href = "#";
      masuk.addEventListener("click", keluar);
    }

    // Halaman admin: tambah menu "Keluar" di akhir sidebar
    const navAdmin = document.querySelector("aside nav");
    const acuan = navAdmin && navAdmin.querySelector('a[data-path="beranda"]');
    if (acuan) {
      const item = acuan.cloneNode(true);
      item.dataset.path = "keluar";
      item.href = "#";
      item.classList.remove("mt-8");
      item.querySelector("span").textContent = "logout";
      item.lastChild.textContent = "Keluar";
      item.addEventListener("click", keluar);
      navAdmin.appendChild(item);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", pasangTombolKeluar);
  } else {
    pasangTombolKeluar();
  }
})();

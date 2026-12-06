// Toggle tampil/sembunyi password (mendukung halaman admin & user)
function togglePasswordVisibility() {
  const passwordInput =
    document.getElementById("adminPassword") ||
    document.getElementById("passwordInput");
  const toggleIcon =
    document.getElementById("passwordToggleIcon") ||
    document.getElementById("togglePasswordIcon");

  if (!passwordInput || !toggleIcon) return;

  if (passwordInput.type === "password") {
    passwordInput.type = "text";
    toggleIcon.textContent = "visibility_off";
  } else {
    passwordInput.type = "password";
    toggleIcon.textContent = "visibility";
  }
}

// Login untuk halaman Admin (loginadmin.html)
async function handleLogin() {
  const email = document.getElementById("adminEmail").value;
  const password = document.getElementById("adminPassword").value;
  const button = document.getElementById("submitButton");
  const originalContent = button.innerHTML;

  button.innerHTML = `
    <span class="inline-block animate-spin w-4 h-4 border-2 border-on-primary border-t-transparent rounded-full"></span>
    <span>Memverifikasi Otoritas...</span>
  `;
  button.disabled = true;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Login gagal");

    if (data.role !== "admin") {
      throw new Error("Akun ini bukan akun Administrator.");
    }

    button.innerHTML = `
      <span class="material-symbols-outlined">check_circle</span>
      <span>Akses Diterima</span>
    `;
    button.classList.remove("bg-primary-container");
    button.classList.add("bg-tertiary");

    setTimeout(() => {
      window.location.href = "/Admin/Admindashboard.html";
    }, 800);
  } catch (error) {
    alert(error.message);
    button.innerHTML = originalContent;
    button.disabled = false;
  }
}

// Login untuk halaman User (formlogin.html)
async function handleUserLogin() {
  const email = document.getElementById("emailInput").value;
  const password = document.getElementById("passwordInput").value;
  const button = document.getElementById("userSubmitButton");
  const originalContent = button.innerHTML;

  button.innerHTML = `<span>Memproses login...</span>`;
  button.disabled = true;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Login gagal");

    // Redirect otomatis sesuai role dari database
    if (data.role === "admin") {
      window.location.href = "/Admin/Admindashboard.html";
    } else {
      window.location.href = "/User/Userdashboard.html";
    }
  } catch (error) {
    alert(error.message);
    button.innerHTML = originalContent;
    button.disabled = false;
  }
}

// Pendaftaran akun baru (register.html)
async function handleRegister() {
  const nama = document.getElementById("namaInput").value;
  const email = document.getElementById("emailInput").value;
  const password = document.getElementById("passwordInput").value;
  const konfirmasi = document.getElementById("confirmInput").value;
  const button = document.getElementById("registerSubmitButton");

  if (password !== konfirmasi) {
    alert("Konfirmasi password tidak sama.");
    return;
  }

  const originalContent = button.innerHTML;
  button.innerHTML = `<span>Memproses pendaftaran...</span>`;
  button.disabled = true;

  try {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nama, email, password })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Pendaftaran gagal");

    alert("Pendaftaran berhasil. Silakan masuk.");
    window.location.href = "/formlogin.html";
  } catch (error) {
    alert(error.message);
    button.innerHTML = originalContent;
    button.disabled = false;
  }
}
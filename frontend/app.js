/* SiPusta - Frontend (vanilla JS, komunikasi ke backend lewat HTTP/REST + JSON) */
const API = window.API_BASE;
const state = { token: localStorage.getItem("sipusta_token"), user: JSON.parse(localStorage.getItem("sipusta_user") || "null") };
const $app = document.getElementById("app");
const rupiah = n => "Rp" + Number(n).toLocaleString("id-ID");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = iso => iso ? new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-";

/* ---------- HTTP helper ---------- */
async function api(path, method = "GET", body) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(state.token ? { Authorization: "Bearer " + state.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && state.token) { logout(); throw new Error("Sesi berakhir, silakan login lagi"); }
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan");
  return data;
}
function toast(msg, isErr) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.className = "toast" + (isErr ? " err" : ""); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 3000);
}
function logout() {
  state.token = null; state.user = null;
  localStorage.removeItem("sipusta_token"); localStorage.removeItem("sipusta_user");
  location.hash = "#/login";
}

/* ---------- Komponen yang dipakai ulang ---------- */
const Button = (label, cls = "", attrs = "") => `<button class="btn ${cls}" ${attrs}>${label}</button>`;
const Badge = (text, kind) => `<span class="badge ${kind}">${esc(text)}</span>`;
const StatCard = (label, value, cls = "") => `<div class="card stat ${cls}"><div class="label">${label}</div><div class="value">${value}</div></div>`;
const SearchBar = (placeholder, value = "") => `<div class="searchbar"><input id="q" placeholder="${placeholder}" value="${esc(value)}">${Button("Cari", "", 'id="btn-search"')}</div>`;
const Field = (id, label, value = "", type = "text", extra = "") => `<label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" ${extra}>`;
const Empty = text => `<div class="empty">${text}</div>`;
function Modal(title, subtitle, bodyHtml, okLabel = "Simpan") {
  const el = document.createElement("div");
  el.className = "modal-bg";
  el.innerHTML = `<div class="modal"><h2>${title}</h2><p style="margin:0;color:var(--muted)">${subtitle || ""}</p>${bodyHtml}
    <div class="error" id="modal-err"></div>
    <div class="foot">${Button("Batal", "ghost", 'id="m-cancel"')}${Button(okLabel, "", 'id="m-ok"')}</div></div>`;
  document.body.appendChild(el);
  el.querySelector("#m-cancel").onclick = () => el.remove();
  return { el, ok: fn => (el.querySelector("#m-ok").onclick = async () => { try { await fn(); el.remove(); } catch (e) { el.querySelector("#modal-err").textContent = e.message; } }) };
}
const val = (root, id) => root.querySelector("#" + id).value;

/* ---------- Shell (sidebar + konten) ---------- */
function Shell(active, title, subtitle, actionsHtml, contentHtml) {
  const petugas = state.user.role === "petugas";
  const link = (hash, label, icon) => `<a class="nav-link ${active === hash ? "active" : ""}" href="#/${hash}"><span>${icon}</span>${label}</a>`;
  return `<div class="layout">
    <aside class="sidebar">
      <div class="brand">Si<span>Pusta</span></div>
      ${link("dashboard", "Dashboard", "▦")}
      ${link("books", petugas ? "Kelola Buku" : "Cari Buku", "▤")}
      ${petugas ? link("members", "Kelola Anggota", "☺") + link("loans", "Peminjaman", "⇄") + link("overdue", "Laporan Terlambat", "⚑") : ""}
      <div class="spacer"></div>
      <div class="user-box"><strong>${esc(state.user.name)}</strong><small>${esc(state.user.role)}</small>${Button("Keluar", "ghost sm", 'id="btn-logout" style="color:#fff;border-color:#99F6E4"')}</div>
    </aside>
    <main class="main">
      <div class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div><div>${actionsHtml || ""}</div></div>
      ${contentHtml}
    </main></div>`;
}
function mount(html) {
  $app.innerHTML = html;
  const lo = document.getElementById("btn-logout"); if (lo) lo.onclick = logout;
}

/* ---------- Halaman: Login & Register ---------- */
function AuthLayout(title, sub, formHtml, altHtml, hint = "") {
  return `<div class="auth-wrap">
    <section class="auth-hero"><div class="brand">Si<span>Pusta</span></div>
      <p>Kelola buku, anggota, dan peminjaman perpustakaan dalam satu tempat. Stok diperbarui otomatis dan keterlambatan langsung terlihat.</p></section>
    <section class="auth-form"><div class="box"><h1>${title}</h1><p class="sub">${sub}</p>${formHtml}<div class="error" id="err"></div>
      <div class="alt">${altHtml}</div>${hint}</div></section></div>`;
}
function LoginPage() {
  mount(AuthLayout("Masuk", "Silakan masuk untuk melanjutkan.",
    Field("username", "Username", "", "text", 'autocomplete="username"') + Field("password", "Password", "", "password", 'autocomplete="current-password"') +
    `<div style="margin-top:18px">${Button("Masuk", "block", 'id="btn-login"')}</div>`,
    `Belum punya akun? <a href="#/register">Daftar</a>`,
    `<div class="hint"><strong>Akun demo</strong><br>Petugas: petugas / petugas123<br>Anggota: anggota / anggota123</div>`));
  const go = async () => {
    try {
      const r = await api("/auth/login", "POST", { username: val($app, "username"), password: val($app, "password") });
      state.token = r.token; state.user = r.user;
      localStorage.setItem("sipusta_token", r.token); localStorage.setItem("sipusta_user", JSON.stringify(r.user));
      location.hash = "#/dashboard";
    } catch (e) { document.getElementById("err").textContent = e.message; }
  };
  document.getElementById("btn-login").onclick = go;
  document.getElementById("password").addEventListener("keydown", e => e.key === "Enter" && go());
}
function RegisterPage() {
  mount(AuthLayout("Daftar akun", "Buat akun anggota perpustakaan.",
    Field("name", "Nama lengkap") + Field("username", "Username") + Field("password", "Password (min. 6 karakter)", "", "password") +
    `<div style="margin-top:18px">${Button("Daftar", "block", 'id="btn-reg"')}</div>`,
    `Sudah punya akun? <a href="#/login">Masuk</a>`));
  document.getElementById("btn-reg").onclick = async () => {
    try {
      await api("/auth/register", "POST", { name: val($app, "name"), username: val($app, "username"), password: val($app, "password") });
      toast("Registrasi berhasil, silakan masuk"); location.hash = "#/login";
    } catch (e) { document.getElementById("err").textContent = e.message; }
  };
}

/* ---------- Halaman: Dashboard ---------- */
async function DashboardPage() {
  const s = await api("/dashboard");
  const petugas = state.user.role === "petugas";
  const rows = s.recent_loans.map(l => `<tr><td>${esc(l.member_name)}</td><td>${esc(l.book_title)}</td><td>${fmtDate(l.due_date)}</td><td>${statusBadge(l)}</td></tr>`).join("");
  mount(Shell("dashboard", "Dashboard", `Selamat datang, ${esc(state.user.name)}.`, "",
    `<div class="stats">${StatCard("Judul buku", s.total_books, "good")}${StatCard("Total stok", s.total_stock)}${StatCard("Anggota", s.total_members)}${StatCard("Pinjaman aktif", s.active_loans, "warn")}</div>
     ${petugas ? `<div class="card" style="margin-bottom:20px;display:flex;justify-content:space-between;align-items:center">
        <div><strong>${s.overdue_loans} peminjaman terlambat</strong><div style="color:var(--muted);margin-top:4px">Segera hubungi anggota terkait.</div></div>${Button("Lihat laporan", "secondary", 'onclick="location.hash=\'#/overdue\'"')}</div>
      <h3 style="margin-bottom:10px">Peminjaman terbaru</h3>
      <div class="card table-card"><table><tr><th>Anggota</th><th>Buku</th><th>Jatuh tempo</th><th>Status</th></tr>${rows}</table></div>`
       : `<div class="card"><h3>Cari buku</h3><p style="color:var(--muted)">Cek ketersediaan buku di halaman Cari Buku.</p>${Button("Buka Cari Buku", "", 'onclick="location.hash=\'#/books\'"')}</div>`}`));
}
const statusBadge = l => l.status === "terlambat" ? Badge(`Terlambat ${l.late_days} hari`, "bad") : l.status === "dipinjam" ? Badge("Dipinjam", "info") : Badge("Dikembalikan", "ok");

/* ---------- Halaman: Buku (cari + CRUD) ---------- */
async function BooksPage(query = "") {
  const petugas = state.user.role === "petugas";
  const books = await api("/books" + (query ? "?q=" + encodeURIComponent(query) : ""));
  const rows = books.map(b => `<tr><td>${b.id}</td><td><strong>${esc(b.title)}</strong></td><td>${esc(b.author)}</td>
    <td>${b.stock > 0 ? Badge(b.stock + " tersedia", "ok") : Badge("Habis", "bad")}</td>
    ${petugas ? `<td class="actions">${Button("Ubah", "ghost sm", `data-edit="${b.id}"`)}${Button("Hapus", "danger sm", `data-del="${b.id}"`)}</td>` : ""}</tr>`).join("");
  mount(Shell("books", petugas ? "Kelola Buku" : "Cari Buku", "Cari judul atau penulis dan lihat ketersediaan.",
    petugas ? Button("+ Tambah buku", "", 'id="btn-add"') : "",
    SearchBar("Cari judul atau penulis...", query) +
    `<div class="card table-card">${books.length ? `<table><tr><th>ID</th><th>Judul</th><th>Penulis</th><th>Ketersediaan</th>${petugas ? "<th></th>" : ""}</tr>${rows}</table>` : Empty("Buku tidak ditemukan.")}</div>`));
  const doSearch = () => BooksPage(val($app, "q"));
  document.getElementById("btn-search").onclick = doSearch;
  document.getElementById("q").addEventListener("keydown", e => e.key === "Enter" && doSearch());
  if (!petugas) return;
  const form = b => Field("title", "Judul", b?.title) + Field("author", "Penulis", b?.author) + Field("stock", "Stok", b?.stock ?? 1, "number", 'min="0"');
  const payload = m => ({ title: val(m.el, "title"), author: val(m.el, "author"), stock: val(m.el, "stock") });
  document.getElementById("btn-add").onclick = () => { const m = Modal("Tambah buku", "", form()); m.ok(async () => { await api("/books", "POST", payload(m)); toast("Buku ditambahkan"); BooksPage(); }); };
  document.querySelectorAll("[data-edit]").forEach(btn => btn.onclick = () => {
    const b = books.find(x => x.id == btn.dataset.edit); const m = Modal("Ubah buku", "", form(b));
    m.ok(async () => { await api("/books/" + b.id, "PUT", payload(m)); toast("Buku diperbarui"); BooksPage(); });
  });
  document.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
    if (!confirm("Hapus buku ini?")) return;
    try { await api("/books/" + btn.dataset.del, "DELETE"); toast("Buku dihapus"); BooksPage(); } catch (e) { toast(e.message, true); }
  });
}

/* ---------- Halaman: Anggota (CRUD) ---------- */
async function MembersPage() {
  const members = await api("/members");
  const rows = members.map(m => `<tr><td>${m.id}</td><td><strong>${esc(m.name)}</strong></td><td>${esc(m.class_name)}</td><td>${esc(m.phone)}</td>
    <td class="actions">${Button("Ubah", "ghost sm", `data-edit="${m.id}"`)}${Button("Hapus", "danger sm", `data-del="${m.id}"`)}</td></tr>`).join("");
  mount(Shell("members", "Kelola Anggota", "Data anggota perpustakaan.", Button("+ Tambah anggota", "", 'id="btn-add"'),
    `<div class="card table-card">${members.length ? `<table><tr><th>ID</th><th>Nama</th><th>Kelas</th><th>No. HP</th><th></th></tr>${rows}</table>` : Empty("Belum ada anggota.")}</div>`));
  const form = m => Field("name", "Nama lengkap", m?.name) + Field("class_name", "Kelas / instansi", m?.class_name) + Field("phone", "No. HP", m?.phone);
  const payload = m => ({ name: val(m.el, "name"), class_name: val(m.el, "class_name"), phone: val(m.el, "phone") });
  document.getElementById("btn-add").onclick = () => { const m = Modal("Tambah anggota", "", form()); m.ok(async () => { await api("/members", "POST", payload(m)); toast("Anggota ditambahkan"); MembersPage(); }); };
  document.querySelectorAll("[data-edit]").forEach(btn => btn.onclick = () => {
    const x = members.find(v => v.id == btn.dataset.edit); const m = Modal("Ubah anggota", "", form(x));
    m.ok(async () => { await api("/members/" + x.id, "PUT", payload(m)); toast("Anggota diperbarui"); MembersPage(); });
  });
  document.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
    if (!confirm("Hapus anggota ini?")) return;
    try { await api("/members/" + btn.dataset.del, "DELETE"); toast("Anggota dihapus"); MembersPage(); } catch (e) { toast(e.message, true); }
  });
}

/* ---------- Halaman: Peminjaman (pinjam, kembalikan, ubah, hapus) ---------- */
async function LoansPage() {
  const [loans, members, books] = await Promise.all([api("/loans"), api("/members"), api("/books")]);
  const rows = loans.map(l => `<tr><td>${l.id}</td><td>${esc(l.member_name)}</td><td>${esc(l.book_title)}</td><td>${fmtDate(l.loan_date)}</td><td>${fmtDate(l.due_date)}</td>
    <td>${statusBadge(l)}${l.fine ? `<div style="font-size:12px;color:var(--muted);margin-top:3px">Denda ${rupiah(l.fine)}</div>` : ""}</td>
    <td class="actions">${l.status !== "dikembalikan" ? Button("Kembalikan", "secondary sm", `data-ret="${l.id}"`) : ""}${Button("Ubah", "ghost sm", `data-edit="${l.id}"`)}${Button("Hapus", "danger sm", `data-del="${l.id}"`)}</td></tr>`).join("");
  mount(Shell("loans", "Peminjaman", "Catat peminjaman dan pengembalian buku.", Button("+ Pinjam buku", "", 'id="btn-add"'),
    `<div class="card table-card">${loans.length ? `<table><tr><th>ID</th><th>Anggota</th><th>Buku</th><th>Tgl pinjam</th><th>Jatuh tempo</th><th>Status</th><th></th></tr>${rows}</table>` : Empty("Belum ada peminjaman.")}</div>`));
  document.getElementById("btn-add").onclick = () => {
    const opt = (arr, label) => arr.map(x => `<option value="${x.id}">${esc(label(x))}</option>`).join("");
    const m = Modal("Pinjam buku", "Stok otomatis berkurang setelah disimpan.",
      `<label>Anggota</label><select id="member_id">${opt(members, x => x.name)}</select>
       <label>Buku</label><select id="book_id">${opt(books, x => `${x.title} (stok ${x.stock})`)}</select>
       ${Field("days", "Lama pinjam (hari)", 7, "number", 'min="1" max="30"')}`, "Pinjamkan");
    m.ok(async () => { await api("/loans", "POST", { member_id: val(m.el, "member_id"), book_id: val(m.el, "book_id"), days: val(m.el, "days") }); toast("Peminjaman dicatat"); LoansPage(); });
  };
  document.querySelectorAll("[data-ret]").forEach(btn => btn.onclick = async () => {
    try { const r = await api(`/loans/${btn.dataset.ret}/return`, "POST"); toast(r.fine ? `Dikembalikan. Denda ${rupiah(r.fine)}` : "Buku dikembalikan"); LoansPage(); } catch (e) { toast(e.message, true); }
  });
  document.querySelectorAll("[data-edit]").forEach(btn => btn.onclick = () => {
    const l = loans.find(x => x.id == btn.dataset.edit);
    const m = Modal("Ubah jatuh tempo", `${esc(l.member_name)} - ${esc(l.book_title)}`, Field("due_date", "Jatuh tempo baru", l.due_date, "date"));
    m.ok(async () => { await api("/loans/" + l.id, "PUT", { due_date: val(m.el, "due_date") }); toast("Jatuh tempo diperbarui"); LoansPage(); });
  });
  document.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
    if (!confirm("Hapus catatan peminjaman ini?")) return;
    try { await api("/loans/" + btn.dataset.del, "DELETE"); toast("Catatan dihapus"); LoansPage(); } catch (e) { toast(e.message, true); }
  });
}

/* ---------- Halaman: Laporan keterlambatan ---------- */
async function OverduePage() {
  const items = await api("/reports/overdue");
  const total = items.reduce((a, l) => a + l.fine, 0);
  const rows = items.map(l => `<tr><td>${esc(l.member_name)}</td><td>${esc(l.book_title)}</td><td>${fmtDate(l.due_date)}</td><td>${Badge(l.late_days + " hari", "bad")}</td><td><strong>${rupiah(l.fine)}</strong></td></tr>`).join("");
  mount(Shell("overdue", "Laporan Keterlambatan", "Peminjaman yang melewati jatuh tempo.", "",
    `<div class="stats" style="grid-template-columns:repeat(2,1fr);max-width:520px">${StatCard("Peminjaman terlambat", items.length, "warn")}${StatCard("Total denda berjalan", rupiah(total), "bad")}</div>
     <div class="card table-card">${items.length ? `<table><tr><th>Anggota</th><th>Buku</th><th>Jatuh tempo</th><th>Terlambat</th><th>Denda</th></tr>${rows}</table>` : Empty("Tidak ada keterlambatan. 🎉")}</div>`));
}

/* ---------- Router ---------- */
const routes = { login: LoginPage, register: RegisterPage, dashboard: DashboardPage, books: () => BooksPage(), members: MembersPage, loans: LoansPage, overdue: OverduePage };
const petugasOnly = ["members", "loans", "overdue"];
async function router() {
  const page = (location.hash.replace("#/", "") || (state.token ? "dashboard" : "login"));
  if (!["login", "register"].includes(page) && !state.token) return (location.hash = "#/login");
  if (["login", "register"].includes(page) && state.token) return (location.hash = "#/dashboard");
  if (petugasOnly.includes(page) && state.user?.role !== "petugas") return (location.hash = "#/dashboard");
  try { await (routes[page] || DashboardPage)(); } catch (e) { toast(e.message, true); }
}
window.addEventListener("hashchange", router);
router();

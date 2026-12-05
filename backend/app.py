"""SiPusta - Backend REST API (Flask).

Tanpa database: seluruh data disimpan sebagai dict/list (format JSON) di memori.
Data akan kembali ke data awal (seed) setiap kali server di-restart.
"""
import secrets
from datetime import date, timedelta

from flask import Flask, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)

LOAN_DAYS = 7          # lama peminjaman (hari)
FINE_PER_DAY = 1000    # denda keterlambatan per hari (Rupiah)


def d(offset):
    """Tanggal relatif terhadap hari ini (format ISO)."""
    return (date.today() + timedelta(days=offset)).isoformat()


# ----------------------------------------------------------------------------
# DATA (hardcoded, in-memory)
# ----------------------------------------------------------------------------
USERS = {
    "petugas": {"username": "petugas", "name": "Petugas Perpustakaan",
                "role": "petugas", "password": generate_password_hash("petugas123")},
    "anggota": {"username": "anggota", "name": "Anggota Demo",
                "role": "anggota", "password": generate_password_hash("anggota123")},
}
TOKENS = {}  # token -> username

BOOKS = {
    1: {"id": 1, "title": "Laskar Pelangi", "author": "Andrea Hirata", "stock": 3},
    2: {"id": 2, "title": "Bumi Manusia", "author": "Pramoedya Ananta Toer", "stock": 2},
    3: {"id": 3, "title": "Negeri 5 Menara", "author": "Ahmad Fuadi", "stock": 4},
    4: {"id": 4, "title": "Filosofi Teras", "author": "Henry Manampiring", "stock": 0},
    5: {"id": 5, "title": "Pemrograman Python Dasar", "author": "Budi Raharjo", "stock": 5},
}
MEMBERS = {
    1: {"id": 1, "name": "Aulia Rahma", "class_name": "XI IPA 1", "phone": "081234567801"},
    2: {"id": 2, "name": "Bagas Pratama", "class_name": "X IPS 2", "phone": "081234567802"},
    3: {"id": 3, "name": "Citra Lestari", "class_name": "XII IPA 3", "phone": "081234567803"},
}
LOANS = {
    1: {"id": 1, "member_id": 1, "book_id": 1, "loan_date": d(-12), "due_date": d(-5),
        "return_date": None, "fine": 0},
    2: {"id": 2, "member_id": 2, "book_id": 4, "loan_date": d(-3), "due_date": d(4),
        "return_date": None, "fine": 0},
    3: {"id": 3, "member_id": 3, "book_id": 2, "loan_date": d(-20), "due_date": d(-13),
        "return_date": d(-10), "fine": 3000},
}
_next = {"book": 6, "member": 4, "loan": 4}


# ----------------------------------------------------------------------------
# UTIL
# ----------------------------------------------------------------------------
@app.after_request
def add_cors(resp):
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    return resp


@app.route("/api/<path:_any>", methods=["OPTIONS"])
def options(_any):
    return ("", 204)


def err(msg, code=400):
    return jsonify({"error": msg}), code


def current_user():
    auth = request.headers.get("Authorization", "")
    token = auth.replace("Bearer ", "", 1).strip()
    username = TOKENS.get(token)
    return USERS.get(username) if username else None


def require_petugas():
    """Kembalikan (user, None) jika petugas, atau (None, response_error)."""
    user = current_user()
    if not user:
        return None, err("Belum login", 401)
    if user["role"] != "petugas":
        return None, err("Hanya petugas yang boleh melakukan ini", 403)
    return user, None


def loan_view(loan):
    """Perkaya data loan dengan nama anggota, judul buku, status, dan denda berjalan."""
    member = MEMBERS.get(loan["member_id"])
    book = BOOKS.get(loan["book_id"])
    today = date.today()
    due = date.fromisoformat(loan["due_date"])
    if loan["return_date"]:
        status, late_days, fine = "dikembalikan", 0, loan["fine"]
    elif today > due:
        late_days = (today - due).days
        status, fine = "terlambat", late_days * FINE_PER_DAY
    else:
        status, late_days, fine = "dipinjam", 0, 0
    return {**loan,
            "member_name": member["name"] if member else "(dihapus)",
            "book_title": book["title"] if book else "(dihapus)",
            "status": status, "late_days": late_days, "fine": fine}


def next_id(kind):
    v = _next[kind]
    _next[kind] += 1
    return v


# ----------------------------------------------------------------------------
# AUTH
# ----------------------------------------------------------------------------
@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "app": "SiPusta"})


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip().lower()
    name = (data.get("name") or "").strip()
    password = data.get("password") or ""
    if not username or not name or len(password) < 6:
        return err("Nama, username, dan password (min. 6 karakter) wajib diisi")
    if username in USERS:
        return err("Username sudah dipakai", 409)
    # Pendaftaran publik selalu menjadi 'anggota'; 'petugas' hanya dari data awal.
    USERS[username] = {"username": username, "name": name, "role": "anggota",
                       "password": generate_password_hash(password)}
    return jsonify({"message": "Registrasi berhasil", "username": username}), 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    user = USERS.get((data.get("username") or "").strip().lower())
    if not user or not check_password_hash(user["password"], data.get("password") or ""):
        return err("Username atau password salah", 401)
    token = secrets.token_hex(16)
    TOKENS[token] = user["username"]
    return jsonify({"token": token, "user": {k: user[k] for k in ("username", "name", "role")}})


@app.get("/api/auth/me")
def me():
    user = current_user()
    if not user:
        return err("Belum login", 401)
    return jsonify({k: user[k] for k in ("username", "name", "role")})


# ----------------------------------------------------------------------------
# BOOKS  (GET + pencarian terbuka; tulis hanya petugas)
# ----------------------------------------------------------------------------
@app.get("/api/books")
def list_books():
    q = (request.args.get("q") or "").strip().lower()
    items = [b for b in BOOKS.values()
             if not q or q in b["title"].lower() or q in b["author"].lower()]
    return jsonify(sorted(items, key=lambda b: b["id"]))


@app.get("/api/books/<int:bid>")
def get_book(bid):
    return jsonify(BOOKS[bid]) if bid in BOOKS else err("Buku tidak ditemukan", 404)


def _valid_book(data):
    title = (data.get("title") or "").strip()
    author = (data.get("author") or "").strip()
    try:
        stock = int(data.get("stock"))
    except (TypeError, ValueError):
        return None, "Stok harus berupa angka"
    if not title or not author or stock < 0:
        return None, "Judul, penulis wajib diisi dan stok tidak boleh negatif"
    return {"title": title, "author": author, "stock": stock}, None


@app.post("/api/books")
def create_book():
    _, e = require_petugas()
    if e:
        return e
    clean, msg = _valid_book(request.get_json(silent=True) or {})
    if msg:
        return err(msg)
    bid = next_id("book")
    BOOKS[bid] = {"id": bid, **clean}
    return jsonify(BOOKS[bid]), 201


@app.put("/api/books/<int:bid>")
def update_book(bid):
    _, e = require_petugas()
    if e:
        return e
    if bid not in BOOKS:
        return err("Buku tidak ditemukan", 404)
    clean, msg = _valid_book(request.get_json(silent=True) or {})
    if msg:
        return err(msg)
    BOOKS[bid].update(clean)
    return jsonify(BOOKS[bid])


@app.delete("/api/books/<int:bid>")
def delete_book(bid):
    _, e = require_petugas()
    if e:
        return e
    if bid not in BOOKS:
        return err("Buku tidak ditemukan", 404)
    if any(l["book_id"] == bid and not l["return_date"] for l in LOANS.values()):
        return err("Buku masih dipinjam, tidak bisa dihapus", 409)
    del BOOKS[bid]
    return jsonify({"message": "Buku dihapus"})


# ----------------------------------------------------------------------------
# MEMBERS
# ----------------------------------------------------------------------------
@app.get("/api/members")
def list_members():
    _, e = require_petugas()
    if e:
        return e
    return jsonify(sorted(MEMBERS.values(), key=lambda m: m["id"]))


def _valid_member(data):
    name = (data.get("name") or "").strip()
    class_name = (data.get("class_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    if not name:
        return None, "Nama anggota wajib diisi"
    return {"name": name, "class_name": class_name, "phone": phone}, None


@app.post("/api/members")
def create_member():
    _, e = require_petugas()
    if e:
        return e
    clean, msg = _valid_member(request.get_json(silent=True) or {})
    if msg:
        return err(msg)
    mid = next_id("member")
    MEMBERS[mid] = {"id": mid, **clean}
    return jsonify(MEMBERS[mid]), 201


@app.put("/api/members/<int:mid>")
def update_member(mid):
    _, e = require_petugas()
    if e:
        return e
    if mid not in MEMBERS:
        return err("Anggota tidak ditemukan", 404)
    clean, msg = _valid_member(request.get_json(silent=True) or {})
    if msg:
        return err(msg)
    MEMBERS[mid].update(clean)
    return jsonify(MEMBERS[mid])


@app.delete("/api/members/<int:mid>")
def delete_member(mid):
    _, e = require_petugas()
    if e:
        return e
    if mid not in MEMBERS:
        return err("Anggota tidak ditemukan", 404)
    if any(l["member_id"] == mid and not l["return_date"] for l in LOANS.values()):
        return err("Anggota masih punya pinjaman aktif", 409)
    del MEMBERS[mid]
    return jsonify({"message": "Anggota dihapus"})


# ----------------------------------------------------------------------------
# LOANS
# ----------------------------------------------------------------------------
@app.get("/api/loans")
def list_loans():
    _, e = require_petugas()
    if e:
        return e
    return jsonify([loan_view(l) for l in sorted(LOANS.values(), key=lambda x: -x["id"])])


@app.get("/api/loans/<int:lid>")
def get_loan(lid):
    _, e = require_petugas()
    if e:
        return e
    return jsonify(loan_view(LOANS[lid])) if lid in LOANS else err("Peminjaman tidak ditemukan", 404)


@app.post("/api/loans")
def create_loan():
    """Pinjam buku: cek anggota & ketersediaan, kurangi stok, buat catatan peminjaman."""
    _, e = require_petugas()
    if e:
        return e
    data = request.get_json(silent=True) or {}
    try:
        member_id, book_id = int(data.get("member_id")), int(data.get("book_id"))
        days = int(data.get("days") or LOAN_DAYS)
    except (TypeError, ValueError):
        return err("member_id, book_id, dan days harus berupa angka")
    if member_id not in MEMBERS:
        return err("Anggota tidak ditemukan", 404)
    if book_id not in BOOKS:
        return err("Buku tidak ditemukan", 404)
    if days < 1 or days > 30:
        return err("Lama pinjam harus 1-30 hari")
    if BOOKS[book_id]["stock"] < 1:
        return err("Stok buku habis", 409)
    BOOKS[book_id]["stock"] -= 1
    lid = next_id("loan")
    LOANS[lid] = {"id": lid, "member_id": member_id, "book_id": book_id,
                  "loan_date": date.today().isoformat(),
                  "due_date": d(days), "return_date": None, "fine": 0}
    return jsonify(loan_view(LOANS[lid])), 201


@app.put("/api/loans/<int:lid>")
def update_loan(lid):
    """Ubah tanggal jatuh tempo (perpanjangan)."""
    _, e = require_petugas()
    if e:
        return e
    if lid not in LOANS:
        return err("Peminjaman tidak ditemukan", 404)
    data = request.get_json(silent=True) or {}
    try:
        due = date.fromisoformat(data.get("due_date"))
    except (TypeError, ValueError):
        return err("due_date harus berformat YYYY-MM-DD")
    if due < date.fromisoformat(LOANS[lid]["loan_date"]):
        return err("Jatuh tempo tidak boleh sebelum tanggal pinjam")
    LOANS[lid]["due_date"] = due.isoformat()
    return jsonify(loan_view(LOANS[lid]))


@app.delete("/api/loans/<int:lid>")
def delete_loan(lid):
    _, e = require_petugas()
    if e:
        return e
    loan = LOANS.get(lid)
    if not loan:
        return err("Peminjaman tidak ditemukan", 404)
    if not loan["return_date"] and loan["book_id"] in BOOKS:
        BOOKS[loan["book_id"]]["stock"] += 1   # buku belum kembali -> stok dipulihkan
    del LOANS[lid]
    return jsonify({"message": "Catatan peminjaman dihapus"})


@app.post("/api/loans/<int:lid>/return")
def return_loan(lid):
    """Kembalikan buku: isi tanggal kembali, tambah stok, hitung denda."""
    _, e = require_petugas()
    if e:
        return e
    loan = LOANS.get(lid)
    if not loan:
        return err("Peminjaman tidak ditemukan", 404)
    if loan["return_date"]:
        return err("Buku sudah dikembalikan", 409)
    today = date.today()
    late = max(0, (today - date.fromisoformat(loan["due_date"])).days)
    loan["return_date"] = today.isoformat()
    loan["fine"] = late * FINE_PER_DAY
    if loan["book_id"] in BOOKS:
        BOOKS[loan["book_id"]]["stock"] += 1
    return jsonify(loan_view(loan))


# ----------------------------------------------------------------------------
# LAPORAN & DASHBOARD
# ----------------------------------------------------------------------------
@app.get("/api/reports/overdue")
def overdue_report():
    _, e = require_petugas()
    if e:
        return e
    items = [v for v in (loan_view(l) for l in LOANS.values()) if v["status"] == "terlambat"]
    return jsonify(sorted(items, key=lambda v: -v["late_days"]))


@app.get("/api/dashboard")
def dashboard():
    user = current_user()
    if not user:
        return err("Belum login", 401)
    views = [loan_view(l) for l in LOANS.values()]
    return jsonify({
        "total_books": len(BOOKS),
        "total_stock": sum(b["stock"] for b in BOOKS.values()),
        "total_members": len(MEMBERS),
        "active_loans": sum(1 for v in views if v["status"] in ("dipinjam", "terlambat")),
        "overdue_loans": sum(1 for v in views if v["status"] == "terlambat"),
        "recent_loans": (sorted(views, key=lambda v: -v["id"])[:5]
                         if user["role"] == "petugas" else []),
    })


if __name__ == "__main__":
    # host 0.0.0.0 agar bisa diakses dari luar EC2 (buka port 5000 di Security Group)
    app.run(host="0.0.0.0", port=5000)

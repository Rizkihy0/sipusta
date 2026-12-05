#!/usr/bin/env bash
# deploy.sh - memasang SiPusta di EC2 Ubuntu 24.04 (jalankan dari folder repo)
# Cara pakai:  sudo bash deploy/deploy.sh
set -euo pipefail

APP_DIR=/opt/sipusta
WEB_DIR=/var/www/sipusta

apt-get update -y
apt-get install -y nginx python3-venv

# --- Backend (Flask + Gunicorn) ---
mkdir -p "$APP_DIR"
cp -r backend/* "$APP_DIR"/
python3 -m venv "$APP_DIR/venv"
"$APP_DIR/venv/bin/pip" install -r "$APP_DIR/requirements.txt"

cat > /etc/systemd/system/sipusta.service <<UNIT
[Unit]
Description=SiPusta backend (Flask + Gunicorn)
After=network.target

[Service]
WorkingDirectory=$APP_DIR
# 1 worker: data disimpan di memori proses, jadi worker harus satu
ExecStart=$APP_DIR/venv/bin/gunicorn --workers 1 --bind 127.0.0.1:5000 app:app
Restart=always

[Install]
WantedBy=multi-user.target
UNIT

# --- Frontend (file statis disajikan Nginx) ---
mkdir -p "$WEB_DIR"
cp -r frontend/* "$WEB_DIR"/
echo 'window.API_BASE = "/api";' > "$WEB_DIR/config.js"   # request /api diteruskan Nginx ke backend

cat > /etc/nginx/sites-available/sipusta <<NGINX
server {
    listen 80 default_server;
    root $WEB_DIR;
    index index.html;
    location / { try_files \$uri \$uri/ /index.html; }
    location /api/ { proxy_pass http://127.0.0.1:5000; proxy_set_header Host \$host; }
}
NGINX
ln -sf /etc/nginx/sites-available/sipusta /etc/nginx/sites-enabled/sipusta
rm -f /etc/nginx/sites-enabled/default

systemctl daemon-reload
systemctl enable --now sipusta
systemctl restart nginx
echo "Selesai. Buka http://<IP-PUBLIK-EC2>/"

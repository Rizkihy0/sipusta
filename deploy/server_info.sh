#!/usr/bin/env bash
# server_info.sh - skrip sederhana untuk mengecek kondisi server EC2 (Linux)
# Cara pakai:  chmod +x server_info.sh && ./server_info.sh
# Hasil juga disimpan ke server_info.log

LOG="$HOME/server_info.log"

{
  echo "=============================================="
  echo " LAPORAN SERVER  -  $(date '+%Y-%m-%d %H:%M:%S')"
  echo "=============================================="
  echo "Hostname      : $(hostname)"
  echo "OS            : $(grep PRETTY_NAME /etc/os-release | cut -d= -f2 | tr -d '\"')"
  echo "Kernel        : $(uname -r)"
  echo "Uptime        : $(uptime -p)"
  echo "CPU (vCPU)    : $(nproc)"
  echo "Memori        : $(free -h | awk '/^Mem:/ {print $3 " terpakai dari " $2}')"
  echo "Disk (/)      : $(df -h / | awk 'NR==2 {print $3 " terpakai dari " $2 " (" $5 ")"}')"
  echo "IP privat     : $(hostname -I | awk '{print $1}')"
  echo "Load average  : $(cut -d' ' -f1-3 /proc/loadavg)"
  echo
  echo "--- Status layanan SiPusta ---"
  for svc in nginx sipusta; do
    if systemctl is-active --quiet "$svc" 2>/dev/null; then
      echo "$svc : BERJALAN"
    else
      echo "$svc : TIDAK BERJALAN"
    fi
  done
  echo
  echo "--- Cek endpoint backend ---"
  if curl -s --max-time 3 http://127.0.0.1:5000/api/health >/dev/null; then
    echo "GET /api/health : OK"
  else
    echo "GET /api/health : GAGAL"
  fi
} | tee "$LOG"

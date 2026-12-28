# MeowAlarm — Aplikasi Alarm Custom Pixel Kucing (Android APK)

Aplikasi alarm bangun tidur untuk HP Android (dibungkus Capacitor APK + native Android `AlarmManager.setAlarmClock()` & `ForegroundService`) menggunakan 7 ras kucing pixel dan 18 aksesoris pixel dari workspace.

## Fitur Utama
- **Semua 6 Suara Pixel-Kucing Built-in (`res/raw/`):**
  1. `alarm_01_sunrise_chip.wav` — Chiptune Sunrise Meow (8-Bit Ceria)
  2. `alarm_02_cozy_musicbox.wav` — Kotak Musik Mochi (Lembut & Cozy)
  3. `alarm_03_pixel_arcade.wav` — Pixel Arcade Rush (Upbeat 16-Bit)
  4. `alarm_04_boss_alarm.wav` — Bos Kucing Galak (Anti-Kebablasan)
  5. `alarm_05_kyoto_chime.wav` — Pagi Kyoto Furin (Pentatonik Estetik)
  6. `alarm_06_midnight_lofi.wav` — Midnight Lo-Fi Meow (Chill Synth)
- **Audio Custom dari HP:** Pilih file MP3/WAV/OGG/M4A dari penyimpanan HP (otomatis disalin ke penyimpanan internal APK agar selalu siap bunyi).
- **7 Ras Kucing Pixel + 18 Aksesoris + 4 Tema HP:** Ginger Tabby, Tuxedo, Calico, Midnight, Sakura Mochi, Matcha Latte, Siamese; tema Cozy Cream, Midnight Nightstand, Sakura Pink, Kyoto Matcha; plus Mode Jam Meja (Nightstand).
- **4 Misi Matikan Alarm:** Stop Biasa, Elus Kucing 5x, Tangkap 5 Ikan Pixel, dan Hitung Cepat.
- **Native Android Alarm Engine:** Menggunakan `AlarmManager.setAlarmClock()`, `AudioAttributes.USAGE_ALARM` (tetap bunyi meski HP senyap), fade-in volume, getar berirama, `BOOT_COMPLETED` auto-reschedule, dan Full-Screen Lock Screen.

## Cara Preview di Browser Lokal
```bash
npm run serve
```
Buka `http://localhost:4175`.

## Cara Build APK Otomatis (GitHub Actions)
1. Push folder `meow-alarm/` ke repository GitHub baru (branch `main`).
2. Workflow `.github/workflows/build-apk.yml` akan otomatis berjalan di GitHub Actions (`ubuntu-latest` + Java 21 + Node 20).
3. Unduh `MeowAlarm.apk` dari tab **Actions → Artifacts** atau **Releases (v1.0.0)** lalu install langsung di HP Android!

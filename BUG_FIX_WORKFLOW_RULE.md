# Aturan Workflow Perbaikan Bug & Action Item (TutuCode)

Aturan ini **wajib** diikuti setiap kali memperbaiki tiket lewat tombol **Perbaiki** di panel **Bug Trace**:

1. **Gunakan Project Tersimpan**:
   - Selalu referensikan `project_id` dan nama project yang sedang aktif/tersimpan di Bug Trace.
   - Jika diminta cek MCP `bug-trace`, langsung query menggunakan `project_id` tersebut.
2. **Status Update ke `on_progress` (Dilarang `ready_test`)**:
   - Saat mulai atau selesai melakukan perbaikan dari tombol **Perbaiki**, **JANGAN** langsung mengubah status tiket ke `ready_test` atau `done`.
   - Ubah status tiket ke **`on_progress`** terlebih dahulu.
3. **Wajib Sertakan Penjelasan Perbaikan**:
   - Setiap update status ke `on_progress` (atau catatan resolusi) wajib menyertakan penjelasan singkat:
     - Akar masalah yang ditemukan
     - File / fungsi yang diubah
     - Cara verifikasi / hasil test.
4. **Verifikasi Sebelum Lapor**:
   - Pastikan build / test terkait lolos sebelum melaporkan hasil perbaikan ke user.

# Siaran lagu tab Offline (Android) ke room

Lagu hasil Pindai Musik diputar oleh plugin native `LocalMusic`, jadi web tidak punya byte filenya.
Supaya bisa disiarkan ke room, plugin punya method `readChunk` (ditulis di `patch-android.py` repo APK):

    LocalMusic.readChunk({ id, offset, length }) -> { data: <base64>, size: <total byte>, mime }

- `id` = id antrean hasil `scan()` (nomor urut 1, 2, 3 ...), BUKAN `_ID` MediaStore. Plugin mencari file lewat `LIB.get(id).uri`,
  jadi lagu di kartu SD juga terbaca.
- `ln-offline-stream.js` membaca blok 108 KB per panggilan, lalu memotongnya jadi potongan 10,8 KB.
- Potongan dikirim sebagai TEKS base64 karena koneksi room memakai `serialization: 'json'` (data biner tidak bisa lewat).
- Menyiarkan hanya dari APK Android. Menerima bisa dari web dan Android. Batas file 40 MB.

#!/usr/bin/env python3
"""LNMusic — build web untuk Vercel (versi web dari optimasi APK).

Alur:  salin situs -> .build/project/www
       optimize-web.py  : Tailwind (build statis), Lucide, PeerJS, font, supabase -> file lokal
       patch-perf.py    : tunda 10 skrip game, kurangi blur mahal
       minify-www.py    : minify JS/CSS (esbuild, nama variabel tidak diubah)
       -> dist/         : folder yang disajikan Vercel (api/ tetap di root)

STABIL: kalau langkah mana pun gagal, langkah itu dilewati. Kalau seluruh build gagal, dist/ diisi
salinan mentah situs (sama seperti sebelum ada build) — deploy TIDAK PERNAH gagal gara-gara optimasi.
"""
import os, pathlib, re, shutil, subprocess, sys, traceback

ROOT = pathlib.Path(__file__).resolve().parent.parent
B = ROOT / "build"
WORK = ROOT / ".build"
PROJECT = WORK / "project"
WWW = PROJECT / "www"
DIST = ROOT / "dist"

# bukan bagian situs yang disajikan
EXCLUDE = {"api", "middleware.js", "node_modules", "dist", ".build", ".git", ".github", "build", "package.json",
           "package-lock.json", "vercel.json", "NATIVE-READCHUNK.md", ".vercel"}


def log(m): print("build-web: " + m, flush=True)


def copy_site(dst):
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    n = 0
    for p in ROOT.iterdir():
        if p.name in EXCLUDE or p.name.endswith(".md"):
            continue
        if p.is_dir():
            shutil.copytree(p, dst / p.name)
        else:
            shutil.copy2(p, dst / p.name)
        n += 1
    log("%d item disalin ke %s" % (n, dst.relative_to(ROOT)))


def step(name, cmd, timeout=900):
    """Jalankan satu langkah; gagal = dilewati (log saja)."""
    log("== " + name)
    try:
        r = subprocess.run(cmd, cwd=str(ROOT), timeout=timeout)
        if r.returncode != 0:
            log("PERINGATAN: %s keluar dengan kode %d (dilewati)" % (name, r.returncode))
            return False
        return True
    except Exception as e:  # noqa: BLE001
        log("PERINGATAN: %s gagal (%s)" % (name, e))
        return False


def snapshot(src, dst):
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst)


def esbuild_path():
    """Pasang esbuild ke folder sementara; kembalikan path binernya atau None."""
    pre = shutil.which("esbuild")
    if pre:
        return pre
    try:
        tmp = WORK / "esb"
        tmp.mkdir(parents=True, exist_ok=True)
        subprocess.run(["npm", "install", "--no-save", "--no-audit", "--no-fund", "--silent",
                        "--prefix", str(tmp), "esbuild@0.24.0"], check=True, timeout=300)
        p = tmp / "node_modules" / ".bin" / "esbuild"
        return str(p) if p.exists() else None
    except Exception as e:  # noqa: BLE001
        log("PERINGATAN: esbuild gagal dipasang, minify dilewati (%s)" % e)
        return None


def drop_preconnect(www):
    """Buang <link rel=preconnect> ke host yang sudah diganti file lokal (hemat koneksi di HP)."""
    idx = www / "index.html"
    h = idx.read_text(encoding="utf-8")
    o = h
    pairs = [("tailwind.css", "cdn.tailwindcss.com"), ("vendor/lucide.min.js", "unpkg.com"),
             ("vendor/peerjs.min.js", "cdn.jsdelivr.net")]
    for f, host in pairs:
        if (www / f).exists() and ("src=\"https://" + host) not in h:
            h = re.sub(r'[ \t]*<link[^>]*rel="preconnect"[^>]*href="https://%s"[^>]*>\s*?\n' % re.escape(host), "", h)
    if h != o:
        idx.write_text(h, encoding="utf-8")
        log("preconnect CDN yang tak terpakai dibuang")


def patch_sw(www):
    """Tambahkan aset lokal hasil optimasi ke precache service worker (supaya offline tetap rapi)."""
    sw = www / "sw.js"
    if not sw.exists():
        return
    extra = []
    for rel in ["tailwind.css", "fonts.css", "vendor/lucide.min.js", "vendor/peerjs.min.js"]:
        if (www / rel).exists():
            extra.append("/" + rel)
    if (www / "fonts").is_dir():
        extra += ["/fonts/" + f.name for f in sorted((www / "fonts").glob("*.woff2"))]
    if not extra:
        return
    s = sw.read_text(encoding="utf-8")
    k = s.find("const SHELL = [")
    if k < 0:
        log("PERINGATAN: 'const SHELL = [' tidak ditemukan di sw.js, precache aset lokal dilewati")
        return
    k += len("const SHELL = [")
    s = s[:k] + "\n  " + ",\n  ".join("'%s'" % e for e in extra) + "," + s[k:]
    sw.write_text(s, encoding="utf-8")
    log("sw.js: %d aset lokal ditambahkan ke precache" % len(extra))


def optimized():
    copy_site(WWW)
    good = WWW.parent / "www.good"
    snapshot(WWW, good)

    offline = os.environ.get("LN_BUILD_OFFLINE") == "1"   # tes lokal tanpa internet: lewati npm

    # 1) CDN -> lokal. Tanpa --strict: kalau npm gagal, CDN tetap dipakai.
    if offline:
        log("LN_BUILD_OFFLINE=1: optimize-web hanya patch HTML (tanpa npm)")
    else:
        step("optimize-web", [sys.executable, str(B / "optimize-web.py"), str(WWW)])
        drop_preconnect(WWW)

    # 2) tunda game + kurangi blur. Skrip ini membaca <folder>/www/index.html
    if not step("patch-perf", [sys.executable, str(B / "patch-perf.py"), str(PROJECT)]):
        pass

    # 3) minify (esbuild)
    esb = None if offline else esbuild_path()
    if esb:
        step("minify-www", [sys.executable, str(B / "minify-www.py"), str(PROJECT), esb])

    # sanity: halaman utama harus masih utuh
    idx = WWW / "index.html"
    html = idx.read_text(encoding="utf-8") if idx.exists() else ""
    if len(html) < 200_000 or "</html>" not in html.lower() or not (WWW / "ln-core.js").exists():
        raise RuntimeError("hasil optimasi tampak rusak (index.html %d byte)" % len(html))

    patch_sw(WWW)
    shutil.rmtree(good, ignore_errors=True)


def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    ok = False
    try:
        optimized()
        shutil.copytree(WWW, DIST)
        ok = True
        log("SELESAI: hasil optimasi ada di dist/")
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        log("optimasi gagal total -> memakai salinan mentah (tanpa optimasi)")
    if not ok:
        copy_site(DIST)
    shutil.rmtree(WORK, ignore_errors=True)
    if not (DIST / "index.html").exists():
        log("ERROR: dist/index.html tidak ada")
        sys.exit(1)


if __name__ == "__main__":
    main()

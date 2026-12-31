"""
In-place KTX2 (KHR_texture_basisu) encoder for web-walkthrough GLB files.
Preserves 100% of geometry, Draco buffers, accessors, nodes, and material
parameters untouched — only transcodes embedded images to GPU-compressed KTX2.

Usage:
  python3 web-walkthrough/scripts/encode_ktx2.py campus-core.glb outskirts241.glb ...
"""
import concurrent.futures
import io
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

PUBLIC_DIR = Path(__file__).resolve().parents[1] / "public"
BACKUP_DIR = Path(__file__).resolve().parents[3] / "suihua_archive" / "pre_ktx2"


def classify_images(doc):
    """Return dict: img_index -> 'normal' | 'linear' | 'srgb'."""
    tex_to_img = {}
    for ti, tex in enumerate(doc.get("textures", [])):
        src = tex.get("source")
        if src is None:
            exts = tex.get("extensions", {})
            src = (exts.get("KHR_texture_basisu") or exts.get("EXT_texture_webp") or {}).get("source")
        if src is not None:
            tex_to_img[ti] = src

    roles = {}
    for mat in doc.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness", {})
        for key in ("baseColorTexture",):
            t = pbr.get(key)
            if t and t.get("index") in tex_to_img:
                roles[tex_to_img[t["index"]]] = "srgb"
        t_em = mat.get("emissiveTexture")
        if t_em and t_em.get("index") in tex_to_img:
            roles[tex_to_img[t_em["index"]]] = "srgb"
        t_mr = pbr.get("metallicRoughnessTexture")
        if t_mr and t_mr.get("index") in tex_to_img:
            roles.setdefault(tex_to_img[t_mr["index"]], "linear")
        t_occ = mat.get("occlusionTexture")
        if t_occ and t_occ.get("index") in tex_to_img:
            roles.setdefault(tex_to_img[t_occ["index"]], "linear")
        t_nor = mat.get("normalTexture")
        if t_nor and t_nor.get("index") in tex_to_img:
            roles[tex_to_img[t_nor["index"]]] = "normal"

    # Fallback by image name
    for idx, im in enumerate(doc.get("images", [])):
        if idx in roles:
            continue
        n = im.get("name", "").lower()
        if any(k in n for k in ("nor", "normal", "nrm", "bump")):
            roles[idx] = "normal"
        elif any(k in n for k in ("rough", "rgh", "metal", "arm", "orm")):
            roles[idx] = "linear"
        else:
            roles[idx] = "srgb"
    return roles


def encode_one_image(args):
    idx, raw_bytes, mime, role, tmp_dir = args
    if mime == "image/ktx2":
        return idx, raw_bytes, True

    in_path = os.path.join(tmp_dir, f"img_{idx}.png")
    out_path = os.path.join(tmp_dir, f"img_{idx}.ktx2")

    pil = Image.open(io.BytesIO(raw_bytes))
    # WebGL2 block-compressed textures (BCn/ASTC/ETC2) with mipmaps require dimensions to be multiples of 4.
    w, h = pil.size
    nw, nh = ((w + 3) // 4) * 4, ((h + 3) // 4) * 4
    if (nw, nh) != (w, h):
        pil = pil.resize((nw, nh), Image.Resampling.LANCZOS)
    has_alpha = pil.mode in ("RGBA", "LA") and pil.getextrema()[-1][0] < 255
    if has_alpha:
        pil.convert("RGBA").save(in_path, format="PNG")
    else:
        pil.convert("RGB").save(in_path, format="PNG")

    if role == "normal":
        cmd = ["basisu", "-ktx2", "-uastc", "-normal_map", "-mipmap", "-output_file", out_path, in_path]
    elif role == "linear":
        cmd = ["basisu", "-ktx2", "-linear", "-mipmap", "-q", "160", "-output_file", out_path, in_path]
    else:
        # sRGB color: high-quality ETC1S (or UASTC for alpha cutouts like leaves/petals)
        if has_alpha:
            cmd = ["basisu", "-ktx2", "-uastc", "-srgb", "-mipmap", "-output_file", out_path, in_path]
        else:
            cmd = ["basisu", "-ktx2", "-srgb", "-mipmap", "-q", "185", "-output_file", out_path, in_path]

    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not os.path.exists(out_path):
        raise RuntimeError(f"basisu failed on img {idx} ({role}): {res.stderr[:300]}")
    with open(out_path, "rb") as f:
        return idx, f.read(), False


def encode_glb(glb_path: Path):
    if not glb_path.exists():
        print(f"[KTX2] Skip missing: {glb_path.name}")
        return

    raw_glb = glb_path.read_bytes()
    size, kind = struct.unpack_from("<I4s", raw_glb, 12)
    assert kind == b"JSON" and raw_glb[24 + size : 28 + size] == b"BIN\0"
    doc = json.loads(raw_glb[20 : 20 + size])
    images = doc.get("images", [])
    if not images:
        print(f"[KTX2] {glb_path.name}: no images, skipped.")
        return

    # Backup original once
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    bak = BACKUP_DIR / glb_path.name
    if not bak.exists() and not any(im.get("mimeType") == "image/ktx2" for im in images):
        shutil.copy2(glb_path, bak)

    bvs = doc["bufferViews"]
    roles = classify_images(doc)
    img_bv_to_idx = {im["bufferView"]: i for i, im in enumerate(images) if "bufferView" in im}

    with tempfile.TemporaryDirectory() as tmp_dir:
        tasks = []
        for idx, im in enumerate(images):
            if "bufferView" not in im:
                continue
            bv = bvs[im["bufferView"]]
            start = 28 + size + bv.get("byteOffset", 0)
            raw = raw_glb[start : start + bv["byteLength"]]
            tasks.append((idx, raw, im.get("mimeType", ""), roles[idx], tmp_dir))

        encoded = {}
        workers = max(2, min(10, os.cpu_count() or 4))
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            for idx, ktx_bytes, already in ex.map(encode_one_image, tasks):
                encoded[idx] = ktx_bytes

    # Rebuild BIN buffer preserving all non-image bufferViews byte-for-byte
    binary = bytearray()
    for bv_idx, bv in enumerate(bvs):
        if bv_idx in img_bv_to_idx:
            data = encoded[img_bv_to_idx[bv_idx]]
            images[img_bv_to_idx[bv_idx]]["mimeType"] = "image/ktx2"
        else:
            start = 28 + size + bv.get("byteOffset", 0)
            data = raw_glb[start : start + bv["byteLength"]]
        binary.extend(bytes(-len(binary) % 4))
        bv["byteOffset"] = len(binary)
        bv["byteLength"] = len(data)
        binary.extend(data)

    # Update textures to use KHR_texture_basisu (also migrating EXT_texture_webp)
    for tex in doc.get("textures", []):
        src = tex.pop("source", None)
        exts = tex.get("extensions", {})
        if src is None and "EXT_texture_webp" in exts:
            src = exts.pop("EXT_texture_webp").get("source")
        if src is None and "KHR_texture_basisu" in exts:
            src = exts["KHR_texture_basisu"].get("source")
        if src is not None:
            tex.setdefault("extensions", {})["KHR_texture_basisu"] = {"source": src}

    for ext_key in ("extensionsUsed", "extensionsRequired"):
        exts = doc.setdefault(ext_key, [])
        if "EXT_texture_webp" in exts:
            exts.remove("EXT_texture_webp")
        if "KHR_texture_basisu" not in exts:
            exts.append("KHR_texture_basisu")

    doc["buffers"][0]["byteLength"] = len(binary)
    binary.extend(bytes(-len(binary) % 4))
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    out_glb = (
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary), len(header), b"JSON")
        + header
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
    glb_path.write_bytes(out_glb)
    n_norm = sum(1 for r in roles.values() if r == "normal")
    n_lin = sum(1 for r in roles.values() if r == "linear")
    n_srgb = sum(1 for r in roles.values() if r == "srgb")
    print(
        f"[KTX2] {glb_path.name:26s} {len(raw_glb)/1048576:5.2f} MB -> {len(out_glb)/1048576:5.2f} MB "
        f"({len(images)} imgs: {n_srgb} sRGB, {n_norm} normal-UASTC, {n_lin} linear)"
    )


if __name__ == "__main__":
    targets = sys.argv[1:] or [
        "campus-core.glb",
        "outskirts241.glb",
        "rural-proto.glb",
        "campus-flowers-inst.glb",
    ]
    for name in targets:
        encode_glb(PUBLIC_DIR / name)

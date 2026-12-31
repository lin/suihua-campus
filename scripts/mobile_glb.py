"""Run after exporting campus.glb. Requires Pillow. Also requires npm install."""
import subprocess
import tempfile
from split_campus import split
import io
import json
from pathlib import Path
import struct

from PIL import Image

public = Path(__file__).resolve().parents[1] / 'public'
source = (public / 'campus.glb').read_bytes()
split(source, public, '.glb')
size, kind = struct.unpack_from('<I4s', source, 12)
assert kind == b'JSON' and source[24+size:28+size] == b'BIN\0'
doc = json.loads(source[20:20+size])
assert len(doc['buffers']) == 1
images = {image['bufferView']: image for image in doc['images']}
binary = bytearray()
pixels = 0
for index, view in enumerate(doc['bufferViews']):
    start = 28 + size + view.get('byteOffset', 0)
    data = source[start:start + view['byteLength']]
    if index in images:
        image = Image.open(io.BytesIO(data))
        if max(image.size) > 256:
            image.thumbnail((256, 256), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            image.save(out, format=image.format, quality=86, subsampling=0)
            data = out.getvalue()
        pixels += image.width * image.height
    binary.extend(bytes(-len(binary) % 4))
    view.update(byteOffset=len(binary), byteLength=len(data))
    binary.extend(data)
doc['buffers'][0]['byteLength'] = len(binary)
binary.extend(bytes(-len(binary) % 4))
header = json.dumps(doc, separators=(',', ':')).encode()
header += b' ' * (-len(header) % 4)
payload = struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(binary), len(header), b'JSON')
payload += header + struct.pack('<I4s', len(binary), b'BIN\0') + binary
with tempfile.NamedTemporaryFile() as phone:
    subprocess.run(['node', Path(__file__).with_name('mobile_geometry.mjs'), phone.name], input=payload, check=True)
    split(phone.read(), public, '-phone.bin')
for inst_name in ('campus-flowers-inst', 'campus-bikes-inst'):
    inst_src = public / f'{inst_name}.glb'
    if inst_src.exists():
        inst_dst = public / f'{inst_name}-phone.bin'
        subprocess.run(['node', Path(__file__).with_name('mobile_geometry.mjs'), str(inst_dst)], input=inst_src.read_bytes(), check=True)
        print(inst_dst.name, inst_dst.stat().st_size, 'bytes')
print(f'Mobile RGBA {pixels*4/2**20:.1f} MiB')

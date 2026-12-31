"""Partition the flat campus export without changing transforms or vertex data."""
import json
import struct
from copy import deepcopy

FLOWERS = {'BlackFlatBar228', 'Porcelain228', 'BlueSpray228', 'Compost228',
           'PetuniaMarigold228', 'Stem228'}
BIKES = {'Mat_Tyres12', 'Mat_Nickel12', 'Mat_Saddle12', 'Mat_Reflector12'}


def split(source, public, suffix):
    size = struct.unpack_from('<I', source, 12)[0]
    doc = json.loads(source[20:20+size])
    assert len(doc['scenes']) == 1 and len(doc['buffers']) == 1
    assert all('mesh' in n and 'children' not in n for n in doc['nodes'])
    groups = {'core': [], 'flowers': [], 'bikes': []}
    for i, mesh in enumerate(doc['meshes']):
        for p in mesh['primitives']:
            name = doc['materials'][p['material']]['name']
            group = 'core'
            if name in FLOWERS:
                group = 'flowers'
            elif name in BIKES and mesh['name'] == 'Mesh_Campus_FacadeDetails':
                group = 'bikes'
            groups[group].append((i, p))
    for group, parts in groups.items():
        if group != 'core' and not parts:
            print(f'campus-{group}{suffix}: skipped (extracted as instanced pack)')
            continue
        if group != 'core':
            expected = FLOWERS if group == 'flowers' else BIKES
            assert {doc['materials'][p['material']]['name'] for _, p in parts} == expected
        out = {k: deepcopy(doc[k]) for k in ('asset','extensionsUsed','extensionsRequired','scene','scenes')}
        binary = bytearray()
        indices = {}

        def copy_item(kind, old):
            if (kind, old) in indices:
                return indices[kind, old]
            items = out.setdefault(kind, [])
            index = indices[kind, old] = len(items)
            item = deepcopy(doc[kind][old])
            items.append(item)
            if kind == 'bufferViews':
                start = 28 + size + item.get('byteOffset', 0)
                binary.extend(bytes(-len(binary) % 4))
                item['byteOffset'] = len(binary)
                binary.extend(source[start:start + item['byteLength']])
            elif kind in ('accessors','images') and 'bufferView' in item:
                item['bufferView'] = copy_item('bufferViews', item['bufferView'])
            elif kind == 'textures':
                item['source'] = copy_item('images', item['source'])
                item['sampler'] = copy_item('samplers', item['sampler'])
            elif kind == 'materials':
                def remap(obj):
                    for key, value in obj.items():
                        if key.endswith('Texture') and isinstance(value, dict) and 'index' in value:
                            value['index'] = copy_item('textures', value['index'])
                        elif isinstance(value, dict):
                            remap(value)
                remap(item)
            elif kind == 'meshes':
                item['primitives'] = []
            return index

        for old, primitive in parts:
            mesh = copy_item('meshes', old)
            p = deepcopy(primitive)
            p['material'] = copy_item('materials', p['material'])
            p['indices'] = copy_item('accessors', p['indices'])
            p['attributes'] = {k: copy_item('accessors', v) for k,v in p['attributes'].items()}
            draco = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if draco:
                draco['bufferView'] = copy_item('bufferViews', draco['bufferView'])
            out['meshes'][mesh]['primitives'].append(p)
        out['nodes'] = [dict(n, mesh=indices['meshes', n['mesh']])
                        for i in doc['scenes'][0]['nodes'] for n in [doc['nodes'][i]]
                        if ('meshes', n['mesh']) in indices]
        out['scenes'][0]['nodes'] = list(range(len(out['nodes'])))
        out['buffers'] = [{'byteLength': len(binary)}]
        binary.extend(bytes(-len(binary) % 4))
        header = json.dumps(out, separators=(',', ':')).encode()
        header += b' ' * (-len(header) % 4)
        path = public / ('campus-' + group + suffix)
        with path.open('wb') as f:
            f.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(binary), len(header), b'JSON'))
            f.write(header)
            f.write(struct.pack('<I4s', len(binary), b'BIN\0'))
            f.write(binary)
        print(path.name, path.stat().st_size, len(parts), 'primitives')

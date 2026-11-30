import json, hashlib, os
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[3]
cache = root / '.runtime/cloudinary-optimized'
cache.mkdir(exist_ok=True)
mapping_file = root / '.runtime/cloudinary-overrides.json'
mapping = json.loads(mapping_file.read_text()) if mapping_file.exists() else {}
manifest = json.loads((root / 'data/catalog/images.json').read_text(encoding='utf-8-sig'))
report = []
for item in manifest:
    src = root / 'data/catalog/images' / item['localPath'][9:]
    with Image.open(src) as im:
        w, h = im.size
        if src.stat().st_size <= 10_000_000 and w*h <= 25_000_000:
            continue
        digest = hashlib.sha256(src.read_bytes()).hexdigest()
        resized = w*h > 25_000_000
        name = digest + ('-4k' if resized else '-lossless') + '.webp'
        dest = cache / name
        original = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
        output = original.copy()
        if resized:
            output.thumbnail((3840,3840), Image.Resampling.LANCZOS)
        if not dest.exists():
            output.save(dest, 'WEBP', lossless=True, exact=True, method=6, **({'icc_profile':im.info['icc_profile']} if im.info.get('icc_profile') else {}))
        with Image.open(dest) as verified:
            assert verified.size == output.size
            assert verified.convert(output.mode).tobytes() == output.tobytes(), 'WebP pixel verification failed'
        assert dest.stat().st_size <= 10_000_000, 'Optimized image is still too large'
        mapping[item['localPath']] = {'file': name, 'originalSha256': digest, 'sha256': hashlib.sha256(dest.read_bytes()).hexdigest(), 'originalWidth':w, 'originalHeight':h, 'width':output.width, 'height':output.height, 'resized':resized}
        temp = mapping_file.with_suffix('.tmp')
        temp.write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf-8')
        os.replace(temp,mapping_file)
        row = {'path':item['localPath'],'original':[w,h,src.stat().st_size],'optimized':[output.width,output.height,dest.stat().st_size],'resized':resized,'pixelsVerified':True}
        report.append(row)
        print(json.dumps(row),flush=True)
(root / '.runtime/cloudinary-optimization-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'optimized':len(report),'uniqueCopies':len(set(x['file'] for x in mapping.values()))}),flush=True)


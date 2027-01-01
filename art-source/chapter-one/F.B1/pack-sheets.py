"""Pack rendered SDK frame PNGs into lossless WebP sheets for the offline reviewer."""
import base64
import json
from io import BytesIO
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent
data = json.loads((root / ".frames.json").read_text())
for record in data.values():
    sheet = Image.new("RGBA", (144 * 8, 100 * 4))
    for index, encoded in enumerate(record.pop("frames")):
        frame = Image.open(BytesIO(base64.b64decode(encoded))).convert("RGBA")
        sheet.paste(frame, ((index % 8) * 144, (index // 8) * 100))
    out = BytesIO()
    sheet.save(out, format="WEBP", lossless=True, method=6, exact=True)
    result = Image.open(BytesIO(out.getvalue())).convert("RGBA")
    if any(a != b and not a[3] == b[3] == 0 for a, b in zip(sheet.getdata(), result.getdata())):
        raise RuntimeError("Lossless visible pixel verification failed")
    record["sheet"] = base64.b64encode(out.getvalue()).decode()
(root / ".sheets.json").write_text(json.dumps(data))

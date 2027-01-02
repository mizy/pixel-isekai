"""CPU LPIPS v0.1 SqueezeNet, active RGB composited on neutral gray."""
import hashlib
from pathlib import Path
import json
import sys
import torch
from PIL import Image
import lpips


def tensor(path):
    with Image.open(path) as image:
        rgba = image.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (128, 128, 128, 255))
        rgb = Image.alpha_composite(bg, rgba).convert("RGB")
        buffer = torch.frombuffer(bytearray(rgb.tobytes()), dtype=torch.uint8)
        return buffer.reshape(rgb.height, rgb.width, 3).permute(2, 0, 1)[None].float() / 127.5 - 1


checkpoint = Path(torch.hub.get_dir()) / "checkpoints" / "squeezenet1_1-b8a52dc0.pth"
digest = "b8a52dc049b60e4b6ab68ad0df457362afab8b6304b2febdc1650a5dab4d7e7b"
if not checkpoint.exists():
    checkpoint.parent.mkdir(parents=True, exist_ok=True)
    torch.hub.download_url_to_file("https://download.pytorch.org/models/" + checkpoint.name,
                                   str(checkpoint), hash_prefix=digest, progress=False)
if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != digest:
    raise ValueError("unexpected model checksum")
torch.set_num_threads(1)
with torch.inference_mode():
    model = lpips.LPIPS(net="squeeze", version="0.1", verbose=False).eval()
    result = []
    for first, second in json.load(sys.stdin):
        a, b = tensor(first), tensor(second)
        if a.shape != b.shape:
            raise ValueError("reference dimensions differ")
        result.append(model(a, b).item())
    print(json.dumps(result, allow_nan=False))

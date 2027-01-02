"""SAM segmentation only. One image embedding per view, no network or image generation."""
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image
from transformers import SamModel, SamProcessor


def prompts(region):
    y, x = np.where(region)
    rect = [int(x.min()), int(y.min()), int(x.max()), int(y.max())]
    depth = cv2.distanceTransform(region.astype('uint8'), cv2.DIST_L2, 5)
    points = []
    yy, xx = np.ogrid[:region.shape[0], :region.shape[1]]
    # Spread positive prompts across disconnected visible patches of each garment.
    for _ in range(4):
        py, px = np.unravel_index(depth.argmax(), depth.shape)
        if depth[py, px] <= 0:
            points.append(points[0])
            continue
        points.append([int(px), int(py)])
        depth[(xx-px)**2+(yy-py)**2 <= max(6, depth[py, px]*2)**2] = 0
    return rect, points


def infer(root):
    manifest = json.loads((root/'assembly.json').read_text())
    model_id = os.environ.get('SPLIT_SAM', 'facebook/sam-vit-base')
    options = {"local_files_only": True}
    if model_id == "facebook/sam-vit-base":
        options["revision"] = "70c1a07f894ebb5b307fd9eaaee97b9dfc16068f"
    torch.set_num_threads(min(6, os.cpu_count() or 1))
    processor = SamProcessor.from_pretrained(model_id, **options)
    model = SamModel.from_pretrained(model_id, **options).eval()
    with Image.open(manifest['source']) as source:
        art = np.asarray(source.convert('RGB'))
    for view, (direction, items) in zip(manifest['views'], manifest['parts'].items(), strict=True):
        left, right = view['start'], view['end']
        rgb = art[:, left:right].copy()
        boxes, points = [], []
        for item in items:
            with Image.open(root/direction/(item['id']+'.png')) as tile:
                part = np.asarray(tile.getchannel('A')) > 0
            region = np.zeros(rgb.shape[:2], dtype=bool)
            x, y = item['x']-left, item['y']
            region[y:y+part.shape[0], x:x+part.shape[1]] = part
            box, pos = prompts(region)
            boxes.append(box)
            points.append(pos)
        batch = processor(images=rgb, input_boxes=[boxes], input_points=[points], return_tensors='pt')
        result = model(pixel_values=batch.pixel_values, input_boxes=batch.input_boxes,
                       input_points=batch.input_points, multimask_output=True)
        masks = processor.image_processor.post_process_masks(
            result.pred_masks, batch.original_sizes, batch.reshaped_input_sizes)[0]
        assert masks.shape == (len(items), 3, *rgb.shape[:2])
        masks.byte().contiguous().numpy().tofile(root/(direction+'.sam'))
        print(direction, len(items), flush=True)


if __name__ == '__main__':
    with torch.inference_mode():
        infer(Path(sys.argv[1]))

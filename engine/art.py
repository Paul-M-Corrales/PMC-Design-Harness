# Optional local image generation with diffusers. Not wired to the CLI. Model licence: OpenRAIL++.
import json, os, sys, time
ROOT = os.path.abspath(os.environ.get('PMCD_ROOT') or os.getcwd())
os.environ.setdefault('HF_HOME', os.path.join(ROOT, 'tools', 'models'))
os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
os.environ.setdefault('TOKENIZERS_PARALLELISM', 'false')
import torch
from diffusers import StableDiffusionPipeline
from PIL import Image, ImageFilter
import numpy as np

MODEL = os.environ.get('PMCD_ART_MODEL', 'IDKiro/sdxs-512-dreamshaper')
STYLE = ', professional advertising photograph, soft natural light, shallow depth of field, rich colors, sharp focus, high detail, clean composition'

def grain(img, amount=5.0, seed=0):
    rng = np.random.default_rng(seed)
    a = np.asarray(img.convert('RGB')).astype('float32')
    a += rng.normal(0, amount, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

def main():
    jobs = json.load(open(sys.argv[1], encoding='utf-8'))
    torch.set_num_threads(max(1, (os.cpu_count() or 4) - 1))
    t0 = time.time()
    pipe = StableDiffusionPipeline.from_pretrained(MODEL, torch_dtype=torch.float32, safety_checker=None, requires_safety_checker=False)
    pipe.set_progress_bar_config(disable=True)
    print(json.dumps({'loaded_s': round(time.time() - t0, 1), 'model': MODEL}), flush=True)
    for j in jobs:
        t = time.time()
        w, h = int(j['width']), int(j['height'])
        g = torch.Generator('cpu').manual_seed(int(j.get('seed', 1)))
        img = pipe(j['prompt'] + STYLE, width=w, height=h, num_inference_steps=int(j.get('steps', 1)), guidance_scale=0.0, generator=g).images[0]
        up = int(j.get('upscale', 0))  # lado mayor deseado: Lanczos + realce suave + grano fino (disimula la suavidad del escalado)
        if up and max(w, h) < up:
            k = up / max(w, h); img = img.resize((round(w * k), round(h * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=3))
            img = grain(img, 3.0, int(j.get('seed', 1)))
        if j['out'].lower().endswith(('.jpg', '.jpeg')): img.convert('RGB').save(j['out'], 'JPEG', quality=92, subsampling=0)
        else: img.save(j['out'], 'PNG', optimize=False)
        print(json.dumps({'out': j['out'], 'seconds': round(time.time() - t, 1), 'size': list(img.size)}), flush=True)

main()

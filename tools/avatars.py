#!/usr/bin/env python3
"""做代理人的白底大頭貼（2026-12-30）：每人先畫一張基準照，再用基準照當參考畫四種狀態，去背成純白、裁成大頭貼。

    python3 -m venv venv && . venv/bin/activate
    pip install --index-url https://download.pytorch.org/whl/cpu torch
    pip install diffusers transformers accelerate peft safetensors pillow numpy scipy onnxruntime huggingface_hub

    python tools/avatars.py base 代號 "外觀（英文標籤）" [--ref 參考圖.png] [--seed 1]    # 先畫基準照，看滿意再往下
    python tools/avatars.py states 代號 "外觀（英文標籤）" [--only busy] [--seed 3]       # 四種狀態（--only 只重畫一種）
    python tools/avatars.py export 代號 [代號…]                                            # 去背、裁切、存成 img/faces/<代號>_<狀態>.webp

外觀標籤例：1girl, solo, pink hair, bob cut, green eyes, light blue hooded jacket, white shirt
只用 CPU，一張約 20 秒；第一次會下載約 6 GB 模型。中間檔在 --work（預設 avatars_work/，不要放進 repo）。
手常常畫壞、眼睛有時沒閉，每張都要看過，不好就換 --seed 重畫。外觀標籤盡量短：提示詞超過 77 個 token 後面會被切掉。
模型：Meina/MeinaMix_V11（CreativeML OpenRAIL-M）、latent-consistency/lcm-lora-sdv1-5、h94/IP-Adapter、skytnt/anime-seg。
"""
import argparse, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATES = {
    'working': '(confident smirk, v-shaped eyebrows:1.2), raised fist',
    'busy': '(panicking, open mouth, wide-eyed, sweat:1.3), hands on head',
    'resting': '(closed eyes, sleeping:1.6), head tilt, light smile',
    'idle': '(happy, big smile, open mouth:1.2), waving, open hand',
}
NEG = ('(worst quality, low quality:1.4), bad anatomy, bad hands, extra fingers, extra arms, text, watermark, multiple views, '
       'from side, (scenery, outdoors, indoors, desk:1.3), grey background, close-up')


def pipeline():
    import torch
    from diffusers import LCMScheduler, StableDiffusionImg2ImgPipeline, StableDiffusionPipeline
    from transformers import CLIPImageProcessor, CLIPVisionModelWithProjection
    bf = torch.bfloat16
    enc = CLIPVisionModelWithProjection.from_pretrained('h94/IP-Adapter', subfolder='models/image_encoder', torch_dtype=bf)
    p = StableDiffusionPipeline.from_pretrained('Meina/MeinaMix_V11', torch_dtype=bf, safety_checker=None, requires_safety_checker=False,
                                                feature_extractor=CLIPImageProcessor(), image_encoder=enc)
    if not hasattr(p.text_encoder, 'text_model'):   # 新版 transformers 沒有這一層，clip_skip 會用到
        type(p.text_encoder).text_model = property(lambda s: s)
    p.load_lora_weights('latent-consistency/lcm-lora-sdv1-5')
    p.fuse_lora()
    p.unload_lora_weights()
    p.load_ip_adapter('h94/IP-Adapter', subfolder='models', weight_name='ip-adapter-plus_sd15.safetensors', image_encoder_folder=None)
    p.scheduler = LCMScheduler.from_config(p.scheduler.config)
    p.unet.to(memory_format=torch.channels_last)
    return p, StableDiffusionImg2ImgPipeline(**p.components, requires_safety_checker=False)


def draw(pipes, extra, look, seed, ref, scale, init=None):
    """init＝基準照：從它改起（圖生圖），髮型、眼鏡、衣服才不會走樣。"""
    import torch
    p, i2i = pipes
    gaze = 'looking at viewer, '
    if 'closed eyes' in extra:                       # 外觀裡的眼睛顏色會讓眼睛張開，先拿掉
        gaze, look = '', re.sub(r', \w+ eyes', '', look)
    neg = ('' if gaze else '(open eyes, eyes open:1.4), ') + ('' if '1girl' in look else '(1girl, long hair, feminine:1.3), ') + NEG
    p.set_ip_adapter_scale(scale)
    kw = dict(prompt=f'{look}, {extra}, upper body, straight-on, {gaze}(white background:1.3), simple background', negative_prompt=neg, ip_adapter_image=ref,
              num_inference_steps=7, clip_skip=2, generator=torch.Generator('cpu').manual_seed(seed), output_type='latent')
    with torch.inference_mode():
        lat = (i2i(image=init.resize((512, 512)), strength=.8, guidance_scale=2.0, **kw) if init else p(width=512, height=512, guidance_scale=1.8, **kw)).images
        img = p.vae.decode(lat.to(p.vae.dtype) / p.vae.config.scaling_factor).sample.float()
    return p.image_processor.postprocess(img)[0]


_seg = None


def cutout(im):
    """去背成純白，只留最大一塊（人物）。回傳（白底圖, 遮罩）。"""
    global _seg
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    if _seg is None:
        import onnxruntime
        from huggingface_hub import hf_hub_download
        _seg = onnxruntime.InferenceSession(hf_hub_download('skytnt/anime-seg', 'isnetis.onnx'), providers=['CPUExecutionProvider'])
    im = im.convert('RGB')
    x = np.asarray(im.resize((1024, 1024), Image.LANCZOS), np.float32).transpose(2, 0, 1)[None] / 255
    m = _seg.run(None, {_seg.get_inputs()[0].name: x})[0][0, 0]
    m = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize(im.size, Image.LANCZOS), np.float32) / 255
    m = np.clip((m - .3) / .4, 0, 1)
    lab, n = ndimage.label(m > .05)
    if n > 1:
        m = m * (lab == 1 + int(np.argmax(ndimage.sum(m, lab, range(1, n + 1)))))
    a = np.asarray(im, np.float32)
    return Image.fromarray((a * m[..., None] + 255 * (1 - m[..., None])).astype(np.uint8)), m


def crop_box(m, size=512, side=440):
    """大頭貼的裁切框：頭頂上面留一點、左右以頭的中心對齊。"""
    import numpy as np
    solid = m > .5
    rows = np.where(solid.sum(1) > size * .06)[0]            # 忽略呆毛那種很細的
    top = int(rows[0]) if len(rows) else 0
    head = solid[top + 30:top + 170]
    xs = np.where(head.sum(0) > head.shape[0] * .5)[0]
    cx = (int(xs[0]) + int(xs[-1])) / 2 if len(xs) else size / 2
    x0 = int(min(max(cx - side / 2, 0), size - side))
    y0 = int(min(max(top - 34, 0), size - side))
    return x0, y0, x0 + side, y0 + side


def export(files, out, who, px=256):
    """同一個人的四張用同一個裁切框，換狀態時頭才不會跳來跳去。"""
    from PIL import Image
    box = None
    for st in STATES:
        im, m = cutout(Image.open(files[st]))
        box = box or crop_box(m, im.width)
        im.crop(box).resize((px, px), Image.LANCZOS).save(os.path.join(out, f'{who}_{st}.webp'), quality=90, method=6)
        print(f'{who}_{st}.webp')


def main():
    from PIL import Image
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('step', choices=['base', 'states', 'export'])
    ap.add_argument('args', nargs='+')
    ap.add_argument('--ref')
    ap.add_argument('--only', choices=list(STATES))
    ap.add_argument('--seed', type=int)
    ap.add_argument('--work', default='avatars_work')
    o = ap.parse_args()
    os.makedirs(o.work, exist_ok=True)
    f = lambda n: os.path.join(o.work, n + '.png')
    if o.step == 'export':
        out = os.path.join(ROOT, 'img', 'faces')
        os.makedirs(out, exist_ok=True)
        for who in o.args:
            export({st: f(f'{who}_{st}') for st in STATES}, out, who)
        return
    if len(o.args) != 2:
        sys.exit('要給代號與外觀標籤')
    who, look = o.args
    p = pipeline()
    if o.step == 'base':
        ref = Image.open(o.ref).convert('RGB') if o.ref else Image.new('RGB', (448, 448), 'white')
        im = draw(p, 'light smile, closed mouth, arms at sides', look, o.seed or 1, ref, .4 if o.ref else 0.0)
        cutout(im)[0].save(f(who + '_base'))
        print(f(who + '_base'))
        return
    ref = Image.open(f(who + '_base')).convert('RGB')
    for st, extra in STATES.items():
        if o.only in (None, st):
            draw(p, extra, look, o.seed or 3, ref, .5, init=ref).save(f(f'{who}_{st}'))
            print(f(f'{who}_{st}'))


if __name__ == '__main__':
    main()

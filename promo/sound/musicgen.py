"""Generate the promo's original music bed on this machine with MusicGen (no account, no key).

Run with the venv that has torch + transformers (see SPEC.md, Sound):
  ~/.venvs/musicgen/bin/python sound/musicgen.py --seeds 1,2 --out 'take{seed}.wav'
"""
import argparse

import numpy as np
import soundfile as sf
import torch
from transformers import AutoProcessor, MusicgenForConditionalGeneration

PROMPT = ('warm acoustic Filipino OPM instrumental, fingerpicked nylon string guitar, soft shaker and cajon, '
          'gentle piano, light strings, 90 bpm, major key, hopeful and nostalgic, sparse quiet opening that builds '
          'to a full warm chorus, continuous groove to the very end, no fade out, no vocals')

ap = argparse.ArgumentParser()
ap.add_argument('--seeds', default='1', help='comma list; one take per seed')
ap.add_argument('--seconds', type=float, default=30.0)  # MusicGen's decoder tops out near 30 s
ap.add_argument('--model', default='facebook/musicgen-small')
ap.add_argument('--prompt', default=PROMPT)
ap.add_argument('--out', required=True, help='path with {seed} in it')
a = ap.parse_args()

device = 'cpu'  # MPS swelled to 6 GB and stalled on an 8 GB Mac; CPU is steady
processor = AutoProcessor.from_pretrained(a.model)
model = MusicgenForConditionalGeneration.from_pretrained(a.model).to(device).eval()
rate = model.config.audio_encoder.sampling_rate
tokens = int(a.seconds * model.config.audio_encoder.frame_rate)
inputs = processor(text=[a.prompt], padding=True, return_tensors='pt').to(device)
for seed in [int(x) for x in a.seeds.split(',')]:
    torch.manual_seed(seed)
    with torch.no_grad():
        audio = model.generate(**inputs, max_new_tokens=tokens, do_sample=True, guidance_scale=3.5)
    wave = audio[0, 0].float().cpu().numpy()
    wave = wave / max(1e-6, float(np.abs(wave).max())) * 0.89  # peak -1 dBFS; loudness is set in the mix
    out = a.out.format(seed=seed)
    sf.write(out, wave, rate, subtype='PCM_16')
    print(f'{out}: {len(wave) / rate:.2f} s at {rate} Hz on {device}, seed {seed}', flush=True)

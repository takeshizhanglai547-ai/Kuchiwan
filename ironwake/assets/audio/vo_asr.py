"""Offline listening proxy for build_vo.py --check: Whisper small (OpenAI, MIT) through faster-whisper.
A recogniser is not a listener: invented names (Grauwerk, CINDERHOUND) are spelled its own way and count as errors."""
import glob
import os
import subprocess
import tempfile

import soundfile as sf

_M = None


def recog(path, cache, npm):
    global _M
    if _M is None:
        from faster_whisper import WhisperModel
        d = os.path.join(cache, 'wh')
        if not os.path.exists(d + '/model.bin'):
            os.makedirs(d, exist_ok=True)
            ps = [npm(f'@skillninja/shortmovie-telop-model-p{i}') for i in range(4)]
            for f in glob.glob(ps[0] + '/*.json'):
                open(os.path.join(d, os.path.basename(f)), 'wb').write(open(f, 'rb').read())
            with open(d + '/model.bin', 'wb') as f:
                for i, p in enumerate(ps):
                    f.write(open(f'{p}/model.bin.part{i}', 'rb').read())
        _M = WhisperModel(d, device='cpu', compute_type='int8', cpu_threads=2)
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_f32le', t.name], check=True)
        x = sf.read(t.name, dtype='float32')[0]
    seg, _ = _M.transcribe(x, language='en', beam_size=5, condition_on_previous_text=False, temperature=0)
    return ' '.join(s.text.strip() for s in seg)

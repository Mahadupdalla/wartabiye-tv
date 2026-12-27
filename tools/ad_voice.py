"""Voiceover for adverts, one MP3 per website language (owner's request, 27 Dec 2026).

data/ads/voice/<advert id>.json holds the narrator voice and either the text of each language ("text": one narration
from the start) or timed lines ("lines": [{"at": seconds, "text": {lang: ...}}] with "length": the video's seconds),
each line said when its scene starts and sped up a little if needed so it ends before the next one. For every language whose text or
voice changed, this script makes img/ads/<advert id>-<lang>.mp3 (24 kHz mono, loudness evened out, no longer than
maxSeconds so it fits the advert video) and records what it was made from in img/ads/<advert id>-voice.json.
The website plays the file of the language on screen when the visitor turns the sound on (assets/app.js adSlot).

Speech: Azure AI Speech (the same neural voices as "Dhageyso Warbixinta") when the AZURE_SPEECH_KEY and
AZURE_SPEECH_REGION secrets are set; otherwise the same Microsoft neural voices through the edge-tts package.
Run by .github/workflows/ad-voice.yml.   Usage: python3 tools/ad_voice.py [advert id ...]
"""
import asyncio, glob, hashlib, json, os, subprocess, sys, tempfile, urllib.request
from xml.sax.saxutils import escape

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY, REGION = os.environ.get('AZURE_SPEECH_KEY', '').strip(), os.environ.get('AZURE_SPEECH_REGION', '').strip()


def azure(text, voice, out):
    loc = '-'.join(voice.split('-')[:2])
    ssml = (f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{loc}"><voice name="{voice}">'
            f'<prosody rate="+4%">{escape(text)}</prosody></voice></speak>').encode('utf-8')
    req = urllib.request.Request(f'https://{REGION}.tts.speech.microsoft.com/cognitiveservices/v1', data=ssml, method='POST', headers={
        'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'User-Agent': 'wartabiye-ad-voice',
        'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3'})
    with urllib.request.urlopen(req, timeout=60) as r:
        open(out, 'wb').write(r.read())


def edge(text, voice, out):
    import edge_tts
    asyncio.run(edge_tts.Communicate(text, voice, rate='+4%').save(out))


def speak(text, voice, out):
    if os.environ.get('AD_VOICE_FAKE'):  # tests only: a tone as long as the text would take
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'sine=f=300:d={max(1.0, len(text) / 15):.2f}', out]); return
    (azure if KEY and REGION else edge)(text, voice, out)


def timed(lines, lang, voice, length, d, out):
    """One track of `length` seconds with every line of `lang` placed at its time."""
    parts = []
    for i, ln in enumerate(lines):
        t = (ln.get('text') or {}).get(lang)
        if not t:
            continue
        raw = os.path.join(d, f'l{i}.mp3'); speak(t, voice, raw)
        nxt = lines[i + 1]['at'] if i + 1 < len(lines) else length - 0.2
        win = max(1.0, nxt - ln['at'] - 0.3)
        parts.append((raw, float(ln['at']), max(1.0, seconds(raw) / win)))
    if not parts:
        raise RuntimeError('no lines')
    args, fc = [], []
    for i, (raw, at, tempo) in enumerate(parts):
        args += ['-i', raw]
        ms = int(at * 1000)
        fc.append(f'[{i}:a]aresample=24000,aformat=channel_layouts=mono' + (f',atempo={min(tempo, 1.35):.3f}' if tempo > 1.0 else '') + f',loudnorm=I=-15:TP=-1.5:LRA=11,aresample=24000,adelay={ms}[a{i}]')
    # a silent track of the full length first, so the mix keeps the start and the end (amix alone drops leading silence)
    args += ['-f', 'lavfi', '-t', str(length), '-i', 'anullsrc=r=24000:cl=mono']
    fc.append(f'[{len(parts)}:a]' + ''.join(f'[a{i}]' for i in range(len(parts))) + f'amix=inputs={len(parts) + 1}:normalize=0:duration=first:dropout_transition=0[o]')
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', ';'.join(fc), '-map', '[o]', '-ar', '24000', '-ac', '1', '-b:a', '64k', out])


def seconds(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode().strip())


def make(aid):
    cfg = json.load(open(os.path.join(root, 'data', 'ads', 'voice', aid + '.json'), encoding='utf-8'))
    man_path = os.path.join(root, 'img', 'ads', aid + '-voice.json')
    man = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else {}
    limit = float(cfg.get('length') or cfg.get('maxSeconds') or 18)
    made, failed = [], []
    langs = list(cfg['text']) if cfg.get('text') else sorted({l for ln in cfg['lines'] for l in ln['text']})
    for lang in langs:
        text = cfg['text'][lang] if cfg.get('text') else json.dumps([[ln['at'], ln['text'].get(lang)] for ln in cfg['lines']], ensure_ascii=False)
        voice = cfg['voices'][lang]
        h = hashlib.sha256(f'{voice}|{limit}|{text}'.encode('utf-8')).hexdigest()[:16]
        out = os.path.join(root, 'img', 'ads', f'{aid}-{lang}.mp3')
        if man.get(lang, {}).get('hash') == h and os.path.exists(out):
            continue
        with tempfile.TemporaryDirectory() as d:
            raw = os.path.join(d, 'raw.mp3')
            try:
                if cfg.get('lines'):
                    timed(cfg['lines'], lang, voice, limit, d, out)
                else:
                    speak(text, voice, raw)
                dur = seconds(out if cfg.get('lines') else raw)
            except Exception as e:  # one language failing never stops the others
                print(f'{aid} {lang}: speech failed: {e}'); failed.append(lang); continue
            if not cfg.get('lines'):
                tempo = max(1.0, dur / (limit - 0.4))
                af = f'adelay=300,loudnorm=I=-15:TP=-1.5:LRA=11' + (f',atempo={min(tempo, 1.35):.3f}' if tempo > 1.0 else '')
                subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', '64k', out])
        man[lang] = {'hash': h, 'voice': voice, 'seconds': round(seconds(out), 2), 'engine': 'azure' if KEY and REGION else 'edge-tts'}
        made.append(lang); print(f'{aid} {lang}: {man[lang]["seconds"]} s ({voice})')
    json.dump(man, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return made, failed


if __name__ == '__main__':
    ids = sys.argv[1:] or [os.path.basename(f)[:-5] for f in sorted(glob.glob(os.path.join(root, 'data', 'ads', 'voice', '*.json')))]
    bad = []
    for aid in ids:
        m, f = make(aid); bad += [f'{aid}-{x}' for x in f]
    if bad:
        print('::error::no voice made for ' + ', '.join(bad)); sys.exit(1)

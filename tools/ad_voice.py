"""Voiceover for adverts, one MP3 per website language (owner's request, 27 Dec 2026).

data/ads/voice/<advert id>.json holds the narrator voice and the text of each language. For every language whose text or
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


def seconds(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode().strip())


def make(aid):
    cfg = json.load(open(os.path.join(root, 'data', 'ads', 'voice', aid + '.json'), encoding='utf-8'))
    man_path = os.path.join(root, 'img', 'ads', aid + '-voice.json')
    man = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else {}
    limit = float(cfg.get('maxSeconds') or 18)
    made, failed = [], []
    for lang, text in cfg['text'].items():
        voice = cfg['voices'][lang]
        h = hashlib.sha256(f'{voice}|{limit}|{text}'.encode('utf-8')).hexdigest()[:16]
        out = os.path.join(root, 'img', 'ads', f'{aid}-{lang}.mp3')
        if man.get(lang, {}).get('hash') == h and os.path.exists(out):
            continue
        with tempfile.TemporaryDirectory() as d:
            raw = os.path.join(d, 'raw.mp3')
            try:
                (azure if KEY and REGION else edge)(text, voice, raw)
                dur = seconds(raw)
            except Exception as e:  # one language failing never stops the others
                print(f'{aid} {lang}: speech failed: {e}'); failed.append(lang); continue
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

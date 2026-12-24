from functools import lru_cache
from threading import Lock
from faster_whisper import WhisperModel

_lock = Lock()

@lru_cache(maxsize=1)
def get_model():
    return WhisperModel('base', device='cpu', compute_type='int8', local_files_only=True)

def transcribe_audio(path, language=None):
    if language not in (None, 'en', 'ta'):
        raise ValueError('Unsupported language')
    with _lock:
        segments, info = get_model().transcribe(str(path), language=language, beam_size=3, vad_filter=True)
        result = []
        for segment in segments:
            if segment.end > 300:
                raise ValueError('Audio exceeds transcription limit')
            result.append(dict(start=segment.start,end=segment.end,text=segment.text.strip()))
    return dict(text=' '.join(x['text'] for x in result),language=info.language,segments=result,human_verification_required=True)

from dataclasses import dataclass
from functools import lru_cache
import cmudict

ARPA_TO_IPA = dict(zip(
    'AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(),
    'ɑ æ ʌ ɔ aʊ aɪ b tʃ d ð ɛ ɝ eɪ f ɡ h ɪ i dʒ k l m n ŋ oʊ ɔɪ p ɹ s ʃ t θ ʊ u v w j z ʒ'.split(), strict=True))
_MODEL = '''n:N s:S t:T ə:AH l:L a:AA i:IY k:K d:D m:M ɛ:EH ɾ:DX e:EY ɪ:IH p:P o:OW ɐ:AH z:Z ð:DH f:F j:Y v:V b:B ɹ:R r:R ʁ:R ʊ:UH iː:IY w:W ʌ:AH u:UW ɡ:G æ:AE aɪ:AY ʃ:SH h:HH ɔ:AO ɑː:AA ŋ:NG ɚ:ER eɪ:EY uː:UW oʊ:OW ᵻ:IH eː:EY θ:TH aʊ:AW oː:OW ɜ:ER ɑ:AA dʒ:JH əl:AH,L ɜː:ER ʒ:ZH tʃ:CH ɔː:AO ɑːɹ:AA,R ɔːɹ:AO,R oːɹ:AO,R ʔ:Q iə:IY,AH ɛɹ:EH,R ɪɹ:IH,R ʊɹ:UH,R ɔɪ:OY aɪɚ:AY,ER aɪə:AY,AH ju:Y,UW ɫ:L n̩:AH,N l̩:AH,L ɒ:AA əʊ:OW ɛː:EH'''
MODEL_TO_ARPA = {token: tuple(phones.split(',')) for token, phones in (pair.split(':') for pair in _MODEL.split())}
VOWELS = {'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW'}


@dataclass(slots=True)
class RefPhone:
    arpa: str
    stress: int | None
    word_index: int


@lru_cache(maxsize=1)
def _dictionary():
    return cmudict.dict()


MAX_VARIANTS = 8


def pronunciation_variants(word: str, index: int) -> list[list[RefPhone]] | None:
    """Mọi cách đọc CMUdict của một từ (từ có '-' thì tổ hợp từng phần), tối đa MAX_VARIANTS."""
    dictionary = _dictionary()
    parts = word.split('-')
    if any(part not in dictionary for part in parts):
        return None
    variants: list[list[RefPhone]] = [[]]
    for part in parts:
        variants = [
            prefix + [RefPhone(phone.rstrip('012'), int(phone[-1]) if phone[-1].isdigit() else None, index) for phone in pron]
            for prefix in variants
            for pron in dictionary[part]
        ][:MAX_VARIANTS]
    return variants


def reference_phones(words: list[str], choice: list[int] | None = None) -> list[list[RefPhone] | None]:
    """Cách đọc chuẩn từng từ; `choice[i]` chọn biến thể (mặc định biến thể đầu)."""
    result = []
    for index, word in enumerate(words):
        variants = pronunciation_variants(word, index)
        pick = choice[index] if choice else 0
        result.append(None if variants is None else variants[min(pick, len(variants) - 1)])
    return result


def phone_equal(ref: RefPhone, hyp: str) -> bool:
    return (ref.arpa == hyp or {ref.arpa, hyp} <= {'AA', 'AO'}
            or hyp == 'DX' and ref.arpa in {'T', 'D'}
            or ref.stress == 0 and ref.arpa in {'AH', 'IH', 'EH', 'UH', 'IY', 'ER'} and hyp in {'AH', 'IH', 'ER'})


def display_phone(phone: RefPhone) -> str:
    if phone.stress == 0 and phone.arpa in {'AH', 'ER'}:
        return {'AH': 'ə', 'ER': 'ɚ'}[phone.arpa]
    return ARPA_TO_IPA[phone.arpa]

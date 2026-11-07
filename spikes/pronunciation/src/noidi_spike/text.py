import re


def tokenize(text: str) -> list[str]:
    return [word for part in text.lower().split()
            if (word := re.sub(r'^[^a-z0-9]+|[^a-z0-9]+$', '', part))]

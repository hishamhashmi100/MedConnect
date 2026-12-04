"""Matching what a patient types in a search box."""

# A word starts at the beginning of the text or after anything that isn't a letter or digit,
# such as a space, a bracket or a hyphen
WORD_START = "(^|[^[:alnum:]])"


def literal(text):
    # Anything other than letters, digits and spaces is matched as itself
    return "".join(
        char if char.isalnum() or char.isspace() else f"\\{char}" for char in text.strip()
    )


def starts_word(column, text):
    """True where some word in the column starts with the text, ignoring case.

    So "p" finds "Panadol" and "Ponstan" but not "(12 capsules)", and "syrup" still finds
    "Calpol Syrup". Typing a longer text narrows it, as people expect from a search box.
    """
    return column.op("~*")(WORD_START + literal(text))


def starts_with(column, text):
    """True where the whole value starts with the text, ignoring case.

    Used for pharmacy names, which nearly all contain words like "Pharmacy" or "Medical":
    matching any word there would make one letter bring back a whole pharmacy's stock.
    """
    return column.op("~*")("^" + literal(text))

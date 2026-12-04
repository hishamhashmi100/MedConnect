"""Search boxes match the start of a word, so each letter typed narrows the list."""

from conftest import make_pharmacy


def names(client, q):
    return sorted(medicine["name"] for medicine in client.get("/api/medicines", params={"q": q}).json())


def stock(db):
    make_pharmacy(
        db,
        "clifton@example.com",
        "DSL-1001",
        name="Clifton Care",
        medicines=[
            ("Panadol 500mg (10 tablets)", 35, 50, False),
            ("Ponstan 250mg (10 tablets)", 60, 50, False),
            ("Amoxil 500mg (12 capsules)", 260, 50, True),
            ("Calpol Syrup 120ml", 140, 50, False),
        ],
    )


def test_one_letter_finds_medicines_starting_with_it(client, db):
    stock(db)
    # "capsules" has a p inside it, but no word in it starts with p
    assert names(client, "p") == ["Panadol 500mg (10 tablets)", "Ponstan 250mg (10 tablets)"]
    assert names(client, "pa") == ["Panadol 500mg (10 tablets)"]
    assert names(client, "P") == names(client, "p")


def test_later_words_and_pharmacy_names_match_too(client, db):
    stock(db)
    assert names(client, "syrup") == ["Calpol Syrup 120ml"]
    assert names(client, "caps") == ["Amoxil 500mg (12 capsules)"]
    assert len(names(client, "clifton")) == 4
    # The middle of a word is not a match
    assert names(client, "adol") == []


def test_pharmacy_names_match_from_the_start(client, db):
    stock(db)
    make_pharmacy(
        db,
        "gulshan@example.com",
        "DSL-1002",
        name="Gulshan Pharmacy",
        medicines=[("Brufen 400mg (10 tablets)", 70, 50, False)],
    )
    assert names(client, "gul") == ["Brufen 400mg (10 tablets)"]
    # "Pharmacy" is in the name, but p should still only bring back medicines starting with p
    assert names(client, "p") == ["Panadol 500mg (10 tablets)", "Ponstan 250mg (10 tablets)"]


def test_symbols_in_a_search_are_taken_literally(client, db):
    stock(db)
    assert names(client, "(12") == ["Amoxil 500mg (12 capsules)"]
    for odd in ("%", "_", ".*", "[", "\\", "a+b", "(("):
        assert client.get("/api/medicines", params={"q": odd}).status_code == 200

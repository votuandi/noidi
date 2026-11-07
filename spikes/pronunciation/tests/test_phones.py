from noidi_spike.phones import reference_phones, phone_equal, RefPhone, MODEL_TO_ARPA, ARPA_TO_IPA


def test_reference():
    assert [p.arpa for p in reference_phones(['sign-up'])[0]] == ['S', 'AY', 'N', 'AH', 'P']
    assert reference_phones(['qzxv']) == [None]
    assert len(ARPA_TO_IPA) == 39


def test_equal():
    assert phone_equal(RefPhone('T', None, 0), MODEL_TO_ARPA['ɾ'][0])
    assert phone_equal(RefPhone('AO', 1, 0), 'AA')
    assert phone_equal(RefPhone('IH', 0, 0), 'AH')
    assert not phone_equal(RefPhone('IH', 1, 0), 'AH')

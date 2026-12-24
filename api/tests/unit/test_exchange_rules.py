import re
from pathlib import Path

import pytest

from app.modules.exchanges.rules import winning_amount
from app.modules.shipping import tariff


@pytest.mark.parametrize(
    ("votes", "winner"),
    [
        ({300: 5, 500: 9, 750: 4}, 500),
        ({300: 2, 500: 4, 750: 4}, 500),  # tied: the lower of the leaders, not the lowest overall
        ({750: 1, 300: 1}, 300),
        ({500: 0, 300: 0}, 300),
        ({300: 0, 750: 1}, 750),
    ],
)
def test_winner(votes, winner):
    assert winning_amount(votes) == winner


def test_estimates_never_claim_to_know_the_tax():
    national, one_state = tariff.estimate_postage(None), tariff.estimate_postage(["KA"])
    assert (national.from_paise, national.to_paise) == (7600, 9000)
    assert (one_state.from_paise, one_state.to_paise) == (7600, 7600)
    assert tariff.estimate_postage(["KA", "KL"]).to_paise == 9000
    assert national.tax_paise is None
    assert national.price_kind == "published_tariff"


def test_landing_page_quotes_the_same_tariff():
    web = (Path(__file__).parents[3] / "web/lib/tariff.ts").read_text()
    prices = re.search(r"upTo500g: \{ withinState: (\d+), otherStates: (\d+) \}", web)
    assert prices
    assert (int(prices[1]), int(prices[2])) == (tariff.WITHIN_STATE, tariff.OTHER_STATES)
    assert tariff.SOURCE_URL in web

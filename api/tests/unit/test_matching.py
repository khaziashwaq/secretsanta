import random
from itertools import combinations, permutations

import pytest

from app.modules.matching.rules import make_ring, mend


def pairs(*names):
    return {frozenset(name) for name in names}


def assert_valid(gives, people, blocked=frozenset()):
    assert set(gives) == set(gives.values()) == set(people)
    assert all(a != b and frozenset((a, b)) not in blocked for a, b in gives.items())


def possible(people, blocked):
    """Every order, tried by hand."""
    first, *rest = people
    return any(
        all(frozenset(p) not in blocked for p in zip((first, *o), (*o, first), strict=True))
        for o in permutations(rest)
    )


class TestRing:
    @pytest.mark.parametrize("count", [*range(3, 41), 99, 250, 499, 500])
    def test_everyone_gives_and_receives_once_and_nobody_swaps(self, count):
        people = list(range(count))
        gives = make_ring(people)
        assert_valid(gives, people)
        assert not any(gives[gives[p]] == p for p in people)
        seen, at = 0, 0
        while True:
            seen, at = seen + 1, gives[at]
            if at == 0:
                break
        assert seen == count  # one ring, not several

    @pytest.mark.parametrize("seed", range(20))
    def test_respects_blocks_in_large_groups(self, seed):
        rng = random.Random(seed)
        people = list(range(rng.choice([20, 100, 500])))
        blocked = {frozenset(rng.sample(people, 2)) for _ in range(len(people) * 2)}
        gives = make_ring(people, blocked, rng)
        assert_valid(gives, people, blocked)

    def test_finds_a_ring_exactly_when_one_exists(self):
        """Every possible set of blocks among five people."""
        people = list("ABCDE")
        every = [frozenset(p) for p in combinations(people, 2)]
        answers = set()
        for bits in range(2 ** len(every)):
            blocked = {p for i, p in enumerate(every) if bits >> i & 1}
            gives = make_ring(people, blocked, random.Random(bits))
            assert (gives is not None) == possible(people, blocked)
            answers.add(gives is not None)
            if gives:
                assert_valid(gives, people, blocked)
        assert answers == {True, False}

    @pytest.mark.parametrize("size", [8, 60, 500])
    def test_people_blocked_by_nearly_everyone_still_fit(self, size):
        people = list(range(size))
        blocked = {frozenset((0, other)) for other in range(3, size)}
        blocked |= {frozenset((5, other)) for other in range(size) if other not in (1, 5, 6)}
        assert_valid(make_ring(people, blocked), people, blocked)

    def test_hopeless_large_group_gives_up_quickly(self):
        people = list(range(500))
        blocked = {frozenset((0, other)) for other in range(2, 500)}
        assert make_ring(people, blocked) is None

    def test_everyone_is_equally_likely(self):
        rng = random.Random(1)
        counts = {name: 0 for name in "BCDE"}
        for _ in range(4000):
            counts[make_ring(list("ABCDE"), rng=rng)["A"]] += 1
        assert all(900 < n < 1100 for n in counts.values())

    @pytest.mark.parametrize("people", [[], ["A"], ["A", "B"], ["A", "B", "A"]])
    def test_refuses_nonsense(self, people):
        with pytest.raises(ValueError):
            make_ring(people)


class TestMend:
    RING = {"A": "B", "B": "C", "C": "D", "D": "E", "E": "A"}

    def test_the_santa_of_whoever_left_takes_their_recipient(self):
        assert mend(self.RING, set("ACDE")) == {"A": "C", "C": "D", "D": "E", "E": "A"}

    def test_a_blocked_repair_moves_one_more_santa(self):
        after = mend(self.RING, set("ACDE"), pairs("AC"))
        assert_valid(after, "ACDE", pairs("AC"))
        assert sum(after[p] != self.RING[p] for p in after) == 2

    def test_nothing_to_do_changes_nothing(self):
        assert mend(self.RING, set("ABCDE")) == self.RING

    def test_a_new_block_between_matched_people(self):
        after = mend(self.RING, set("ABCDE"), pairs("AB"))
        assert_valid(after, "ABCDE", pairs("AB"))
        assert after["A"] != "B"

    def test_three_becomes_a_swap_because_nothing_else_is_possible(self):
        assert mend({"A": "B", "B": "C", "C": "A"}, {"A", "C"}) == {"A": "C", "C": "A"}

    @pytest.mark.parametrize("left", [{"A"}, set()])
    def test_nobody_can_give_to_themselves(self, left):
        assert mend({"A": "B", "B": "C", "C": "A"}, left) in (None, {})

    def test_impossible(self):
        assert mend({"A": "B", "B": "C", "C": "A"}, {"A", "C"}, pairs("AC")) is None

    @pytest.mark.parametrize("seed", range(60))
    def test_repeated_withdrawals_and_blocks(self, seed):
        rng = random.Random(seed)
        people = set(range(rng.choice([4, 5, 7, 12, 60])))
        gives, blocked = make_ring(sorted(people), rng=rng), set()
        while len(people) > 3:
            if rng.random() < 0.6:
                people.remove(rng.choice(sorted(people)))
            else:
                blocked.add(frozenset(rng.sample(sorted(people), 2)))
            kept = sum(
                s in people and r in people and frozenset((s, r)) not in blocked for s, r in gives.items()
            )
            after = mend(gives, people, blocked, rng)
            if after is None:
                assert not derangement_exists(sorted(people), blocked)
                return
            assert_valid(after, people, blocked)
            if len(people) >= 12:  # with room to choose, only the broken links and one helper each move
                assert sum(after[p] != gives.get(p) for p in people) <= 2 * (len(people) - kept)
            gives = after


def derangement_exists(people, blocked):
    assert len(people) <= 8
    return any(
        all(a != b and frozenset((a, b)) not in blocked for a, b in zip(people, order, strict=True))
        for order in permutations(people)
    )

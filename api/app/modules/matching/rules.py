"""Who gives to whom. Pure functions: no database, no clock.

`blocked` holds unordered pairs who must never be matched, in either direction.
"""

import random
import secrets
from collections import Counter, deque
from collections.abc import Collection, Hashable, Mapping, Sequence

Blocks = Collection[frozenset[Hashable]]

_secure = secrets.SystemRandom()
SHUFFLES = 20
EXHAUSTIVE = 9  # up to this many people, trying every order is quick
MOVES = 200
SEARCH_STEPS = 50_000
MEND_ATTEMPTS = 25


def make_ring[P: Hashable](
    people: Sequence[P], blocked: Blocks = frozenset(), rng: random.Random = _secure
) -> dict[P, P] | None:
    """Everyone gives to the next person round one ring. None if no ring avoids every blocked pair.

    With three or more people a ring rules out self-gifts, shared recipients and pairs who simply swap.
    """
    if len(set(people)) != len(people) or len(people) < 3:
        raise ValueError("A ring needs at least three different people")
    blocks = Counter(person for pair in blocked if pair <= set(people) for person in pair)
    if any(len(people) - 1 - count < 2 for count in blocks.values()):
        return None  # everyone needs two neighbours
    order = list(people)
    for _ in range(SHUFFLES if len(people) > EXHAUSTIVE else 1):
        rng.shuffle(order)
        if _untangle(order, blocked, rng):
            return dict(_links(order))
    found = _search(order, blocked, rng)
    return dict(_links(found)) if found else None


def _links[P](order: Sequence[P]) -> list[tuple[P, P]]:
    return list(zip(order, [*order[1:], order[0]], strict=True))


def _untangle[P: Hashable](order: list[P], blocked: Blocks, rng: random.Random) -> bool:
    """Reverse stretches of the ring, in place, until no neighbours are blocked. False if it gets stuck."""

    def bad(a: P, b: P) -> int:
        return frozenset((a, b)) in blocked

    size = len(order)
    for _ in range(MOVES):
        broken = [i for i, (a, b) in enumerate(_links(order)) if bad(a, b)]
        if not broken:
            return True
        start = rng.choice(broken) + 1
        order[:] = order[start:] + order[:start]  # the broken link now joins the two ends
        first, last = order[0], order[-1]
        # Reversing order[:cut] swaps two links for two others. Sideways moves help it out of corners.
        gains = [
            (bad(last, first) + bad(order[cut - 1], order[cut]))
            - (bad(last, order[cut - 1]) + bad(first, order[cut]))
            for cut in range(1, size)
        ]
        most = max(gains)
        if most < 0:
            return False
        cut = 1 + rng.choice([i for i, gain in enumerate(gains) if gain == most])
        order[:cut] = reversed(order[:cut])
    return False


def _search[P: Hashable](people: list[P], blocked: Blocks, rng: random.Random) -> list[P] | None:
    """Try orders one by one, tightest choices first. Complete for small groups, bounded for large ones."""
    allowed = {a: [b for b in people if b != a and frozenset((a, b)) not in blocked] for a in people}
    start = min(people, key=lambda p: len(allowed[p]))
    ring, used, steps = [start], {start}, 0

    def choices(person: P) -> list[P]:
        free = [b for b in allowed[person] if b not in used]
        rng.shuffle(free)
        # Popped from the end, so whoever has the fewest places left to go is tried first.
        return sorted(free, key=lambda b: -sum(c not in used for c in allowed[b]))

    stack = [choices(start)]
    while stack:
        steps += 1
        if steps > SEARCH_STEPS:
            return None
        if len(ring) == len(people) and frozenset((ring[-1], start)) not in blocked:
            return ring
        if stack[-1]:
            person = stack[-1].pop()
            ring.append(person)
            used.add(person)
            stack.append(choices(person))
        else:
            stack.pop()
            used.discard(ring.pop())
    return None


def mend[P: Hashable](
    pairs: Mapping[P, P], people: Collection[P], blocked: Blocks = frozenset(), rng: random.Random = _secure
) -> dict[P, P] | None:
    """Repair matches after someone left or was blocked, changing as few as possible.

    `people` are those still taking part. None if they cannot all be matched. Among equally small
    repairs, one without two people swapping gifts is preferred.
    """
    kept = {
        santa: recipient
        for santa, recipient in pairs.items()
        if santa in people and recipient in people and frozenset((santa, recipient)) not in blocked
    }
    best: dict[P, P] | None = None
    best_score = (0, 0)
    for _ in range(MEND_ATTEMPTS):
        found = _fill(kept, list(people), blocked, rng)
        if found is None:
            return None  # whether everyone can be matched does not depend on the order tried
        swaps = sum(found.get(recipient) == santa for santa, recipient in found.items())
        changed = sum(pairs.get(santa) != recipient for santa, recipient in found.items())
        score = (swaps, changed)
        if best is None or score < best_score:
            best, best_score = found, score
        if best_score == (0, len(people) - len(kept)):
            break
    return best


def _fill[P: Hashable](
    kept: Mapping[P, P], people: list[P], blocked: Blocks, rng: random.Random
) -> dict[P, P] | None:
    """Give each person without a recipient one, by the shortest chain of reassignments."""
    gives = dict(kept)
    santa_of = {recipient: santa for santa, recipient in gives.items()}
    order = list(people)
    rng.shuffle(order)
    for person in order:
        if person in gives:
            continue
        reached_from: dict[P, P] = {}
        queue, end = deque([person]), None
        while queue and end is None:
            santa = queue.popleft()
            for recipient in order:
                if (
                    recipient == santa
                    or recipient in reached_from
                    or frozenset((santa, recipient)) in blocked
                    or gives.get(santa) == recipient
                ):
                    continue
                reached_from[recipient] = santa
                if recipient not in santa_of:
                    end = recipient
                    break
                queue.append(santa_of[recipient])
        if end is None:
            return None
        while True:  # walk back along the chain, handing each recipient to the Santa who reached them
            santa = reached_from[end]
            previous = gives.get(santa)
            gives[santa], santa_of[end] = end, santa
            if previous is None:
                break
            end = previous
    return gives

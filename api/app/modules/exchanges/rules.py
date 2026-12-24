"""Rules with no database, so they can be tested exhaustively."""


def winning_amount(votes: dict[int, int]) -> int:
    """Most votes wins. On a tie, or with no votes, the lower amount wins: it excludes fewest people."""
    return min(votes, key=lambda amount: (-votes[amount], amount))

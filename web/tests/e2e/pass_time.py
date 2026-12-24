"""Moves an exchange into the past, so that one of its deadlines passed a second ago.

Usage: pass_time.py DATABASE_URL SLUG DEADLINE
"""

import sys

import psycopg
from psycopg import sql

DATES = ("join_deadline", "voting_deadline", "matching_at", "dispatch_deadline", "delivery_deadline")

url, slug, deadline = sys.argv[1:]
with psycopg.connect(url) as connection:
    [(exchange_id, by)] = connection.execute(
        sql.SQL("SELECT id, {} - now() + interval '1 second' FROM exchanges WHERE slug = %s").format(
            sql.Identifier(deadline)
        ),
        [slug],
    ).fetchall()
    moves = sql.SQL(", ").join(sql.SQL("{0} = {0} - %(by)s").format(sql.Identifier(d)) for d in DATES)
    connection.execute(
        sql.SQL("UPDATE exchanges SET {} WHERE id = %(id)s").format(moves), {"by": by, "id": exchange_id}
    )
    connection.execute(
        "UPDATE exchange_members SET joined_at = joined_at - %s WHERE exchange_id = %s", [by, exchange_id]
    )

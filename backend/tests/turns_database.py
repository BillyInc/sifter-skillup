"""Two decisions at once, in every order of their database calls, without waiting.

``Turns.every_order`` runs both actions again and again. Before each call that
the other one can influence, an action stops and the test decides who goes on.
A situation that was already seen (the same stored rows, and the same answers
given to both) is not followed twice, which keeps the number of runs small.
Each action is a thread, but only one of them ever runs.
"""

import copy
import threading
from types import SimpleNamespace

from tests.review_database import _holds, _split


class _Stop(BaseException):
    """Ends an action whose situation was already followed."""


class _Actor(threading.Thread):
    def __init__(self, turns, action):
        super().__init__(daemon=True)
        self.turns, self.action = turns, action
        self.go, self.stopped = threading.Semaphore(0), threading.Semaphore(0)
        self.seen, self.result, self.over, self.end = [], None, False, False

    def run(self):
        self.go.acquire()
        try:
            if not self.end:
                self.result = self.action()
        except _Stop:
            pass
        except BaseException as exc:  # noqa: BLE001 - reported by the test
            self.result = exc
        self.over = True
        self.stopped.release()

    def step(self):
        """Run up to the next call, or to the end."""
        self.go.release()
        self.stopped.acquire()

    def pause(self):
        self.stopped.release()
        self.go.acquire()
        if self.end:
            raise _Stop


class _Query:
    """The part of the client's query the review routes use, on plain rows."""

    def __init__(self, turns, table):
        self.turns, self.table, self.rules, self.body, self.columns = turns, table, [], None, None

    def select(self, columns):
        self.columns = [c.strip() for c in columns.split(",")]
        return self

    def update(self, body):
        self.body = body
        return self

    def insert(self, row):
        self.turns.tables[self.table].insert(0, row)  # newest first
        return self.update({}).eq("id", row["id"])

    def or_(self, rule):
        self.rules.append(lambda row: any(_holds(row, *part.split(".", 1)) for part in _split(rule)))
        return self

    def eq(self, column, value):
        self.rules.append(lambda row: value is not None and row.get(column) == value)
        return self

    def is_(self, column, value):
        assert value == "null"
        self.rules.append(lambda row: row.get(column) is None)
        return self

    def in_(self, column, values):
        self.rules.append(lambda row: row.get(column) in values)
        return self

    def order(self, column, desc=False):
        return self  # the rows are kept in the order that is asked for

    def range(self, start, end):
        return self

    limit = order

    def execute(self):
        return SimpleNamespace(data=self.turns.call(self))


class Turns:
    def __init__(self, fixed):
        self.fixed = fixed  # the tables nobody writes to: reading them needs no turn
        self.tables, self.actors = {}, []

    def table(self, name):
        return _Query(self, name)

    def call(self, query):
        me = threading.current_thread()
        shared = query.table not in self.fixed
        if shared and isinstance(me, _Actor):
            me.pause()
        rows = [row for row in self.tables[query.table] if all(rule(row) for rule in query.rules)]
        if query.body is not None:
            for row in rows:
                row.update(query.body)
        columns = query.columns or ["id"]
        answer = [{c: row.get(c) for c in columns} for row in rows]
        if shared and isinstance(me, _Actor):
            me.seen.append(repr(answer))
        return answer

    def every_order(self, tables, *actions):
        """Yield the results of the actions, and leave the rows of that run in ``tables``, for each different end."""
        known, waiting = set(), [[]]
        while waiting:
            path = waiting.pop()
            self.tables = copy.deepcopy(tables)
            self.actors = [_Actor(self, action) for action in actions]
            for actor in self.actors:
                actor.start()
                actor.step()  # up to its first call
            turn, new = 0, True
            while not all(actor.over for actor in self.actors):
                if turn < len(path):
                    who = path[turn]
                else:
                    now = (repr(self.tables), *(tuple(actor.seen) for actor in self.actors))
                    if now in known:
                        new = False
                        break
                    known.add(now)
                    free = [n for n, actor in enumerate(self.actors) if not actor.over]
                    waiting += [path + [n] for n in free[1:]]
                    who = free[0]
                    path = path + [who]
                self.actors[who].step()
                turn += 1
            for actor in self.actors:
                if not actor.over:
                    actor.end = True
                    actor.step()
                actor.join()
            if new:
                yield [actor.result for actor in self.actors]

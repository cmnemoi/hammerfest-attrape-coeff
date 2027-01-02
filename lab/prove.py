"""Proves that the tool works: a robot plays the real game, tells the tool only what the screen shows, and follows its advice.

python lab/prove.py [--places] [--both-at-once] [--want=OBJECT] GAME... (needs setup, a few minutes per game)

A GAME is any number: it chooses the seed of the dice. With --want, the robot only wants the object with this number, as
in the advanced mode, and follows the whole plan: it can take the black lamp, then fly above the screen. With --places, it
shows where each letter of level 2 lands, as in the page when its box is ticked. With --both-at-once, two enemies always die
as if one bomb had killed them, like those of a player who is not lucky.

The robot kills the enemy of level 2 with real bombs. In the next levels it throws them out of the level at once.
"""

import json
import math
import random
import subprocess
import sys
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from itertools import cycle, pairwise
from pathlib import Path
from typing import ClassVar

from real_game import Continuation, Hold, Moment, Picture, Played, RealGame

from low_detail import prepare_in_low_detail
from record_levels import (
    FIRST_ID_OF_POINTS,
    FRAMES_BEFORE_THE_GAME,
    FRAMES_BETWEEN_LETTERS,
    FRAMES_TO_LAND,
    GAME,
    LETTER,
    MOST_ENEMIES_KILLED_AT_ONCE,
    STEPS_ON_THE_SPOT,
    TILE,
    WATCHED,
    letters_shown,
    objects_shown,
)
from write_catalogue import COLUMNS, LETTERS

ADVISER = ["node", str(Path(__file__).resolve().parents[1] / "advise.js")]
IGOR = f"{GAME}::lists::4::0"
ENEMIES = f"{GAME}::lists::16"
ENEMY = f"{ENEMIES}::0"
MOST_ENEMIES = 2
BOMBS_AT_ONCE = 6
"""With the black lamp."""
BLACK_LAMP = 5
WATCHED_BY_THE_ROBOT = WATCHED | {
    "level": f"{GAME}::world::currentId",
    "igor_is_dying": f"{IGOR}::fl_kill",
    "enemies": f"{GAME}::lists::16::length",
    **{f"bomb{index}": f"{GAME}::lists::5::{index}::uniqId" for index in range(BOMBS_AT_ONCE)},
    "bombs_at_once": f"{IGOR}::maxBombs",
    "igor_x": f"{IGOR}::x",
    "igor_y": f"{IGOR}::y",
    **{f"enemy{index}_{part}": f"{ENEMIES}::{index}::{part}" for index in range(MOST_ENEMIES) for part in ("x", "y")},
    "enemy_is_frozen": f"{ENEMY}::fl_freeze",
    "enemy_is_on_the_ground": f"{ENEMY}::fl_stable",
}

SEED = 20270101
BOTH_AT_ONCE = "--both-at-once"
FIRST_LEVEL = 2
TIME_OF_A_GAME = 1791142419001000
OUT_OF_THE_LEVEL = (200, 530)
EXIT = (200, 530)
ATTEMPTS_AT_ONCE = 24
FRAMES_TO_KILL = 220
FRAMES_TO_DIE = 30
FRAMES_TO_SEE_THE_EFFECT = 380
FRAMES_TO_SEE_THE_POINTS = 520
FRAMES_PER_SECOND = 40
FRAMES_BEFORE_THE_FIREBALL = 52 * FRAMES_PER_SECOND
FRAMES_PER_BOMB = 34
FRAMES_PER_BOMB_WITH_THE_LAMP = 20
SAFE_PLACES = {3: (340, 175), 5: (80, 115), 6: (340, 155)}
"""In level 3, the points object appears where Igor arrives, and a door to other levels opens at the left once it is clear.
In level 5, an enemy can jump down to an Igor who stays low, and fall out of the level. In level 6, Igor throws blue bombs
once he has gone through the ray, and a blue bomb never rolls the dice."""
TAKEOFFS = {3: (140, 115), 4: (200, 210), 5: (320, 110), 6: (230, 115)}
"""On a high platform of each level."""
JUMP = [Hold("U", 2), Hold("", 12)]
HIGH = -40
FRAMES_ASIDE = 12
FRAMES_ASIDE_TO_CLIMB = 9
SHARE_OF_BOMBS_MISCOUNTED_IN_THE_AIR = 0.01
WALK_OVER_AN_OBJECT = [Hold("L", 8), Hold("R", 8)]
"""Igor only takes an object when he comes in its place."""
FARTHEST_STEP = 40
STEPS_AT_ONCE_WHEN_ALONE = 10
MOST_BOMBS_MISCOUNTED = 3
"""Before a death, when a person loses count."""
MOST_BOMBS_MISSED = 4
"""In a fight that nobody counts."""
TOO_CLOSE = 90
"""An enemy does not reach Igor before the next look at it."""
FRAMES_TO_LEAVE = 200
FRAMES_OF_A_BOMB = 80
ONE_MORE_BOMB = [Hold("S", 2), Hold("", 6)]
WAIT_FOR_A_BOMB = STEPS_ON_THE_SPOT * 4


type Keys = list[Hold]


class TheFireballIsComing(Exception):
    """Before the end of the bombs."""


class IgorFellFromTheSky(Exception):
    """Before the end of the bombs."""


class IgorHasNoLifeLeft(Exception):
    """The robot does not fight: the enemies can kill him while he waits."""


class IgorDidNotLeave(Exception):
    """Something killed him on his way out."""


@dataclass
class Adviser:
    """The tool, in the hands of the robot."""

    process: subprocess.Popen
    answer: dict = field(default_factory=dict)

    def tell(self, *events: dict) -> None:
        self.process.stdin.write(json.dumps(events) + "\n")
        self.process.stdin.flush()
        self.answer = json.loads(self.process.stdout.readline())


@contextmanager
def an_adviser(options: list[str]) -> Iterator[Adviser]:
    with subprocess.Popen([*ADVISER, *options], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as process:
        yield Adviser(process)
        process.stdin.close()


LAST_LETTER_OF_THE_STARS = 2


class Robot:
    _keys_that_killed: ClassVar[list[Keys]] = []
    """The enemy of level 2 moves the same way in many games: what killed it once works again."""

    def __init__(
        self, game: RealGame, adviser: Adviser, start: Moment, chance: random.Random, *, kills_both_at_once: bool
    ) -> None:
        self._kills_both_at_once = kills_both_at_once
        self._game = game
        self._adviser = adviser
        self._now = start
        self._chance = chance
        self._pictures_here: list[Picture] = []
        self._has_the_lamp = False
        self._arrive()

    def follow_the_advice(self) -> bool | None:
        """Does each step until the tool promises an object, and tells if the real game shows it."""
        ways_to_do = {
            "effect": self._tell_the_effect,
            "letter": self._tell_the_next_letter,
            "letterName": self._tell_the_name_of_the_letter,
            "points": self._tell_the_points,
            "kill": self._kill_everyone,
            "die": self._die_with_the_fireball,
            "leave": self._leave_after_the_bombs,
            "plan": self._agree_to_the_plan,
            "fly": self._fly_above_the_screen,
            "take": self._take_the_lamp,
        }
        self._adviser.tell()
        while (step := self._adviser.answer["step"])["kind"] in ways_to_do and not _is_lost(step):
            print(f"  level {self._now.picture['level']:.0f}: {_in_words(step)}, {self._belief()}", flush=True)
            ways_to_do[step["kind"]](step)
        if step["kind"] != "promise":
            print(f"  {step['kind']}")
            return None
        return self._shows(step["object"])

    def _belief(self) -> str:
        """Right when the tool and the game have the same dice. During an entry or after a fight, it can be late."""
        certainty, state = self._adviser.answer["certainty"], self._adviser.answer["state"]
        is_right = state == self._now.picture["dice"]
        return f"sure at {certainty:.0%}, {'right' if is_right else 'not right yet'}"

    def _agree_to_the_plan(self, step: dict) -> None:
        route = step["route"]
        print(
            f"  the plan: {route['bombsInAll']} bombs and {route['deathsInAll']} deaths in {route['seconds'] / 60:.0f} min"
        )
        for stage in route["stages"]:
            print(f"    {_stage_in_words(stage)}")
        self._adviser.tell({"type": "agreed"})

    def _fly_above_the_screen(self, step: dict) -> None:
        """Igor throws a bomb on one side, then on the other one. Each explosion throws him up."""
        takeoff = TAKEOFFS[int(self._now.picture["level"])]
        self._now = self._game.call(self._now, f"{IGOR}::moveTo", *takeoff)
        self._play([*STEPS_ON_THE_SPOT, *JUMP])
        start, lives = self._now.picture["frame"], self._now.picture["lives"]
        exploded, sides = 0, cycle("RL")
        while exploded + len(_bombs_shown(self._now.picture)) < step["bombs"]:
            before = self._now.picture
            is_high = before["igor_y"] < HIGH
            pictures = self._play([Hold("S", 1), Hold(next(sides), FRAMES_ASIDE if is_high else FRAMES_ASIDE_TO_CLIMB)])
            exploded += _count_what_happens([before, *pictures])["bomb"]
            if self._now.picture["lives"] != lives:
                raise IgorFellFromTheSky
        print(
            f"  {exploded} bombs in {(self._now.picture['frame'] - start) / FRAMES_PER_SECOND:.0f} seconds in the air"
        )
        exploded += self._wait_for_the_fireball()
        slip = round(step["bombs"] * SHARE_OF_BOMBS_MISCOUNTED_IN_THE_AIR)
        told = exploded + self._chance.randint(-slip, slip)
        print(f"  {exploded} bombs exploded, and the robot tells {told}")
        self._adviser.tell({"type": "flight", "count": told}, {"type": "deathWithTheFireball"})

    def _take_the_lamp(self, _step: dict) -> None:
        while not (lamps := [seen for seen in objects_shown(self._now.picture, "special") if seen["id"] == BLACK_LAMP]):
            self._stay_in_a_safe_place()
            self._send_the_enemies_away()
            self._play(STEPS_ON_THE_SPOT)
        bombs_at_once = self._now.picture["bombs_at_once"]
        self._now = self._game.call(self._now, f"{IGOR}::moveTo", lamps[0]["x"], lamps[0]["y"])
        while self._now.picture["bombs_at_once"] == bombs_at_once:
            self._play(WALK_OVER_AN_OBJECT)
        self._has_the_lamp = True
        self._adviser.tell({"type": "effectTaken", "object": BLACK_LAMP})

    def _tell_the_effect(self, _step: dict) -> None:
        self._wait_until(FRAMES_TO_SEE_THE_EFFECT)
        effects = [int(seen["id"]) for seen in self._shown_here("special") if seen["id"] != LETTER]
        self._adviser.tell(_sighting("effect", effects))

    def _tell_the_points(self, _step: dict) -> None:
        self._wait_until(FRAMES_TO_SEE_THE_POINTS)
        specials = self._shown_here("special")
        points = [FIRST_ID_OF_POINTS + int(seen["id"]) for seen in self._shown_here("object") if seen not in specials]
        self._adviser.tell(_sighting("points", points))

    def _tell_the_name_of_the_letter(self, _step: dict) -> None:
        self._wait_until(FRAMES_BETWEEN_LETTERS + FRAMES_TO_LAND)
        names = [list(LETTERS)[int(seen["subId"])] for seen in self._shown_here("special") if seen["id"] == LETTER]
        self._adviser.tell(_sighting("letter", names))

    def _tell_the_next_letter(self, step: dict) -> None:
        """Nobody sees a letter that falls on Igor: he takes it at once."""
        if step.get("isAfterAFight"):
            self._letters_not_told = self._letters_fallen() + 1 - step["number"]
        number_in_the_game = step["number"] + self._letters_not_told
        if step.get("isOptional") and number_in_the_game * FRAMES_BETWEEN_LETTERS > FRAMES_BEFORE_THE_FIREBALL:
            self._adviser.tell({"type": "enoughLetters"})
            return
        self._wait_until(number_in_the_game * FRAMES_BETWEEN_LETTERS + FRAMES_TO_LAND)
        letters = letters_shown(self._now.picture)
        self._tell_the_letters_until(step["number"], _cell_of(letters[0]) if letters else None)

    def _letters_fallen(self) -> int:
        return int((self._now.picture["frame"] - self._arrival) // FRAMES_BETWEEN_LETTERS)

    def _tell_the_letters_until(self, number: int, last_cell: int | None) -> None:
        cells = [None] * (number - self._letters_told - 1) + [last_cell]
        self._letters_told = number
        self._adviser.tell(*[{"type": "fall", "cell": cell} for cell in cells])

    def _shown_here(self, kind: str) -> list[Picture]:
        return [seen for picture in self._pictures_here for seen in objects_shown(picture, kind)]

    def _wait_until(self, frame_of_the_level: int) -> None:
        while (left := int(self._arrival + frame_of_the_level - self._now.picture["frame"]) // 2) > 0:
            self._stay_in_a_safe_place()
            self._send_the_enemies_away()
            self._play(STEPS_ON_THE_SPOT * min(left, FARTHEST_STEP))

    def _arrive(self) -> None:
        """The dice roll when the level begins."""
        before = self._now.picture["dice"]
        while self._now.picture["dice"] == before:
            self._play(STEPS_ON_THE_SPOT)
        self._arrival = self._now.picture["frame"]
        self._last_death = self._arrival
        self._homes = [_place_of(f"enemy{index}", self._now.picture) for index in range(MOST_ENEMIES)]
        self._pictures_here = []
        self._letters_told = 0
        self._letters_not_told = 0

    def _stay_in_a_safe_place(self) -> None:
        """A dying Igor must fall out of the screen: the game takes his life there."""
        if self._now.picture["igor_is_dying"]:
            return
        place = SAFE_PLACES.get(self._now.picture["level"])
        igor = _place_of("igor", self._now.picture)
        if place and igor and math.dist(igor, place) > FARTHEST_STEP:
            self._now = self._game.call(self._now, f"{IGOR}::moveTo", *place)

    def _send_the_enemies_away(self) -> None:
        """A player would dodge them. Here, each one goes back to where it was at the beginning."""
        igor = _place_of("igor", self._now.picture)
        for index, home in enumerate(self._homes):
            enemy = _place_of(f"enemy{index}", self._now.picture)
            if igor and enemy and home and math.dist(igor, enemy) < TOO_CLOSE:
                self._now = self._game.call(self._now, f"{ENEMIES}::{index}::moveTo", *home)

    def _kill_everyone(self, step: dict) -> None:
        if step["isAfterTheStars"]:
            self._wait_until(LAST_LETTER_OF_THE_STARS * FRAMES_BETWEEN_LETTERS + FRAMES_TO_LAND)
            self._tell_the_letters_until(LAST_LETTER_OF_THE_STARS, None)
        is_counted = step["counts"] != "nothing"
        if self._now.picture["level"] == FIRST_LEVEL:
            self._kill_with_bombs(is_counted=is_counted)
            return
        if self._kills_both_at_once and self._now.picture["enemies"] == MOST_ENEMIES:
            self._kill_both_at_once()
            return
        enemies_to_spare = 1 if step.get("isTheFirst") else 0
        while self._now.picture["enemies"] > enemies_to_spare:
            self._now = self._game.call(self._now, f"{ENEMY}::moveTo", *OUT_OF_THE_LEVEL)
            self._play(STEPS_ON_THE_SPOT * FRAMES_TO_DIE)
            if not is_counted:
                self._miss_some_bombs()
        death = [{"type": "death"}] if is_counted else [{"type": "uncountedFight"}, {"type": "death"}]
        self._adviser.tell(*death * step["enemies"])
        self._letters_told += 0 if is_counted else step["enemies"]

    def _kill_both_at_once(self) -> None:
        self._now = self._game.call(self._now, f"{GAME}::statsMan::write", MOST_ENEMIES_KILLED_AT_ONCE, MOST_ENEMIES)
        for index in range(MOST_ENEMIES):
            self._now = self._game.call(self._now, f"{ENEMIES}::{index}::moveTo", *OUT_OF_THE_LEVEL)
        self._play(STEPS_ON_THE_SPOT * FRAMES_TO_DIE)
        self._miss_some_bombs()
        self._adviser.tell(*[{"type": "uncountedFight"}, {"type": "death"}] * MOST_ENEMIES, {"type": "doubleKill"})

    def _miss_some_bombs(self) -> None:
        """The tool must find the dice again without knowing how many."""
        self._explode(self._chance.randint(1, MOST_BOMBS_MISSED))

    def _kill_with_bombs(self, *, is_counted: bool) -> None:
        """Tries the keys of the other games, then random ones, and counts what a player would count."""
        attempts = list(self._keys_that_killed)
        while not any(self._kills(keys, is_counted=is_counted) for keys in attempts):
            attempts = self._new_keys_that_kill()

    def _kills(self, keys: Keys, *, is_counted: bool) -> bool:
        played = self._game.play(self._now, keys)
        if not self._is_a_clean_kill(played):
            self._game.forget(played.end)
            return False
        if keys not in self._keys_that_killed:
            self._keys_that_killed.append(keys)
        if is_counted:
            self._tell_what_happened([self._now.picture, *played.pictures])
        else:
            self._adviser.tell({"type": "uncountedFight"}, {"type": "death"})
        self._now = played.end
        return True

    def _new_keys_that_kill(self) -> list[Keys]:
        attempts = [list(self._random_keys()) for _ in range(ATTEMPTS_AT_ONCE)]
        results = self._game.play_all([Continuation(self._now, keys) for keys in attempts])
        for played in results:
            self._game.forget(played.end)
        return [keys for keys, played in zip(attempts, results, strict=True) if self._is_a_clean_kill(played)]

    def _is_a_clean_kill(self, played: Played) -> bool:
        end = played.end.picture
        is_alive = end["lives"] == self._now.picture["lives"] and not end["igor_is_dying"]
        is_over = end["enemies"] == 0 and not _bombs_shown(end)
        is_still_here = end["level"] == self._now.picture["level"]
        return is_alive and is_over and is_still_here and not _a_letter_falls(played.pictures)

    def _tell_what_happened(self, pictures: list[Picture]) -> None:
        events = _count_what_happens(pictures)
        print(f"  the enemy is dead: {dict(events)}")
        self._adviser.tell(*[{"type": kind} for kind in events.elements()])

    def _random_keys(self) -> Iterator[Hold]:
        frames = 0
        while frames < FRAMES_TO_KILL:
            hold = Hold(
                self._chance.choice(["L", "R", "LU", "RU", "LS", "RS", "S", "D"]),
                self._chance.choice([2, 5, 9, 17, 30]),
            )
            frames += hold.frames
            yield hold
        yield from STEPS_ON_THE_SPOT * (FRAMES_OF_A_BOMB // 2)

    def _leave_after_the_bombs(self, step: dict) -> None:
        exploded = self._explode(step["bombs"])
        self._leave()
        self._adviser.tell(*[{"type": "bomb"}] * exploded, {"type": "departure"})

    def _die_with_the_fireball(self, step: dict) -> None:
        exploded = self._explode(min(step["bombs"], self._bombs_before_the_fireball()))
        self._wait_for_the_fireball()
        told = max(0, exploded + self._chance.randint(-MOST_BOMBS_MISCOUNTED, MOST_BOMBS_MISCOUNTED))
        print(f"  {exploded} bombs exploded, and the robot tells {told}")
        self._adviser.tell({"type": "aboutBombs", "count": told}, {"type": "deathWithTheFireball"})
        self._letters_not_told = 0
        if self._adviser.answer["step"]["kind"] == "letter":
            self._letters_told = self._adviser.answer["step"]["number"] - 1

    def _wait_for_the_fireball(self) -> int:
        """Counts the last bombs."""
        lives, exploded = self._now.picture["lives"], 0
        while self._now.picture["lives"] == lives:
            self._stay_in_a_safe_place()
            self._send_the_enemies_away()
            before = self._now.picture
            is_alone = before["enemies"] == 0
            steps = STEPS_ON_THE_SPOT * (STEPS_AT_ONCE_WHEN_ALONE if is_alone else 1)
            exploded += _count_what_happens([before, *self._play(steps)])["bomb"]
        self._last_death = self._now.picture["frame"]
        self._has_the_lamp = False
        print(f"  Igor died {(self._last_death - self._arrival) / FRAMES_PER_SECOND:.0f} seconds after his entry")
        return exploded

    def _explode(self, count: int) -> int:
        if count > self._bombs_before_the_fireball():
            raise TheFireballIsComing
        exploded = 0
        while exploded < count:
            self._stay_in_a_safe_place()
            self._send_the_enemies_away()
            left = count - exploded - len(_bombs_shown(self._now.picture))
            before = self._now.picture
            pictures = self._play(ONE_MORE_BOMB if left > 0 else WAIT_FOR_A_BOMB)
            exploded += _count_what_happens([before, *pictures])["bomb"]
        return exploded

    def _bombs_before_the_fireball(self) -> int:
        frames_left = max(self._arrival, self._last_death) + FRAMES_BEFORE_THE_FIREBALL - self._now.picture["frame"]
        return max(0, int(frames_left // (FRAMES_PER_BOMB_WITH_THE_LAMP if self._has_the_lamp else FRAMES_PER_BOMB)))

    def _leave(self) -> None:
        self._now = self._game.call(self._now, f"{IGOR}::moveTo", *EXIT)
        level, left_at = self._now.picture["level"], self._now.picture["frame"]
        while self._now.picture["level"] == level:
            self._play(STEPS_ON_THE_SPOT)
            if self._now.picture["frame"] > left_at + FRAMES_TO_LEAVE:
                raise IgorDidNotLeave
        self._arrive()

    def _shows(self, promised: dict) -> bool:
        self._wait_until(FRAMES_TO_SEE_THE_POINTS)
        effects = {seen["id"] for seen in self._shown_here("special") if seen["id"] != LETTER}
        points = {FIRST_ID_OF_POINTS + seen["id"] for seen in self._shown_here("object")}
        is_here = promised["id"] in effects | points
        print(f"  the tool promised {promised['name']}: {'it is here' if is_here else 'IT IS NOT HERE'}")
        return is_here

    def _play(self, holds: list[Hold]) -> list[Picture]:
        previous = self._now
        played = self._game.play(previous, holds)
        self._now = played.end
        self._game.forget(previous)
        self._pictures_here += played.pictures
        if self._now.picture["lives"] is None:
            raise IgorHasNoLifeLeft
        return played.pictures


def _place_of(name: str, picture: Picture) -> tuple[float, float] | None:
    """None when there is no such enemy."""
    place = picture[f"{name}_x"], picture[f"{name}_y"]
    return None if None in place else place


def _cell_of(letter: Picture) -> int:
    row = int(letter["y"] // TILE) - 1
    return row * COLUMNS + int(letter["x"] // TILE)


def _bombs_shown(picture: Picture) -> set[float]:
    return {picture[f"bomb{index}"] for index in range(BOMBS_AT_ONCE)} - {None}


def _a_letter_falls(pictures: list[Picture]) -> bool:
    return any(letters_shown(after) and not letters_shown(before) for before, after in pairwise(pictures))


def _count_what_happens(pictures: list[Picture]) -> Counter:
    events: Counter = Counter()
    for before, after in pairwise(pictures):
        events["bomb"] += len(_bombs_shown(before) - _bombs_shown(after))
        events["death"] += max(0, int(before["enemies"] - after["enemies"]))
        lands = after["enemy_is_frozen"] and after["enemy_is_on_the_ground"] and not before["enemy_is_on_the_ground"]
        events["landing"] += bool(lands)
    return events


def _sighting(clue: str, seen: list) -> dict:
    """A clue stays unknown when Igor took the object as soon as it appeared."""
    return {"type": "sighting", "sighting": {clue: seen[0] if seen else None}}


def _is_lost(step: dict) -> bool:
    return step["kind"] == "plan" and step["route"] is None


def _stage_in_words(stage: dict) -> str:
    flight = " above the screen" if stage.get("isAFlight") else ""
    lamp = "take the lamp, then " if stage.get("takesTheLamp") else ""
    return f"level {stage['level']}: {lamp}{stage.get('bombsInTheLevel', stage['bombs'])} bombs{flight}"


def _in_words(step: dict) -> str:
    return " ".join(str(step[part]) for part in ("kind", "number", "bombs") if part in step)


def prove(number: int, options: list[str]) -> bool | None:
    """Tells if the object of the tool appears. Nothing when no route leads to an object before level 7."""
    files = prepare_in_low_detail()
    time = TIME_OF_A_GAME + 1_234_567 * number
    with (
        RealGame(files, watched=WATCHED_BY_THE_ROBOT, time_of_the_first_roll=time) as game,
        an_adviser(options) as adviser,
    ):
        beginning = game.play(game.beginning, [Hold("", FRAMES_BEFORE_THE_GAME)]).end
        arrival = game.call(beginning, f"{GAME}::goto", FIRST_LEVEL)
        try:
            chance = random.Random(SEED + number)
            robot = Robot(game, adviser, arrival, chance, kills_both_at_once=BOTH_AT_ONCE in options)
            return robot.follow_the_advice()
        except TheFireballIsComing:
            print("  the robot cannot dodge the fireball")
            return None
        except IgorFellFromTheSky:
            print("  the robot fell from the sky")
            return None
        except IgorHasNoLifeLeft:
            print("  the robot has no life left")
            return None


if __name__ == "__main__":
    options = [word for word in sys.argv[1:] if word.startswith("--")]
    for number in map(int, sys.argv[1 + len(options) :]):
        print(f"game {number}", flush=True)
        prove(number, options)

# Check the tool in the real game

This guide shows how to check the promises of the tool with a robot. It plays the real game, tells the tool what the screen shows, and follows its orders.

## Install the real game

The robot needs [hammerfest-tas-ai](https://github.com/cmnemoi/hammerfest-tas-ai). [Install it](https://github.com/cmnemoi/hammerfest-tas-ai/blob/main/docs/get-started.md), with its `mise run setup`, in the folder next to this one. If it is elsewhere, give its full path in `HAMMERFEST_TAS_AI`.

## Play games

```console
mise run prove 205 206
```

Each number is one game: it chooses the dice. A game takes about a minute, sometimes more. At the end, the robot tells if the promised object is there:

```
the tool promised Livre des champignons: it is here
```

With `--places`, the robot also shows where each letter of level 2 lands. This is what the page asks by default:

```console
mise run prove --places 21 22
```

With `--both-at-once`, two enemies always die as if one bomb had killed them. The tool must still know the seed in the next level.

To check the advanced mode, add `--want` with the number of an object. The numbers are in `site/domain/catalogue.js`. The robot follows the whole plan, with the black lamp and the flight if it needs them:

```console
mise run prove --want=1218 1
```

When the game cannot give this object, the robot stops at the plan: try another number.

The robot sometimes dies before the object. Such a game proves nothing: try another number.

## Update what the tool knows of the game

Run these scripts only if the game changes, for example with `mise run lab lab/write_catalogue.py`. Each one tells its arguments at the top of its file.

1. `lab/write_catalogue.py` writes the levels, the objects and the quests.
2. `lab/record_levels.py` records the dice again, for the tests.
3. `lab/write_pictures.py` and `lab/photograph_levels.py` write the pictures.

Then run `mise run test` and `mise run test:lab`.

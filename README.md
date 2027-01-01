# hammerfest-attrape-coeff

[![CI/CD](https://github.com/cmnemoi/hammerfest-attrape-coeff/actions/workflows/ci-cd.yaml/badge.svg?branch=main)](https://github.com/cmnemoi/hammerfest-attrape-coeff/actions/workflows/ci-cd.yaml)
[![prek](https://img.shields.io/badge/hooks-prek-blue)](https://prek.j178.dev/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

A web page, written with an AI agent, that helps you get a rare object in
[Hammerfest](https://eternalfest.net). You play the normal game, without a mod.

![Two cards of the page, in French. The first one shows level 2 and asks where the letter lands. The second one announces a watermelon daruma of coefficient 5, 12 seconds after the start of the level.](docs/assets/attrape-coeff.webp)

- Hammerfest draws its objects with dice. You tell the page which objects and
  letters you see in levels 2 and 3, and it works out where the dice are.
- It then tells you how many bombs to explode and when to leave, so that an object
  of coefficient 5 or 6 appears before level 7.
- In simulated games, with the mistakes of a player and 6 lives to lose, about one
  game out of two gave such an object.
- In the advanced mode, you choose the precise object before the game. The page then
  gives you the whole plan to get it, or says that this game cannot give it.

[Try it](https://attrape-coeff.cmnemoi.com), and read
[how to play with it](docs/choose-an-object.md). The page is in French.

To open it on your computer, install
[mise](https://mise.jdx.dev/getting-started.html), then go to
<http://localhost:8000>:

```console
mise trust
mise run start
```

To watch a program play the whole game, see
[hammerfest-tas-ai](https://github.com/cmnemoi/hammerfest-tas-ai).

## Documentation

- [Choose the next rare object](docs/choose-an-object.md) in a game that you play
- [Choose the precise object](docs/choose-the-precise-object.md), in the advanced mode
- [Put the tool online](docs/put-online.md)
- [Check the tool in the real game](docs/check-in-the-real-game.md) with a robot
- [Commands and files](docs/commands-and-files.md)
- [What rolls the dice](docs/what-rolls-the-dice.md), event by event

## How to contribute

Install [mise](https://mise.jdx.dev/getting-started.html), fork the repository,
and run the checks:

```console
mise trust
mise run install
mise run check
```

They do not need the real game. `mise run install` also adds git hooks: they lint
each commit, and run the tests before each push.

## Credits

Motion Twin drew the pictures of `site/pictures/` for Hammerfest. The licenses of
the fonts are in `site/fonts/`.

# Commands and files

## Commands

| Command | What it does | Needs hammerfest-tas-ai |
|---|---|---|
| `mise run install` | Installs the Python packages and the git hooks | |
| `mise run start` | Opens the tool on <http://localhost:8000> | |
| `mise run check` | Runs `lint` and `test` | |
| `mise run lint` | Runs the checks of `.pre-commit-config.yaml` on each file | |
| `mise run format` | Formats the Python code, and fixes what ruff can fix | |
| `mise run test` | Tests the tool and its server | |
| `mise run test:lab` | Compares the catalogue of the tool with the source of the game | ✓ |
| `mise run prove NUMBER...` | Plays one game per number with the robot | ✓, with its `setup` |
| `mise run prove --want=OBJECT NUMBER...` | The same in the advanced mode: the robot only wants the object with this number | ✓, with its `setup` |
| `mise run lab lab/SCRIPT.py` | Runs another script of the lab | ✓, with its `setup` except for `write_catalogue.py` |

## Files

| Path | What it holds | What it may import |
|---|---|---|
| `site/domain/` | The dice, the levels, the quests, and the choice of a route | Nothing |
| `site/application/` | The game in progress, and the reading of a profile | `domain` |
| `site/adapters/` | The memory of the browser, the search in the background, and the source of the profiles | `application`, `domain` |
| `site/page/` | The cards and the screen | `application`, `domain`. `main.js` also imports `adapters`, and puts everything together |
| `server/` | The server of the page, which also reads the profiles on Eternalfest | Nothing |
| `advise.js` | The tool without its page, for the robot. It reads one JSON list of events per line | `site/` |
| `lab/` | The robot, and the scripts that read the real game | |
| `tests/` | The tests. `architecture.test.js` checks the imports of `site/` | |
| `tests/recordings/` | The dice of the real game, level by level | |

In `site/domain/`, `routes.js` looks for the easiest object of the simple mode, and `hunt.js` for the one that the player chose, with the flights of `flight.js`. All of them put together the stages of `stages.js`.

## Where to add something

| To add | Change |
|---|---|
| A card | `site/page/cards.js` |
| An event that rolls the dice | `site/domain/costs.js` |
| A level, an object or a quest | `lab/write_catalogue.py`, which writes `site/domain/catalogue.js` |

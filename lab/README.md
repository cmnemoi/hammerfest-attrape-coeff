# The lab

These scripts link Attrape-coeff to the real game. The tool does not need them to run.

| Script | What it does |
|---|---|
| `prove.py` | A robot plays the real game, tells the tool what the screen shows, and follows its orders. Then it tells if the promised object is here |
| `record_levels.py` | Records the dice of the real game, in `tests/recordings/` |
| `write_catalogue.py` | Writes `site/domain/catalogue.js`, from the source of the game |
| `write_pictures.py`, `photograph_levels.py` | Write the drawings of `site/pictures/` |

## Run them

They play the game with [hammerfest-tas-ai](https://github.com/cmnemoi/hammerfest-tas-ai). [Install it](https://github.com/cmnemoi/hammerfest-tas-ai/blob/main/docs/get-started.md) next to this repository, then tell Python where it is:

```bash
export TAS=../hammerfest-tas-ai PYTHONPATH=../hammerfest-tas-ai/simulator:../hammerfest-tas-ai/tas:../hammerfest-tas-ai/hammerfest-tas/src
```

Play one game with the robot. The number chooses the dice:

```bash
$TAS/.venv/bin/python lab/prove.py 205
```

Test the scripts:

```bash
$TAS/.venv/bin/python -m pytest lab
```

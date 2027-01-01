"""The real game without details and without shaking, as the tool asks a player to set it."""

from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

import game_files

LOW_DETAIL = {"detail": False, "shake": False}


def prepare_in_low_detail(
    contree: game_files.Contree = game_files.HAMMERFEST_DELUXE, downloads: Path = game_files.DOWNLOADS
) -> Path:
    """The folder of the files of this game. hammerfest-tas-ai only knows the settings of its films."""
    with patch.dict(game_files.SETTINGS, LOW_DETAIL):
        return game_files.prepare([], replace(contree, name=f"{contree.name}-in-low-detail"), downloads)

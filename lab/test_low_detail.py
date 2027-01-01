"""The robot and the recordings play the game as the tool asks a player to set it."""

import json

import game_files

from low_detail import prepare_in_low_detail


def settings_of_the_game_in(folder):
    runs = [json.loads(path.read_text()) for path in folder.rglob("api/v1/runs/*") if path.is_file()]
    return next(run["settings"] for run in runs if "settings" in run)


def test_the_game_neither_shows_details_nor_shakes(tmp_path):
    settings = settings_of_the_game_in(prepare_in_low_detail(downloads=tmp_path / "www"))
    assert (settings["detail"], settings["shake"]) == (False, False)


def test_the_films_of_hammerfest_tas_ai_keep_their_own_game(tmp_path):
    in_low_detail = prepare_in_low_detail(downloads=tmp_path / "www")
    film = game_files.prepare([], downloads=tmp_path / "www")
    assert film != in_low_detail
    assert settings_of_the_game_in(film)["detail"] is True

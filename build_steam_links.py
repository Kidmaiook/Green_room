"""Adds the Steam store link data to the games already in data.json (the Steam appid and the positive /
negative review counts) and rebuilds the download bundle, without re-running the whole EDA pipeline.

    python3 build_steam_links.py

EDA.py does the same at the end of a full run. The site then links every game that has an appid to
https://store.steampowered.com/app/<appid>/ ."""
import json
import os
import warnings

import EDA

warnings.filterwarnings('ignore')


def main():
    path = os.path.join(EDA.SITE_DIR, 'data.json')
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    df_steam = EDA.load_data('steam')
    game_info = EDA.dedupe_game_info(EDA.load_data('game_data', tag_month=True))
    linked = EDA.attach_steam_links(data['games'], game_info, df_steam)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, default=str, allow_nan=False)
    print(f"Steam links added to {linked} of {len(data['games'])} games in {path}")
    EDA.build_download_bundle(data['games'], data['schedule'], data.get('gpu_market') or {},
                              os.path.join(EDA.SITE_DIR, 'downloads', 'green-room-data.zip'))


if __name__ == '__main__':
    main()

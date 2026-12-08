"""Rebuilds ONLY the Signal Board data -- schedule_periods.json (behind the Year / Month / Date
dropdowns) and the "schedule" block of data.json (the whole-dataset board) -- without re-running the
whole EDA pipeline (no ML, no charts). Every stream is counted in each hour it was live, see
EDA.expand_live_hours.

Run it from the project folder, the same place you run EDA.py:

    python3 build_schedule_periods.py

EDA.py also writes this file at the end of a full run, so you only need this script
when you just added new Twitch snapshots and want the board to pick them up quickly."""
import json
import warnings
from datetime import datetime, timezone

import os

import EDA

warnings.filterwarnings('ignore')


def main():
    df_twitch = EDA.load_data('twitch')
    if df_twitch.empty:
        raise SystemExit('No Twitch data found under data/raw or data/monthly.')
    df_time = EDA.prepare_twitch_time_data(df_twitch)
    payload = EDA.build_schedule_snapshots(df_time)
    EDA.export_schedule_periods(payload, datetime.now(timezone.utc),
                                os.path.join(EDA.SITE_DIR, 'schedule_periods.json'))

    data_path = os.path.join(EDA.SITE_DIR, 'data.json')
    if os.path.exists(data_path):
        with open(data_path, encoding='utf-8') as f:
            data = json.load(f)
        data['schedule'] = EDA._sanitize_for_json(EDA.build_schedule_recommendations(df_time))
        with open(data_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, default=str, allow_nan=False)
        print(f'Updated the whole-dataset board in {data_path}')


if __name__ == '__main__':
    main()

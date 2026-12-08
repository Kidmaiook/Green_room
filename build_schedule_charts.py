"""Rebuilds ONLY the Q4-Q7 timing section of insights.json (the "schedule_charts" block behind Deep
Analysis > Activity by day and hour) without re-running the models and the PNG charts.

Every stream is counted in each hour it was live (EDA.expand_live_hours), the same way as the
Signal Board, and every region gets its own game-by-game stacks, so the charts change with the
Region dropdown.

Run it from the project folder, the same place you run EDA.py:

    python3 build_schedule_charts.py

It needs about a minute per month of data. Finished months are cached in .schedule_charts_cache/,
so if you stop it (or pass a time limit, e.g. `python3 build_schedule_charts.py 240` seconds) just run
it again and it carries on where it stopped. EDA.py does the same job at the end of a full run."""
import json
import os
import sys
import time
import warnings
from datetime import datetime, timezone

import pandas as pd

import EDA

warnings.filterwarnings('ignore')
CACHE = '.schedule_charts_cache'


def main():
    budget = float(sys.argv[1]) if len(sys.argv) > 1 else None
    started = time.time()
    path = os.path.join(EDA.SITE_DIR, 'insights.json')
    if not os.path.exists(path):
        raise SystemExit('insights.json not found - run EDA.py once first.')
    df_twitch = EDA.load_data('twitch')
    if df_twitch.empty:
        raise SystemExit('No Twitch data found under data/raw or data/monthly.')
    df = EDA.prepare_twitch_time_data(df_twitch)
    df['year_month'] = pd.to_datetime(df['date']).dt.to_period('M').astype(str)
    live_all = EDA.expand_live_hours(df)
    periods = ['GLOBAL'] + sorted(df['year_month'].unique())

    os.makedirs(CACHE, exist_ok=True)
    for p in periods:
        cache_file = os.path.join(CACHE, f'{p}.json')
        if os.path.exists(cache_file):
            continue
        if budget is not None and time.time() - started > budget:
            print(f'Time limit reached - run the script again to continue (next: {p}).')
            return
        result = EDA._sanitize_for_json(EDA.build_schedule_charts_for_period(df, live_all, p))
        with open(cache_file, 'w', encoding='utf-8') as f:
            json.dump(result, f, separators=(',', ':'))
        print(f'  built {p} ({time.time() - started:.0f}s)')

    schedule_charts = {}
    for p in periods:
        with open(os.path.join(CACHE, f'{p}.json'), encoding='utf-8') as f:
            schedule_charts[p] = json.load(f)
    with open(path, encoding='utf-8') as f:
        payload = json.load(f)
    payload['schedule_charts'] = {p: schedule_charts.get(p, {}) for p in payload['periods']}
    countries = set()
    for period_data in payload['schedule_charts'].values():
        countries.update(c for c in period_data.get('base', {}) if c != 'ALL')
    payload['countries'] = sorted(countries)
    payload['generated_at'] = datetime.now(timezone.utc).isoformat()
    payload['last_updated_display'] = datetime.now(timezone.utc).strftime('%d/%m/%Y')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(payload, f, separators=(',', ':'), default=str, allow_nan=False)
    for p in periods:
        os.remove(os.path.join(CACHE, f'{p}.json'))
    os.rmdir(CACHE)
    print(f"Wrote timing charts for {len(periods)} period(s) to {path}")


if __name__ == '__main__':
    main()

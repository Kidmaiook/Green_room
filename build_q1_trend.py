"""Adds the least-squares trend line (slope + intercept, fitted on every matched game/day row) to the
Steam players vs Twitch viewers chart data in insights.json, for every period / week / day, without
re-running the models and charts.

    python3 build_q1_trend.py

EDA.py does the same during a full run (compute_chart_data -> q1_trend)."""
import json
import os
import warnings

import pandas as pd

import EDA

warnings.filterwarnings('ignore')


def main():
    path = os.path.join(EDA.SITE_DIR, 'insights.json')
    with open(path, encoding='utf-8') as f:
        payload = json.load(f)
    df_steam, df_twitch = EDA.load_data('steam'), EDA.load_data('twitch')
    fact = EDA.prepare_fact_table(df_steam, df_twitch)
    fact['year_month'] = pd.to_datetime(fact['date']).dt.to_period('M').astype(str)

    def patch(block, subset):
        q1 = (block or {}).get('q1')
        if q1 is not None:
            q1.update(EDA.q1_trend(subset))
            return 1
        return 0

    done = 0
    cd = payload['chart_data']
    done += patch(cd.get('GLOBAL', {}).get('base'), fact)
    for month in sorted(fact['year_month'].unique()):
        m_fact = fact[fact['year_month'] == month]
        period = cd.get(month, {})
        done += patch(period.get('base'), m_fact)
        wk = m_fact.assign(week=m_fact['date'].map(EDA.week_of_month))
        for key, block in (period.get('weeks') or {}).items():
            done += patch(block, wk[wk['week'].astype(str) == str(key)])
        dy = m_fact.assign(day=m_fact['date'].map(lambda d: d.day))
        for key, block in (period.get('days') or {}).items():
            done += patch(block, dy[dy['day'] == int(key)])
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(payload, f, separators=(',', ':'), default=str, allow_nan=False)
    print(f'Trend line added to {done} Steam-vs-Twitch charts in {path}')


if __name__ == '__main__':
    main()

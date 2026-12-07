"""Download Mendeley Data v1 and build a matched sales and stock panel in SQLite."""

from contextlib import closing
from hashlib import file_digest
from pathlib import Path
import sqlite3
from tempfile import NamedTemporaryFile

import pandas as pd
import requests


ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://data.mendeley.com/public-files/datasets/27x8mjm8k4/files"
SALES_COLUMNS = ("Transaction Date", "Store", "Product No", "Product Description", "Product Division",
                 "Is Return", "Qty Sold", "Cogs")
STOCK_COLUMNS = ("Start Date", "End Date", "Store", "Product No", "Qty on hand")
SALES = ("retail_sales_ml_apl.csv", "0f2e12a6-6110-4bda-b343-63a76234fa02",
         "da4763939baed1f46bfca7e893f9512a0294544494b1e794e5b8f2c59efbd2a1")
STOCK = ("retail_inventory_ml_apl.csv", "6cdf316b-453e-482d-a9df-142262cfc6f6",
         "c765678a26c2d024e8300b8f5b4a67cb2e2bde6e24213f202914557d000ce37d")
PANEL_START = "2025-06-02"
VALIDATION_START = "2025-12-01"
TEST_START = "2026-02-02"
PANEL_END = "2026-04-20"
MIN_TRAINING_SALE_WEEKS = 10
N_STORE_SKUS = 25


def digest(path):
    with path.open("rb") as source:
        return file_digest(source, "sha256").hexdigest()


def source_file(directory, spec):
    name, file_id, expected_hash = spec
    path = directory / name
    if path.exists():
        if digest(path) != expected_hash:
            raise ValueError(f"Unexpected checksum at {path}. Use the official Mendeley Data version 1 file.")
        return path

    directory.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=directory, suffix=".part", delete=False) as file:
        temporary = Path(file.name)
    try:
        url = f"{SOURCE}/{file_id}/file_downloaded?v=1"
        with requests.Session() as session:
            session.mount("https://", requests.adapters.HTTPAdapter(max_retries=2))
            with session.get(url, stream=True, timeout=(15, 60), headers={"Range": "bytes=0-"}) as response:
                response.raise_for_status()
                with temporary.open("wb") as target:
                    for chunk in response.iter_content(chunk_size=1024 * 1024):
                        target.write(chunk)
        if digest(temporary) != expected_hash:
            raise ValueError(f"The download of {name} did not match the Mendeley Data version 1 checksum.")
        temporary.replace(path)
    except requests.RequestException as error:
        raise OSError(f"Could not download {name}. Download version 1 from "
                      f"https://doi.org/10.17632/27x8mjm8k4.1 and place it in {directory}.") from error
    finally:
        temporary.unlink(missing_ok=True)
    return path


def load_inputs(connection, directory):
    connection.executescript("""
        CREATE TABLE sales (sold_on TEXT, store TEXT, product_id TEXT, product TEXT, division TEXT,
                            is_return INTEGER, quantity INTEGER, cost_of_goods REAL);
        CREATE TABLE stock (start_on TEXT, end_on TEXT, store TEXT, product_id TEXT, on_hand INTEGER);
        CREATE TABLE settings (start_on TEXT, validation_on TEXT, end_before TEXT,
                               min_training_weeks INTEGER, cohort_size INTEGER);
    """)
    for spec, columns, table in ((SALES, SALES_COLUMNS, "sales"), (STOCK, STOCK_COLUMNS, "stock")):
        source = pd.read_csv(source_file(directory, spec), usecols=list(columns)).loc[:, list(columns)]
        markers = ", ".join("?" for column in columns)
        connection.executemany(f"INSERT INTO {table} VALUES ({markers})", source.itertuples(index=False, name=None))
    connection.execute("INSERT INTO settings VALUES (?, ?, ?, ?, ?)",
                       (PANEL_START, VALIDATION_START, PANEL_END, MIN_TRAINING_SALE_WEEKS, N_STORE_SKUS))
    connection.commit()


def load_panel(directory):
    with closing(sqlite3.connect(":memory:")) as connection:
        load_inputs(connection, directory)
        connection.executescript((ROOT / "sql" / "weekly_sales.sql").read_text(encoding="utf-8"))
        weekly = pd.read_sql_query("SELECT * FROM sku_week ORDER BY week, sku", connection, parse_dates=["week"])
        products = pd.read_sql_query("SELECT * FROM selected_skus ORDER BY sku", connection)
        audit = pd.read_sql_query("SELECT * FROM intake_audit ORDER BY source, metric", connection)
        expected_units = connection.execute("""
            SELECT SUM(quantity) FROM classified_sales AS s
            JOIN selected_skus USING (store, product_id) WHERE s.disposition = 'Included sale'
        """).fetchone()[0]
        overlaps = connection.execute("""
            SELECT COUNT(*) FROM (
                SELECT start_on, MAX(end_on) OVER (PARTITION BY store, product_id
                    ORDER BY start_on, end_on ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_end
                FROM stock
            ) WHERE start_on <= prior_end
        """).fetchone()[0]

    sales_rows = audit.loc[audit.source == "Sales", "rows"].sum()
    stock_rows = audit.loc[(audit.source == "Inventory") & (audit.metric == "Source intervals"), "rows"].item()
    periods = (pd.Timestamp(PANEL_END) - pd.Timestamp(PANEL_START)).days // 7
    if (len(products) != N_STORE_SKUS or len(weekly) != periods * N_STORE_SKUS or overlaps
            or weekly.duplicated(["week", "sku"]).any() or weekly.observed_sales_units.sum() != expected_units
            or (weekly.stock_days_observed > 7).any() or sales_rows != 125_751 or stock_rows != 284_755):
        raise ValueError("Source counts, stock intervals, sales units, or SKU-week coverage did not reconcile.")
    return weekly, products, audit

"""Load UCI's workbook into SQLite and build the weekly SKU panel."""

from hashlib import file_digest
from io import BytesIO
from pathlib import Path
from shutil import copyfileobj
import sqlite3
from tempfile import NamedTemporaryFile
from urllib.request import urlopen
from zipfile import ZipFile

import pandas as pd


SOURCE = "https://archive.ics.uci.edu/static/public/502/online%2Bretail%2Bii.zip"
ARCHIVE_SHA256 = "572e36277c2390fbfde10664750731e0a86f55e33470d91919085f0408e67bfb"
ROOT = Path(__file__).resolve().parents[1]
SOURCE_FIELDS = ("Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "Country")


def archive_digest(path):
    with path.open("rb") as source:
        return file_digest(source, "sha256").hexdigest()


def source_archive(path):
    if path.exists():
        if archive_digest(path) != ARCHIVE_SHA256:
            raise ValueError(f"Unexpected UCI archive checksum at {path}. Use a fresh official download.")
        return path

    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=".part", delete=False) as staging_file:
        temporary = Path(staging_file.name)
    try:
        with urlopen(SOURCE, timeout=60) as response, temporary.open("wb") as target:
            copyfileobj(response, target)
        if archive_digest(temporary) != ARCHIVE_SHA256:
            raise ValueError("The downloaded UCI archive did not match the published analysis input.")
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
    return path


def ingest(connection, archive_path):
    with ZipFile(archive_path) as archive:
        workbook_bytes = archive.read("online_retail_II.xlsx")

    connection.execute("""
        CREATE TABLE invoices (
            invoice TEXT, sku TEXT, description TEXT, quantity INTEGER,
            invoice_date TEXT, price REAL, country TEXT
        )
    """)
    with pd.ExcelFile(BytesIO(workbook_bytes), engine="calamine") as workbook:
        for sheet in workbook.sheet_names:
            rows = pd.read_excel(
                workbook, sheet_name=sheet, usecols=list(SOURCE_FIELDS),
                dtype={"Invoice": "string", "StockCode": "string"},
            ).loc[:, list(SOURCE_FIELDS)]
            rows["InvoiceDate"] = pd.to_datetime(rows["InvoiceDate"], errors="coerce").dt.strftime("%Y-%m-%d")
            rows = rows.astype(object).where(rows.notna(), None)
            connection.executemany("INSERT INTO invoices VALUES (?, ?, ?, ?, ?, ?, ?)",
                                   rows.itertuples(index=False, name=None))
    connection.commit()


def load_panel(archive_path):
    with sqlite3.connect(":memory:") as connection:
        ingest(connection, source_archive(archive_path))
        connection.executescript((ROOT / "sql" / "weekly_sales.sql").read_text(encoding="utf-8"))
        weekly = pd.read_sql_query("SELECT * FROM sku_week ORDER BY week, sku", connection, parse_dates=["week"])
        products = pd.read_sql_query("SELECT * FROM selected_skus ORDER BY sku", connection)
        audit = pd.read_sql_query("SELECT * FROM intake_audit ORDER BY disposition", connection)
        expected_units = connection.execute("""
            SELECT SUM(quantity) FROM classified_invoices JOIN selected_skus USING (sku)
            WHERE disposition = 'included'
        """).fetchone()[0]

    if (len(products) != 25 or weekly.duplicated(["week", "sku"]).any()
            or len(weekly) != 104 * len(products) or weekly.units.sum() != expected_units
            or audit.lines.sum() != 1_067_371):
        raise ValueError("Source line counts, SKU-week coverage, or weekly units failed reconciliation.")
    return weekly, products, audit

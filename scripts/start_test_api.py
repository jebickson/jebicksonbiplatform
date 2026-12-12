"""Run the Playwright API against a fresh disposable database."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

with TemporaryDirectory(prefix="jebickson-bi-e2e-") as temp:
    os.environ["DATABASE_URL"] = f"sqlite:///{(Path(temp) / 'test.db').as_posix()}"
    os.environ["ENVIRONMENT"] = "test"
    os.environ["DEMO_ENABLED"] = "true"

    import uvicorn
    from alembic import command
    from alembic.config import Config

    command.upgrade(Config(str(ROOT / "backend" / "alembic.ini")), "head")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8100)

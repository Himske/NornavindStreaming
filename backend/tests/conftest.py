from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy.engine import Engine

from alembic import command


@pytest.fixture
def upgrade_database():
    def upgrade(engine: Engine) -> None:
        config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "head")

    return upgrade

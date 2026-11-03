"""Kiểm tra schema dùng chung và mã thoát của CLI."""

import json

import pytest
from jsonschema import Draft7Validator
from typer.testing import CliRunner

from noidi_pipeline.cli import app
from noidi_pipeline.schema import load_schema, validate_lesson

from conftest import FIXTURES

runner = CliRunner()


def test_schema_is_valid():
    Draft7Validator.check_schema(load_schema())


def test_valid_fixtures(valid_fixtures):
    for name, data in valid_fixtures:
        assert validate_lesson(data) == [], name
        result = runner.invoke(app, ["validate", str(FIXTURES / "valid" / name)])
        assert result.exit_code == 0, result.output
        assert "Hợp lệ" in result.stdout


@pytest.mark.parametrize(
    "fixture_name",
    sorted(path.name for path in (FIXTURES / "invalid").glob("*.json")),
)
def test_invalid_fixture(fixture_name, invalid_fixtures):
    _, data, expected_path = next(item for item in invalid_fixtures if item[0] == fixture_name)
    errors = validate_lesson(data)
    assert expected_path in [error.path for error in errors]


def test_cli_rejects_invalid_lesson(tmp_path, invalid_fixtures):
    _, data, expected_path = invalid_fixtures[0]
    path = tmp_path / "invalid.json"
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    result = runner.invoke(app, ["validate", str(path)])
    assert result.exit_code == 1, result.output
    assert "Không hợp lệ" in result.stderr
    assert f"  {expected_path or '/'}:" in result.stderr


def test_cli_rejects_invalid_json(tmp_path):
    path = tmp_path / "broken.json"
    path.write_text("{", encoding="utf-8")
    result = runner.invoke(app, ["validate", str(path)])
    assert result.exit_code == 2, result.output
    assert "Không đọc được JSON" in result.stderr


def test_cli_rejects_missing_file(tmp_path):
    result = runner.invoke(app, ["validate", str(tmp_path / "missing.json")])
    assert result.exit_code == 2, result.output

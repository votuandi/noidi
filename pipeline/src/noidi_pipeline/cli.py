"""CLI sản xuất nội dung NóiĐi."""

import json
from pathlib import Path
from typing import Annotated

import typer

from .env import ensure_utf8_output
from .schema import validate_lesson
from .lesson.cli import app as lesson_app

app = typer.Typer(help="Pipeline sản xuất nội dung NóiĐi.", no_args_is_help=True)
app.add_typer(lesson_app, name="lesson")


@app.callback()
def main() -> None:
    """Pipeline sản xuất nội dung NóiĐi."""
    ensure_utf8_output()


@app.command()
def validate(
    path: Annotated[
        Path,
        typer.Argument(exists=True, dir_okay=False, readable=True, help="Đường dẫn lesson.json"),
    ],
) -> None:
    """Kiểm tra một lesson.json theo schema."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        typer.echo(f"Không đọc được JSON: {path}: {error}", err=True)
        raise typer.Exit(2) from error

    errors = validate_lesson(data)
    if errors:
        for error in errors:
            typer.echo(f"  {error.path or '/'}: {error.message}", err=True)
        typer.echo(f"Không hợp lệ: {path} ({len(errors)} lỗi)", err=True)
        raise typer.Exit(1)

    typer.echo(f"Hợp lệ: {path}")

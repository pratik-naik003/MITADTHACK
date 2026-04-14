"""
Legacy entrypoint shim.

This module now re-exports the unified app from main.py so old startup
commands still work:
    uvicorn main_command:app --reload
"""

from main import app  # noqa: F401

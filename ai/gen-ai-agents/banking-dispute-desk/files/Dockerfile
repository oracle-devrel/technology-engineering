# Mock core-banking MCP server for the Supremo Bank Dispute Desk demo.
# OCI Hosted Applications: listens on 0.0.0.0:8080, /health and /ready probes,
# read-only filesystem except /tmp (opened cases are written there).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --upgrade pip && python -m pip install -r requirements.txt

COPY mcp_server.py ./
COPY data/bank.json ./data/bank.json

RUN useradd --create-home --uid 10001 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8080
CMD ["python", "mcp_server.py"]

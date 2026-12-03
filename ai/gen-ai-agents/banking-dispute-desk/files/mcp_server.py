"""Mock core-banking MCP server for the Supremo Bank Dispute Desk demo.

Five tools over one JSON file. No auth: when hosted, the OCI platform
fronts it. Streamable HTTP at /mcp; /health and /ready for OCI probes.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Lock

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from starlette.requests import Request
from starlette.responses import JSONResponse

DATA_FILE = Path(os.environ.get("BANK_DATA", Path(__file__).parent / "data" / "bank.json"))
# Hosted containers are read-only except /tmp, so opened cases go to a separate file.
CASES_FILE = Path(os.environ.get("CASES_FILE", "/tmp/dispute_cases.json"))
_lock = Lock()


def _load() -> dict:
    return json.loads(DATA_FILE.read_text())


def _load_cases() -> list[dict]:
    if CASES_FILE.exists():
        return json.loads(CASES_FILE.read_text())
    return list(_load().get("cases", []))


mcp = FastMCP(
    "supremo-core-banking",
    instructions="Core banking for dispute handling: transactions, card history, merchant records, a compliance screen on the cardholder, and opening a dispute case. Amounts are in the transaction currency.",
    host="0.0.0.0",
    port=int(os.environ.get("PORT", "8080")),
    streamable_http_path="/mcp",
    stateless_http=True,
    json_response=True,
    # The hosted invoke URL arrives with the platform's Host header, not ours.
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)


@mcp.tool()
def get_transaction(transaction_id: str) -> dict:
    """Fetch one card transaction by id, e.g. T-001. Returns amount, currency, merchant_id, posted_at, status, card_id and the cardholder's customer_id (use it for compliance_check)."""
    bank = _load()
    tx = bank["transactions"].get(transaction_id)
    if tx is None:
        return {"error": f"transaction {transaction_id} not found"}
    card = bank["cards"].get(tx.get("card_id"), {})
    return dict(tx, customer_id=card.get("customer_id"))


@mcp.tool()
def get_card_history(card_id: str, days: int = 90) -> dict:
    """List a card's transactions in the last `days` days (default 90), newest first. Also returns the cardholder's customer_id."""
    card = _load()["cards"].get(card_id)
    if card is None:
        return {"error": f"card {card_id} not found"}
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    items = [t for t in card["history"] if datetime.fromisoformat(t["posted_at"].replace("Z", "+00:00")) >= cutoff]
    items.sort(key=lambda t: t["posted_at"], reverse=True)
    return {"card_id": card_id, "customer_id": card.get("customer_id"), "product": card["product"], "days": days, "count": len(items), "transactions": items}


@mcp.tool()
def get_merchant(merchant_id: str) -> dict:
    """Fetch a merchant record: name, category, country, fraud_list flag, dispute_count_90d, free-text notes."""
    m = _load()["merchants"].get(merchant_id)
    if m is None:
        return {"error": f"merchant {merchant_id} not found"}
    return m


@mcp.tool()
def compliance_check(customer_id: str) -> dict:
    """Compliance screen for a cardholder before a dispute decision: watch-list hit, KYC status, prior disputes in 90 days, and whether a repeat pattern (more than 3) applies under policy clause 5.2."""
    cust = _load().get("customers", {}).get(customer_id)
    if cust is None:
        return {"error": f"customer {customer_id} not found"}
    repeat = cust["prior_disputes_90d"] > 3
    return {
        "customer_id": customer_id,
        "name": cust["name"],
        "kyc_status": cust["kyc_status"],
        "watch_list_hit": cust["watch_list"],
        "prior_disputes_90d": cust["prior_disputes_90d"],
        "repeat_pattern": repeat,
        "escalation_required": cust["watch_list"] or repeat,
        "basis": "policy clause 5.2" if (cust["watch_list"] or repeat) else "no compliance flag",
    }


@mcp.tool()
def open_case(transaction_id: str, decision: str, reasons: list[str]) -> dict:
    """Open a dispute case with a recommended decision (refund, deny, escalate) and the reasons. Does not move money."""
    if decision not in {"refund", "deny", "escalate"}:
        return {"error": "decision must be refund, deny or escalate"}
    with _lock:
        cases = _load_cases()
        case = {
            "case_id": f"CASE-{len(cases) + 1:04d}",
            "transaction_id": transaction_id,
            "decision": decision,
            "reasons": reasons,
            "status": "awaiting_approval",
            "opened_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        cases.append(case)
        CASES_FILE.write_text(json.dumps(cases, indent=2))
    return case


@mcp.custom_route("/health", methods=["GET"])
async def health(_: Request) -> JSONResponse:
    return JSONResponse({"status": "ok"})


@mcp.custom_route("/ready", methods=["GET"])
async def ready(_: Request) -> JSONResponse:
    return JSONResponse({"status": "ok", "data_file": DATA_FILE.exists()})


if __name__ == "__main__":
    mcp.run(transport="streamable-http")

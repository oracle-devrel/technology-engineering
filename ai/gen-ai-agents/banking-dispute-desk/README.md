# Dispute Desk: a card-dispute agent on OCI Enterprise AI

*An AI agent that works a bank's card disputes from intake to recommendation. It is built on the OCI Enterprise AI Responses API, with the bank's systems reached through a hosted MCP server, the dispute policy in a vector store, and an optional LiteLLM gateway with OCI Guardrails. The bank, Supremo Bank, and all its data are fictional.*

Author: Brona Nilsson

Reviewed: 02.12.2026

![Dispute Desk recommending a refund in the OCI Enterprise AI chat app](files/images/dispute-desk.png)

# When to use this asset?

### Who

- Solution engineers who need an end-to-end agent demo on OCI Enterprise AI for financial services, or a starting point for a similar agent in another industry.
- Customers evaluating how an agent on the Responses API combines their own systems (over MCP), their own documents (File Search) and calculations (Code Interpreter).
- Security and platform teams who want to see prompt-injection handling in two places: OCI Guardrails at an AI gateway, and policy-based handling inside the agent.

### When

- You want to show that an agent can be assembled from a system prompt, an MCP server and platform tools, without an agent framework.
- You need a repeatable test set: 15 dispute cases with expected decisions, including two prompt-injection cases (one hidden in a receipt image, one in a merchant record).
- You want to show the same agent called directly and through a LiteLLM gateway, with keys, teams, cost and a request log.

# How to use this asset?

The agent runs in the [OCI Enterprise AI chat app](../oci-enterprise-ai-chat), which is a separate asset in this repository. Dispute Desk adds the parts that make it a dispute agent:

1. Deploy the mock core-banking MCP server (a container) as an OCI Hosted Application.
2. Create a vector store and upload the dispute policy.
3. In the chat app, paste the system prompt, connect the MCP server, and switch on File Search and Code Interpreter.
4. Paste a demo prompt, attach the receipt and the card statement, and send.

The gateway is optional. To use it, apply the supplied patch to the chat app and deploy LiteLLM with [LiteLLM on OCI Hosted Applications](https://github.com/mgueury/hosted-app-litellm) by Marc Gueury.

The step-by-step guide is in [files/README.md](files/README.md).

### Key Capabilities

- **Agent as configuration**: the dispute procedure is a system prompt; the tool-calling loop runs inside the Responses API.
- **Bank systems over MCP**: five tools (`get_transaction`, `get_card_history`, `get_merchant`, `compliance_check`, `open_case`) served by a small FastMCP server that runs as an OCI Hosted Application.
- **Policy grounding**: the dispute policy is searched with File Search, and the agent cites the clauses it applied.
- **Evidence handling**: the agent reads a receipt image and a card statement, and uses Code Interpreter for date and amount calculations.
- **Recommendation only**: the agent recommends and opens a case; a person approves anything that moves money.
- **Prompt-injection handling**: instructions found in evidence or in tool results are reported and flagged under the policy, and the case is decided on the facts.
- **Optional AI gateway**: a switch in the chat app sends the same request through LiteLLM; a second switch asks the gateway to check it with OCI Guardrails first.
- **Evaluation**: a runner sends all 15 cases to the agent and scores the decisions against the expected results.

### File Structure

```
banking-dispute-desk/
├── README.md
├── LICENSE
└── files/
    ├── README.md                      # step-by-step setup and demo guide
    ├── mcp_server.py                  # mock core-banking MCP server (FastMCP)
    ├── Dockerfile                     # container for OCI Hosted Applications
    ├── requirements.txt
    ├── data/
    │   ├── bank.json                  # transactions, cards, merchants, customers
    │   ├── receipts/                  # receipt images per case
    │   └── statements/                # card statements per case (CSV)
    ├── policy/card-dispute-policy.md  # the bank's dispute policy (for the vector store)
    ├── prompts/dispute-desk-system-prompt.md
    ├── demo-prompts/                  # prompts used in the demo video
    ├── golden_set.json                # 15 cases with expected decisions
    ├── make_data.py, make_receipts.py, make_golden.py   # regenerate the data
    ├── tools/run_golden_set.py        # evaluation runner
    ├── chat-app/chat-app-gateway.patch   # adds the gateway switch to the chat app
    ├── gateway/
    │   ├── oci_guardrails.py          # OCI Guardrails hook for LiteLLM
    │   └── guardrails-config.yaml     # config block that registers the hook
    └── images/
```

# Useful Links

- [OCI Generative AI](https://docs.oracle.com/en-us/iaas/Content/generative-ai/home.htm)
- [OCI Generative AI: OpenAI-compatible API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/openai-compatibility.htm)
- [OCI Enterprise AI chat app](../oci-enterprise-ai-chat) (the application the agent runs in)
- [LiteLLM on OCI Hosted Applications](https://github.com/mgueury/hosted-app-litellm) by Marc Gueury (the gateway deployment used here)
- [LiteLLM Gateway for OCI Generative AI](../../generative-ai-service/litellm-gateway) (routing and OCI Guardrails with Docker Compose)
- [Model Context Protocol](https://modelcontextprotocol.io/)

# License

Copyright (c) 2026 Oracle and/or its affiliates.
Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](LICENSE) for more details.

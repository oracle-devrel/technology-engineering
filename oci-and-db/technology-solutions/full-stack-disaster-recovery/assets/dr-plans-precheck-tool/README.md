# Disaster Recovery Plans Precheck Tool

A Python utility for running prechecks on active OCI Full Stack Disaster Recovery plans. It supports multiple authentication methods, cross-region DR protection groups, rotating local logs, and optional OCI Notifications (ONS) delivery.

The utility submits **precheck executions**, not actual switchovers, failovers, or DR drills. It is intended for periodic DR readiness checks and on-demand troubleshooting.

Reviewed: 14.12.2026

## Features

- Accepts a primary or standby DR protection group (DRPG) OCID; resolves the peer when the supplied group is primary.
- Discovers active DR plans and checks for plans in transitional states.
- Supports switchover, failover, start drill, and stop drill prechecks.
- Runs prechecks sequentially and records their reported results.
- Supports five OCI authentication methods.
- Automatically creates a local `logs/` directory and rotates persistent logs.
- Optionally publishes execution logs to an OCI Notifications topic.

## Prerequisites

- Python 3.8 or later, subject to the requirements of the installed OCI SDK version.
- A recent OCI Python SDK.
- A configured FSDR protection group with active DR plans.
- Network access to the relevant OCI endpoints.
- IAM permissions to read DR protection groups and plans, create and read DR plan executions, and publish to the notification topic if used. Permissions must cover the relevant compartments and regions.
- Write access to the directory containing the script (or its existing `logs/` directory).

## Installation

Clone or download this repository, then create a virtual environment from the repository directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip oci
```

Verify the available arguments:

```bash
python full_stack_dr_plans_precheck.py --help
```

## Usage

Set your resource identifiers:

```bash
export DRPG_OCID='your-dr-protection-group-ocid'
export TOPIC_OCID='your-notification-topic-ocid'
```

Run with the default Instance Principal authentication:

```bash
python full_stack_dr_plans_precheck.py -id "$DRPG_OCID" -nf "$TOPIC_OCID"
```

Omit `-nf` to run without notifications.

### Command-line arguments

| Argument | Required | Default | Description |
| --- | --- | --- | --- |
| `-id`, `--drpg-ocid` | Yes | — | Primary or standby DRPG OCID |
| `-nf`, `--ons-topic-ocid` | No | None | OCI Notifications topic OCID |
| `--auth` | No | `instance_principal` | Authentication method |
| `--config-file` | No | `~/.oci/config` | OCI configuration file for API key or security token authentication |
| `--profile` | No | `DEFAULT` | OCI configuration profile |
| `-h`, `--help` | No | — | Display usage information |

## Authentication

| Method | `--auth` value | Typical environment |
| --- | --- | --- |
| Instance Principal | `instance_principal` | OCI Compute |
| API Key | `api_key` | Workstations and external automation |
| Security Token | `security_token` | Interactive OCI CLI sessions, including macOS |
| Resource Principal | `resource_principal` | OCI Functions and supported resources |

### Instance Principal

Configure the Compute instance's dynamic group and IAM policies before running:

```bash
python full_stack_dr_plans_precheck.py -id "$DRPG_OCID" --auth instance_principal
```

### API Key

Configure an OCI API signing key and a corresponding profile in your OCI configuration file.

```bash
python full_stack_dr_plans_precheck.py -id "$DRPG_OCID" \
  --auth api_key --config-file ~/.oci/config --profile DEFAULT
```

### Security Token (macOS / Linux)

Install and configure the OCI CLI separately. Create or renew an authenticated session, using your chosen profile name:

```bash
oci session authenticate --profile-name SESSION
oci session validate --profile SESSION --auth security_token
```

Run the script using the same profile:

```bash
python -u full_stack_dr_plans_precheck.py -id "$DRPG_OCID" \
  --auth security_token --config-file ~/.oci/config --profile SESSION
```

The profile must reference a `security_token_file` and `key_file`. If the session expires, try `oci session refresh --profile SESSION` or authenticate again. The script does not automatically renew the session token.

### Resource Principal

Run within a supported resource environment with the appropriate IAM policies:

```bash
python full_stack_dr_plans_precheck.py -id "$DRPG_OCID" --auth resource_principal
```

## Execution workflow

```mermaid
flowchart TD
    A[Initialize logging and authentication] --> B[Retrieve supplied DRPG]
    B --> C{Primary role?}
    C -->|Yes| D[Retrieve peer DRPG in peer region]
    C -->|No| E[Check DRPG state]
    D --> E
    E --> F[Discover active plans and check transitional states]
    F --> G[Submit and monitor each precheck]
    G --> H[Log reported results]
    H --> I{ONS topic configured?}
    I -->|Yes| J[Publish execution log]
    I -->|No| K[Close handlers and clean up]
    J --> K
```

This diagram shows the normal execution path; validation and API failures can terminate execution earlier.

## Logging

Logs are written to standard error and to a directory alongside the script, regardless of the current working directory. The directory is created automatically if missing; initialization fails explicitly if files cannot be opened.

```text
repository/
├── full_stack_dr_plans_precheck.py
└── logs/
    ├── <drpg_ocid>.log
    ├── <drpg_ocid>.log.1
    └── <drpg_ocid>_<run_id>_notification.log
```

| Setting | Behavior |
| --- | --- |
| Level | INFO and above |
| Rotation | 5 MiB per persistent log file |
| Backups | Up to five per DRPG |
| Approximate persistent log storage | 30 MiB per DRPG, excluding execution logs |
| Execution logs | Unique timestamp and random suffix per run |
| Cleanup | Execution log deleted after successful notification delivery or normal completion without a topic; otherwise retained for investigation |

Example console output (illustrative):

```text
INFO - Starting FSDR prechecks
INFO - Authentication method: security_token
INFO - Initializing OCI authentication...
INFO - OCI authentication initialized; credentials will be verified by the first API request
INFO - Retrieving DR protection group...
```

## Notifications

Provide `-nf "$TOPIC_OCID"` to publish the run-specific log to an existing ONS topic. Configure and confirm the desired subscriptions separately. The script derives the topic region from its OCID and creates a regional ONS client. Failed deliveries are logged and the execution log is retained.

## Scheduled execution

For unattended runs on OCI Compute, prefer Instance Principal authentication. For example, a daily cron job at 06:00 (host time):

```cron
0 6 * * * /opt/fsdr/.venv/bin/python /opt/fsdr/full_stack_dr_plans_precheck.py -id YOUR_DRPG_OCID -nf YOUR_TOPIC_OCID
```

Replace paths and OCIDs with your own values. Ensure runs cannot overlap for the same DRPG; the script does not implement interprocess locking.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No output | Verify the script filename and interpreter; run with `python -u` and try `--help`. |
| Missing OCI module | Install `oci` in the same Python environment used to execute the script. |
| Authentication failure | Check the selected method, profile, credentials, token validity, and IAM permissions. |
| Unknown region | Check the OCID region segment and the script's `REGION_MAPPING`. |
| Log initialization failure | Check filesystem permissions and whether `logs` is an existing regular file. |
| Notification failure | Check topic OCID, region, IAM permissions and retained execution log. |
| Precheck polling timeout | Inspect the actual execution state in the OCI Console and review the logs. |

## Known limitations

- Region normalization accepts a restricted full-region-name pattern and explicitly maps only `iad` and `phx` short codes. Other region formats may require extending the mapping or normalization logic.
- DR plan listing does not explicitly handle pagination.
- Polling waits for `IN_PROGRESS` and for the DRPG to return to its original state, then reads the execution result once. This can miss fast transitions or report a nonterminal execution as failed. Verify results in OCI before relying on them for readiness decisions.
- Individual precheck failures and notification delivery failures do not necessarily produce a nonzero process exit code. Do not treat exit code 0 alone as proof that all prechecks passed.
- Concurrent runs for the same DRPG can interfere with log rotation. Retained execution logs are not automatically rotated or expired.
- Live integration testing across all four authentication methods has not been established. Validate in your environment before scheduling unattended execution.

## References

- [OCI Full Stack Disaster Recovery documentation](https://docs.oracle.com/en-us/iaas/disaster-recovery/index.html)
- [OCI Python SDK documentation](https://docs.oracle.com/en-us/iaas/tools/python/latest/)
- [OCI SDK authentication methods](https://docs.oracle.com/en-us/iaas/Content/API/Concepts/sdk_authentication_methods.htm)
- [OCI Notifications documentation](https://docs.oracle.com/en-us/iaas/Content/Notification/home.htm)

# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](https://github.com/oracle-devrel/technology-engineering/blob/main/LICENSE.txt) for more details.

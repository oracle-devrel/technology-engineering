# SSH Post-Quantum Cryptography (PQC) Readiness and Remediation

**Version 1.0**

## Overview

`pqc-ssh-remediate.sh` is a standalone Bash utility designed to assess and enable `hybrid ML-KEM` key exchange on Linux OpenSSH servers using existing vendor-provided capabilities.

It helps infrastructure administrators and security teams prepare SSH communications for post-quantum threats, including store-now, decrypt-later attacks. It does not certify full post-quantum compliance or modify SSH authentication keys.

* [Read the NSA directive](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/)
* [Read joint statement from Oracle, OpenAI, Anthropic, Apple, Cloudflare, Microsoft, Google, and Amazon](https://openai.com/index/joint-statement-post-quantum-cryptography/)

Oracle Blog guidelines:

* [oracle-ai-database-26ai-pqc](https://blogs.oracle.com/database/oracle-ai-database-26ai-pqc)
* [database-19c-post-quantum-cryptography](https://blogs.oracle.com/database/database-19c-now-supports-tls-1-3-post-quantum-cryptography)
* [make-cryptographic-posture-visible-across-your-oracle-database-fleet](https://blogs.oracle.com/database/make-cryptographic-posture-visible-across-your-oracle-database-fleet)
* [project-quantum-leap](https://blog.cloudflare.com/project-quantum-leap/)

[Watch toolkit video demonstration](https://olygo.objectstorage.eu-frankfurt-1.oci.customer-oci.com/p/waO160CdA6HRK-vv_Ov8tkbNgblOk-L8cH1GnRBtLhI5mVKdU-FjRkrsomP6Zbwh/n/olygo/b/github_post-quantum-ssh/o/post-quantum-ssh-demo.mp4)

![Home](.images/00.png)

## Installation

```bash
git clone --depth 1 https://github.com/oracle-devrel/technology-engineering.git && cd technology-engineering/oci-and-db/compute-and-storage/compute/compute-software/linux-instances
chmod +x ./post-quantum-ssh/pqc-ssh-remediate.sh
sudo ./post-quantum-ssh/pqc-ssh-remediate.sh --check
sudo ./post-quantum-ssh/pqc-ssh-remediate.sh --apply
```


## Key features

- Automatic Linux distribution and version detection.
- Effective SSH server configuration and ML-KEM capability checks.
- Read-only audit mode (default) and explicit remediation mode.
- Native system-wide crypto-policy remediation on Enterprise Linux.
- SSH-only configuration remediation on Ubuntu.
- FIPS detection before remediation; no automatic changes on detected FIPS systems requiring remediation.
- Configuration backup, validation and automatic rollback on detected failures.
- Optional, explicitly confirmed vendor package updates when required capabilities are missing.
- Explicit SSH service restart after a successful approved package transaction that changes relevant package versions and configuration validation; service activity is checked.
- Separate confirmation before configuration remediation.
- Structured output sections covering inventory, diagnosis, proposed actions, validation and next steps.
- No automatic OS migration, repository addition or reboot. Package transactions may install dependencies and restart services.
- Actionable recommendations for unsupported systems.

## Distribution coverage

The following is a target compatibility matrix, not a certification or a completed cross-distribution test matrix. Actual behavior depends on installed vendor packages, crypto policies and SSH configuration.

| Distribution | Target releases | Expected remediation path |
|---|---|---|
| Oracle Linux | 7, 8 | OS migration if ML-KEM is unavailable |
| Oracle Linux | 9, 10 | Vendor package updates or PQ crypto policy, where available; OL 9.8+ is a relevant baseline |
| Red Hat Enterprise Linux | 7, 8 | OS migration if ML-KEM is unavailable |
| Red Hat Enterprise Linux | 9, 10 | Vendor package updates or PQ crypto policy, where available |
| AlmaLinux | 8, 9, 10 | Migration, package updates or PQ policy depending on capabilities |
| Rocky Linux | 8, 9, 10 | Migration, package updates or PQ policy depending on capabilities |
| Ubuntu | 18.04, 20.04, 22.04, 24.04, 26.04 LTS | Vendor package updates or OS upgrade if needed; SSH configuration if ML-KEM is supported |

AlmaLinux and Rocky Linux have no version 7. Older releases may require extended support or migration. The script recognizes distribution IDs rather than enforcing a fixed release allowlist. It probes the server binary instead of relying solely on version numbers, allowing for vendor backports.

## Accepted key exchange algorithms

- `mlkem768x25519-sha256`
- `mlkem768nistp256-sha256`
- `mlkem1024nistp384-sha384`

These are the utility's explicit acceptance criteria. SNTRUP761 is reported when enabled but never satisfies the ML-KEM acceptance criteria. Classical algorithms are not intentionally prohibited; this is an enablement tool, not a PQ-only enforcement tool.

## Prerequisites

- Run locally on the Linux server being assessed, with root privileges.
- Bash, standard Linux utilities and a vendor-provided OpenSSH server.
- A valid standard `/etc/ssh/sshd_config` and required SSH runtime directories.
- For Enterprise Linux remediation: `update-crypto-policies` and the vendor-provided `PQ.pmod` module.
- For remote verification: a separate SSH client supporting an accepted ML-KEM algorithm, valid authentication and a trusted server host key.

Before applying changes, arrange a maintenance window, review application compatibility, create a recoverable system or boot-volume backup, and test emergency console access. An interactive terminal is required to approve changes. On OCI, a boot volume backup and tested instance console access are recommended. The script asks for confirmation but cannot verify that these safeguards exist.

## Quick start

Copy `pqc-ssh-remediate.sh` to the target server and review its contents before running it.

### 1. Audit (no configuration changes)

```bash
sudo bash pqc-ssh-remediate.sh --check
```

Running without an option also selects audit mode. The script reports installed packages, effective KEX algorithms, crypto policy where applicable, and whether remediation is available.

### 2. Apply remediation

```bash
sudo bash pqc-ssh-remediate.sh --apply
```

On Enterprise Linux, the script appends `:PQ` to the existing system crypto policy when supported. This may affect applications beyond SSH, including TLS consumers. On Ubuntu, it prepends an explicit `KexAlgorithms` directive to the main SSH configuration, preferring supported ML-KEM algorithms while preserving the currently effective algorithms.

The script validates the resulting configuration with `sshd -t` and checks the effective KEX list using `sshd -T`. The configuration-only step does not restart SSH. An approved successful package transaction that changes relevant package versions triggers an explicit SSH restart after validation; package-manager hooks may also restart services.

### Optional package update workflow

If ML-KEM support or the required Enterprise Linux PQ module is missing, the script displays the proposed package command. Audit mode does not refresh repository metadata or install packages. Apply mode asks for explicit confirmation (default: No), creates a configuration backup and runs the applicable command:

| Platform | Proposed commands |
|---|---|
| Ubuntu | `apt-get update`, then `apt-get install --only-upgrade openssh-server openssh-client` |
| Enterprise Linux | `dnf upgrade openssh openssh-server` (or `yum` if DNF is unavailable), including installed OpenSSH client and crypto-policy packages where applicable |

Only existing configured repositories are used; ensure they are trusted and vendor-supported. The script does not check candidate package versions in advance or guarantee that an update is available. Dependencies may change. The package manager may request further confirmation. After a successful transaction, the script runs `sshd -t` and, if relevant package inventory changes, explicitly restarts `ssh.service` on Ubuntu or `sshd.service` on Enterprise Linux using systemd, and checks `systemctl is-active`. It then rechecks server capabilities and effective configuration. The restart occurs if relevant package inventory changes, even if ML-KEM remains unavailable. If inventory is unchanged, the explicit restart is skipped. If validation or restart fails, the script stops with exit code 30; resolve the problem before rebooting. A running systemd instance is required for this automatic restart. Test a new remote SSH connection before closing the current session. Configuration changes require separate approval.

For EL 7/8 with missing required capabilities, the script recommends migration rather than attempting a package update. Ubuntu 24.04 originally ships OpenSSH 9.6p1; upstream ML-KEM support began in 9.9. A normal package update may therefore leave ML-KEM unavailable. If so, use a supported release or vendor-provided packages that supply ML-KEM; do not mix distribution repositories.

### 3. Reboot after successful remediation

When the script reports `REBOOT REQUIRED`, schedule and perform a reboot:

```bash
sudo reboot
```

A reboot is requested deliberately to ensure that system-wide crypto-policy changes are picked up by services. For SSH-only changes, a reboot is a conservative operational choice rather than necessarily a technical requirement.

### 4. Verify remotely after reboot

From a separate trusted client, check its capabilities:

```bash
ssh -V
ssh -Q kex | grep mlkem
```

Then test the actual negotiated algorithm (replace the username, hostname and key path):

```bash
ssh -v -S none -i /path/to/private_key \
  -o StrictHostKeyChecking=yes -o UpdateHostKeys=no \
  -o ClearAllForwardings=yes user@server.example.com true
```

Check for a `debug1: kex: algorithm:` line containing an accepted algorithm and confirm the command succeeds. A local configuration check alone does not establish that a live connection negotiates ML-KEM.

## Example output

Illustrative output for a supported Oracle Linux server after successful remediation:

```text
Policy: DEFAULT
Server accepts: mlkem768x25519-sha256
Proposed system-wide policy: DEFAULT:PQ (affects SSH and other crypto consumers)
Backup: /var/backups/pqc-ssh.XXXXXXXX
REMEDIATED - REBOOT REQUIRED (configuration validated; remote verification pending): mlkem768x25519-sha256
REBOOT REQUIRED: sudo reboot (schedule a maintenance window).
After reboot, verify the negotiated KEX remotely. Configuration-only changes do not restart SSH.
```

Example for an older Enterprise Linux server without ML-KEM:

```text
NOT READY - ACTION REQUIRED
ML-KEM unavailable with installed vendor components. Review supported OS migration to EL 9/10; no package update attempted.
FINAL STATUS
Exit code: 20
```

No upgrade or migration is initiated in this EL 7/8 case. Administrators must plan any OS migration separately.

Example interactive update prompt:

```text
4. OPTIONAL PACKAGE UPDATE
Only configured repositories will be used. Dependencies may also change.
Package upgrades are NOT automatically rolled back and may restart SSH through package hooks.
This script will explicitly restart SSH if relevant package versions change and configuration validation succeeds.
Backup and emergency console verified; proceed with package update and SSH restart? [y/N]:
```

The final status includes an exit code on most paths. The summary distinguishes attempted transactions, changed package inventory, committed configuration changes and explicit restart status. Reboot is requested after changes; resolve errors before rebooting.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Accepted algorithm present in on-disk configuration, or remediation successfully validated |
| 2 | Invalid usage or insufficient privileges |
| 10 | Configuration remediation available in audit mode, or configuration change declined |
| 20 | Automatic remediation unavailable or required capabilities still missing (including after a declined update); review diagnostic |
| 30 | Technical or configuration error |
| 31 | Automatic rollback failed; manual recovery required |

## Backup and rollback

**A configuration backup is not a system backup. Loss of SSH connectivity remains possible.** A boot volume backup (including OCI Boot Volume Backup) or recoverable system snapshot is strongly recommended before remediation, even in a lab. The risk is expected to be low with a valid standard configuration, but has not been quantified across the target distributions. For production, create a recoverable system backup or VM snapshot, test out-of-band access and obtain maintenance approval before running apply mode.

Before a confirmed package update, the script copies `/etc/ssh` and, on Enterprise Linux where present, `/etc/crypto-policies` into `/var/backups/pqc-ssh-packages.*`. These backups may contain private host keys and must be protected. Package versions and dependencies are not automatically rolled back; a failed or partial transaction may require vendor-supported package recovery or restoration of the system backup. Review package-manager output before rebooting.


Before applying configuration changes, the utility saves the main SSH configuration and previous crypto policy in a private directory under `/var/backups/pqc-ssh.*`. It attempts automatic rollback on detected remediation errors and handled termination signals.

For manual rollback on Enterprise Linux, restore the previous policy printed by the script:

```bash
sudo update-crypto-policies --set '<previous-policy>'
sudo sshd -t
```

On Ubuntu, restore the saved configuration using the actual backup directory printed by the script:

```bash
sudo cp -a /var/backups/pqc-ssh.XXXXXXXX/sshd_config /etc/ssh/sshd_config
sudo sshd -t
```

After successful validation, schedule a reboot to apply the restored configuration and verify remote access. Configuration-step backups cover the main SSH configuration and policy name, not the entire system. Restoring these does not undo package updates. Rollback cannot be guaranteed after power loss or an uncatchable termination signal.

## Security and operational considerations

- The tool does not explicitly generate, rotate or transfer SSH authentication keys; vendor package hooks may perform their normal maintenance actions.
- Approved package updates that change relevant package inventory explicitly restart SSH after validation; package hooks can also restart SSH or other services and affect dependencies. Keep a tested emergency console available. An active service does not guarantee remote authentication or connectivity. Configuration-only remediation still requires the planned reboot.
- No unattended approval flag is provided; non-interactive execution cannot approve changes.
- After reboot, verify SSH authentication, negotiated KEX and application connectivity before declaring success.
- FIPS systems requiring remediation are left unchanged for vendor-approved manual review. A READY result is not proof of FIPS certification.
- System-wide policy changes may affect non-SSH workloads. Review dependencies before applying them.
- Existing PQ or NO-PQ policy configurations without effective ML-KEM require manual investigation.
- Non-standard SSH configurations, service command-line overrides and custom crypto-policy overrides may require manual remediation.
- Ubuntu remediation pins the effective KEX list at the time of execution; review it after future OpenSSH upgrades to benefit from updated vendor defaults.
- A local ML-KEM ENABLED result means an accepted algorithm is present in the inspected configuration. Only a fresh remote connection negotiating an accepted algorithm establishes readiness for that access path.
- Use official vendor packages and supported OS upgrade paths. Do not bypass security policies to obtain a READY result.

## Validation status

This utility is intended for evaluation and controlled deployment. It has not been qualified on every listed distribution and release. Test audit, interactive package updates (including declined and failed transactions), remediation, explicit SSH restart (including failure paths), rollback and post-reboot connectivity on representative lab systems before production rollout. No vendor certification or endorsement is implied.

## References

- [OpenSSH: Post-Quantum Cryptography](https://openssh.com/pq.html)
- [Oracle Linux 9 documentation](https://docs.oracle.com/en/operating-systems/oracle-linux/9/)
- [Oracle Linux 10 documentation](https://docs.oracle.com/en/operating-systems/oracle-linux/10/)
- [Red Hat: Post-Quantum Cryptography](https://access.redhat.com/security/pqc/rhel)
- [Ubuntu Server documentation](https://documentation.ubuntu.com/server/)


## Uniform ML-KEM readiness strategy

The same three-algorithm acceptance list applies to every target distribution. A local result is not a remote readiness result. SNTRUP761 is informational only. FIPS 140-3 compliance requires separate verification of module certificates and approved operating conditions; host and user authentication are also separate checks.

If installed packages lack ML-KEM, review vendor-supported updates. If no suitable candidate exists, plan a supported OS migration; a reboot alone cannot add algorithm support. For Ubuntu 24.04, check `apt-cache policy openssh-server` and consider Ubuntu 26.04 LTS if no supported ML-KEM package is available. For EL 7/8 without ML-KEM, the tool recommends migration rather than attempting package updates. For EL 9/10, inspect installed packages and crypto policy capabilities. The tool does not establish repository candidate capability in advance.

A boot volume backup or recoverable system snapshot and tested emergency console access are strongly recommended even in a lab. The risk of losing SSH access has not been quantified across the target distributions.

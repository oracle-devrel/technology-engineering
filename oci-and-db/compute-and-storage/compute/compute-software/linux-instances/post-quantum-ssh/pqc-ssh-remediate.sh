#!/usr/bin/env bash
# Version 1.1.0 - ML-KEM SSH readiness; optional confirmed package updates.
# Author - Florian Bonneville

set -u
set -o pipefail
export LC_ALL=C
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
mode=${1:---check}
case "$mode" in --check|--apply) ;; *) echo 'Usage: sudo bash pqc-ssh-remediate-v2.4.sh [--check|--apply]'; exit 2;; esac
[[ $# -le 1 && $EUID -eq 0 ]] || { echo 'Run as root, with at most one option.'; exit 2; }
section(){ printf '\n============================================================\n  %s\n============================================================\n' "$*"; }
confirm(){ local answer; [[ -t 0 ]] || return 1; read -r -p "$1 [y/N]: " answer; [[ $answer == y || $answer == Y || $answer == yes || $answer == YES ]]; }
updated=0
package_changed=0
config_changed=0
fips=unknown
restart_status="not attempted"
summary(){
 section 'FINAL ASSESSMENT AND NEXT STEPS'
 log "Exit code: $1"
 log "Package transaction attempted: $updated (1=yes)"
 log "Package inventory changed: $package_changed (1=yes)"
 log "Configuration change committed: $config_changed (1=yes)"
 log "Explicit SSH restart: $restart_status"
 log 'FIPS 140-3 compliance: not assessed; validate module certificates and operating conditions separately.'
 section 'FINAL VERDICT - WHAT YOU NEED TO DO'
 case "$1" in
  0)
   if [[ $package_changed == 1 || $config_changed == 1 ]]; then
    log 'STATUS: REMEDIATED - REBOOT REQUIRED'
    log 'ACTION: Schedule a maintenance window, run sudo reboot, then verify SSH remotely.'
   else
    log 'STATUS: ML-KEM ALREADY ENABLED - NO LOCAL REMEDIATION REQUIRED'
    log 'ACTION: No configuration change or reboot required by this run.'
    log 'If an earlier change is pending, complete its reboot first.'
   fi;;
  10) log 'STATUS: NOT READY - CONFIGURATION CHANGE AVAILABLE'
      log 'ACTION: Run --apply and approve the proposed change after reviewing backup and recovery access.';;
  20) log 'STATUS: NOT READY - ACTION REQUIRED'
      log "ACTION: ${reason:-Review the diagnostic above.}" 
      if [[ $mode == --check && ${need_update:-0} == 1 && ${update_offered:-0} == 1 ]]; then
       log 'Run --apply to review and optionally install available package updates.'
      fi;;
  *) log 'STATUS: UNABLE TO VERIFY - ERROR REQUIRES ATTENTION'
     log 'ACTION: Resolve the reported error and verify recovery access before rebooting.';;
 esac
 if [[ $1 != 0 && ( $updated == 1 || $package_changed == 1 || $config_changed == 1 ) ]]; then
  log 'Changes may have been made; review them and plan a reboot once errors or blockers are resolved.'
 fi
 log 'REMOTE VERIFICATION: Required before declaring any SSH access path compliant.'
 log 'FIPS 140-3 and host/user authentication must be assessed separately.' 
}
log(){ printf '%s\n' "$*"; }
# Create the backup parent only when an approved change needs it.
ensure_backup_parent(){
 local parent=/var/backups
 [[ ! -L $parent ]] || fail 'Backup parent is a symbolic link; review /var/backups manually.'
 mkdir -p -m 0700 "$parent" || fail 'Cannot create /var/backups; check filesystem permissions and free space.'
 [[ -d $parent && -w $parent ]] || fail 'Backup parent is not a writable directory.'
 local owner perms
 owner=$(stat -c %u "$parent") || fail 'Cannot inspect backup directory owner.'
 perms=$(stat -c %a "$parent") || fail 'Cannot inspect backup directory permissions.'
 [[ $owner == 0 && $perms =~ ^[0-7]+$ ]] || fail 'Backup directory must be owned by root.'
 (( (8#$perms & 0022) == 0 )) || fail 'Backup directory is group/world writable; review permissions manually.'
}
require_commands(){
 local cmd
 for cmd in "$@"; do command -v "$cmd" >/dev/null 2>&1 || fail "Required command missing: $cmd. Install the vendor package and retry."; done
}
check_service(){
 require_commands systemctl
 [[ -d /run/systemd/system ]] || fail 'No running systemd detected; use a supported host or perform the update manually.'
 if [[ $family == ubuntu ]]; then service_unit=ssh.service; else service_unit=sshd.service; fi
 [[ $(systemctl show -p LoadState --value "$service_unit" 2>/dev/null) == loaded ]] || fail "SSH unit not loaded: $service_unit. Review service configuration."
}

fail(){ section "ERROR"; log "$*"; if [[ ${changed:-0} != 1 ]]; then summary 30; fi; exit 30; }
unsupported(){ reason="$*"; section "NOT READY - ACTION REQUIRED"; log "$*"; summary 20; exit 20; }
[[ -r /etc/os-release ]] || fail 'Missing /etc/os-release'
. /etc/os-release
ID=${ID:-unknown}
VERSION_ID=${VERSION_ID:-unknown}
section 'SSH POST-QUANTUM READINESS | VERSION 2.4'
log 'Checks ML-KEM support and effective SSH configuration.'
log 'No OS migration, third-party repository setup or automatic reboot.'
log 'After a successful package transaction that changes relevant package versions, SSH is explicitly restarted after configuration validation.'
log 'A boot volume backup or recoverable system snapshot and tested console access are strongly recommended, even in a lab. Risk has not been quantified.'
section '1. SYSTEM INVENTORY'
log "OS: ${PRETTY_NAME:-$ID} | mode: $mode"
case "$ID" in ol|rhel|almalinux|rocky) family=el;; ubuntu) family=ubuntu;; *) unsupported 'Distribution not covered.';; esac
require_commands awk grep tr cat sort stat
if [[ $family == el ]]; then require_commands rpm; else require_commands dpkg-query; fi
if [[ $mode == --apply ]]; then require_commands mkdir mktemp cp mv rm; fi
sshd=$(command -v sshd) || unsupported 'Install the vendor openssh-server package.'
[[ -f /etc/ssh/sshd_config ]] || fail 'Missing standard sshd_config.'
if [[ $family == el ]]; then rpm -q openssh openssh-server crypto-policies 2>/dev/null || :; else dpkg-query -W openssh-server openssh-client 2>/dev/null || :; fi
# Ubuntu may require /run/sshd to exist; do not create it in audit mode.
"$sshd" -t || fail 'Existing SSH configuration invalid or runtime directory missing; fix before proceeding. On Ubuntu, if /run/sshd is missing, verify the SSH service and its runtime directory; audit mode does not create it.'
get_kex(){ "$sshd" -T | awk '$1=="kexalgorithms" {print $2}'; }
accepted(){ tr ',' '\n' | grep -Ex 'mlkem768(x25519|nistp256)-sha256|mlkem1024nistp384-sha384'; }
current=$(get_kex) || fail 'Cannot read effective sshd configuration.'
[[ -n $current ]] || fail 'No effective KEX list.'
section "2. EFFECTIVE SSH CONFIGURATION"
fips=$(cat /proc/sys/crypto/fips_enabled 2>/dev/null || echo unknown)
log "Kernel FIPS flag: $fips"
if printf '%s\n' "$current" | tr ',' '\n' | grep -q '^sntrup761x25519'; then log 'SNTRUP761 enabled: hybrid PQC, but NOT accepted for ML-KEM readiness.'; fi
log "KEX: $current"
policy=''; if [[ $family == el ]] && command -v update-crypto-policies >/dev/null; then policy=$(update-crypto-policies --show) || fail 'Cannot read crypto policy'; log "Policy: $policy"; fi
if matches=$(printf '%s\n' "$current" | accepted); then log "ML-KEM ENABLED - REMOTE VERIFICATION REQUIRED: $matches"; summary 0; exit 0; fi
if [[ $fips == 1 || $policy == FIPS* || -e /etc/system-fips || -e /etc/ubuntu-fips ]]; then unsupported 'FIPS COMPLIANCE - MANUAL REVIEW REQUIRED. Obtain vendor-approved ML-KEM/FIPS configuration; no automatic change.'; fi
# Probe the server binary, not the client, using a command-line override.
probe(){ supported=()
for alg in mlkem768x25519-sha256 mlkem768nistp256-sha256 mlkem1024nistp384-sha384; do
 if "$sshd" -T -o "KexAlgorithms=$alg" >/dev/null 2>&1; then supported+=("$alg"); fi
done
}
probe
section '3. CAPABILITY AND UPDATE ASSESSMENT'
need_update=0
[[ ${#supported[@]} -gt 0 ]] || need_update=1
if [[ $family == el && ! -f /usr/share/crypto-policies/policies/modules/PQ.pmod ]]; then need_update=1; fi
if [[ $need_update == 1 && $family == el && ( ${VERSION_ID%%.*} == 7 || ${VERSION_ID%%.*} == 8 ) ]]; then
 unsupported 'ML-KEM unavailable with installed vendor components. Review supported OS migration to EL 9/10; no package update attempted.'
fi
inventory(){
 if [[ $family == ubuntu ]]; then dpkg-query -W -f='${Package} ${Version} ${Status}\n' | awk '$1 ~ /^openssh-/ && $NF == "installed" {print $1, $2}' | sort; else rpm -qa 'openssh*' 'crypto-policies*' | sort; fi
}
if [[ $need_update == 1 ]]; then
 if [[ $family == ubuntu ]]; then
  packages=(openssh-server openssh-client)
  manager=apt-get
  command=(apt-get install --only-upgrade "${packages[@]}")
  log 'Refresh package metadata: apt-get update'
 else
  manager=dnf; command -v dnf >/dev/null || manager=yum
  packages=(openssh openssh-server)
  for pkg in openssh-clients crypto-policies crypto-policies-scripts; do rpm -q "$pkg" >/dev/null 2>&1 && packages+=("$pkg"); done
  command=("$manager" upgrade "${packages[@]}")
 fi
 command -v "$manager" >/dev/null 2>&1 || unsupported "Package manager unavailable: $manager. Review vendor package management manually."
 update_offered=1
 printf 'Proposed package command: '; printf '%q ' "${command[@]}"; printf '\n'
 if [[ $mode == --apply ]]; then
  section '4. OPTIONAL PACKAGE UPDATE'
  log 'Only configured repositories will be used. Dependencies may also change.'
  log 'Package upgrades are NOT automatically rolled back and may restart SSH through package hooks.'
  log 'This script will explicitly restart SSH if relevant package versions change and configuration validation succeeds.'
  if confirm 'Backup and emergency console verified; proceed with package update and SSH restart?'; then
   require_commands "$manager"
   check_service
   ensure_backup_parent
   pkgbackup=$(mktemp -d /var/backups/pqc-ssh-packages.XXXXXXXX) || fail 'Cannot create package backup directory.'
   cp -a /etc/ssh "$pkgbackup/" || fail 'Cannot back up SSH configuration.'
   if [[ $family == el && -d /etc/crypto-policies ]]; then cp -a /etc/crypto-policies "$pkgbackup/" || fail 'Cannot back up crypto policy.'; fi
   log "Pre-update configuration backup: $pkgbackup"
   if [[ $family == ubuntu ]]; then apt-get update || fail 'Repository metadata refresh failed.'; fi
   before=$(inventory) || fail 'Cannot read package inventory before update.'
   updated=1
   transaction_rc=0
   "${command[@]}" || transaction_rc=$?
   after=$(inventory) || fail 'Cannot read package inventory after transaction; package state may have changed.'
   if [[ $before != "$after" ]]; then package_changed=1; fi
   [[ $transaction_rc == 0 ]] || fail 'Package transaction failed or was cancelled; packages may have changed. Inspect package manager output before reboot.'
   "$sshd" -t || fail 'SSH configuration invalid after package update.' 
   if [[ $before != "$after" ]]; then
   package_changed=1
   section '4A. POST-UPDATE SSH SERVICE RESTART' 
   if [[ $family == ubuntu ]]; then service_unit=ssh.service; else service_unit=sshd.service; fi
   restart_status="failed or not verified ($service_unit)"
   log "Restarting $service_unit after successful package transaction and sshd -t."
   if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
    systemctl restart "$service_unit" || fail 'SSH restart failed. Keep this session open; use emergency console if needed. Inspect service logs before reboot.'
    systemctl is-active --quiet "$service_unit" || fail 'SSH service is not active after restart. Inspect service logs and recover before reboot.'
   else
    fail 'No running systemd detected; restart SSH manually using the platform service manager and verify connectivity.'
   fi
   restart_status="successful ($service_unit active)"
   log "SSH restart: $restart_status"
   log 'Test a new remote SSH connection before closing this session.'
   else
    restart_status='skipped: package inventory unchanged'
    log 'No relevant package version changed; explicit restart skipped.'
   fi
   current=$(get_kex) || fail 'Cannot read updated SSH configuration.' 
   if [[ $family == el ]] && command -v update-crypto-policies >/dev/null; then policy=$(update-crypto-policies --show) || fail 'Cannot read updated policy.'; fi
   probe
   log "Post-update KEX: $current"
   if matches=$(printf '%s\n' "$current" | accepted); then section 'ML-KEM ENABLED - REMOTE VERIFICATION REQUIRED'; log "$matches"; summary 0; exit 0; fi
  else log 'Package update declined or no interactive terminal. No package changes made.'; fi
 else log 'Audit only: package update not attempted. Run --apply to review and confirm.'; fi
fi
if [[ ${#supported[@]} -eq 0 ]]; then
 if [[ $family == el ]]; then
  if [[ ${VERSION_ID%%.*} == 7 || ${VERSION_ID%%.*} == 8 ]]; then unsupported 'Server lacks ML-KEM. Migrate to a supported EL 9/10 release with vendor ML-KEM packages.'; fi
  unsupported 'Server lacks ML-KEM. Update openssh-server, openssh and crypto-policies from vendor repositories; rerun. If unavailable, upgrade OS.'
 else unsupported 'NO READY - installed server lacks ML-KEM. Check vendor package candidates (apt-cache policy openssh-server). If no supported ML-KEM package is available, plan migration to Ubuntu 26.04 LTS or another supported release providing ML-KEM. Reboot alone cannot add ML-KEM.'; fi
fi
log "Server accepts: ${supported[*]}"
if [[ $family == el ]]; then
 [[ -n $policy ]] || unsupported 'No system crypto policy manager; use vendor-supported upgrade/configuration.'
 case ":$policy:" in *:NO-PQ:*|*:PQ:*) unsupported 'Existing PQ/NO-PQ policy but no effective ML-KEM. Review policy overrides and update vendor packages manually.';; esac
 [[ -f /usr/share/crypto-policies/policies/modules/PQ.pmod ]] || unsupported 'PQ module absent. Update vendor crypto-policies and OpenSSH, or upgrade OS.'
 target="$policy:PQ"
 log "Proposed system-wide policy: $target (affects SSH and other crypto consumers)"
else
 target=/etc/ssh/sshd_config
 log 'Proposed SSH-only change: prepend explicit KEX list, preserving existing algorithms.'
fi
[[ $mode == --apply ]] || { log 'CHANGE AVAILABLE: run with --apply after review.'; summary 10; exit 10; }
section '5. CONFIGURATION REMEDIATION'
log 'Confirm a system backup and emergency console access before continuing.'
confirm 'Apply the proposed configuration change?' || { log 'Configuration change declined; no configuration changes applied by this step.'; summary 10; exit 10; }
ensure_backup_parent
if [[ $family == ubuntu && -L /etc/ssh/sshd_config ]]; then fail 'SSH configuration is a symbolic link; manual remediation required.'; fi
backup=$(mktemp -d /var/backups/pqc-ssh.XXXXXXXX) || fail 'Cannot create backup directory.'
cp -a /etc/ssh/sshd_config "$backup/sshd_config" || fail 'Backup failed.'
cp -a /etc/ssh "$backup/ssh" || fail 'Cannot back up SSH configuration tree.'
if [[ $family == el && -d /etc/crypto-policies ]]; then cp -a /etc/crypto-policies "$backup/" || fail 'Cannot back up crypto policy tree.'; fi
printf '%s\n' "$policy" > "$backup/crypto-policy.before" || fail 'Backup failed.'
log "Backup: $backup"
changed=0
rollback(){
 if [[ $family == el ]]; then update-crypto-policies --set "$policy"; else cp -a "$backup/sshd_config" /etc/ssh/sshd_config; fi
}
cleanup(){ rc=$?; trap - EXIT; if [[ -n ${tmp:-} ]]; then rm -f -- "$tmp" || log "Warning: cannot remove temporary file: $tmp"; fi; if [[ $changed == 1 ]]; then log 'Rolling back...'; if ! rollback || ! "$sshd" -t; then log "CRITICAL: rollback failed; backup: $backup"; summary 31; exit 31; fi; log "Configuration rollback validated."; summary "$rc"; fi; exit "$rc"; }
trap cleanup EXIT
trap 'exit 30' HUP INT TERM
changed=1
if [[ $family == el ]]; then
 update-crypto-policies --set "$target" || fail 'Policy update failed.'
else
 # Preserve all currently effective algorithms and prefer supported ML-KEM.
 prefix=$(IFS=,; echo "${supported[*]}")
 tmp=$(mktemp /etc/ssh/.pqc-config.XXXXXXXX) || fail 'Cannot create temporary config.'
 cp -a /etc/ssh/sshd_config "$tmp" || fail 'Cannot copy config metadata.'
 { printf '# Managed ML-KEM preference (pqc-ssh-remediate)\nKexAlgorithms %s,%s\n' "$prefix" "$current"; cat "$backup/sshd_config"; } > "$tmp" || fail 'Cannot write config.'
 "$sshd" -t -f "$tmp" || { rm -f "$tmp"; fail 'Candidate config invalid.'; }
 mv -f "$tmp" /etc/ssh/sshd_config || fail 'Cannot install config.'
fi
"$sshd" -t || fail 'New configuration invalid.'
new=$(get_kex) || fail 'Cannot read new configuration.'
matches=$(printf '%s\n' "$new" | accepted) || fail 'ML-KEM still absent; check vendor packages or SSH overrides.'
changed=0
config_changed=1
section "6. VALIDATION AND NEXT STEPS"
log "REMEDIATED - REBOOT REQUIRED (configuration validated; remote verification pending): $matches"
log "Rollback backup: $backup"
if [[ $family == el ]]; then log "Rollback: update-crypto-policies --set '$policy'"; else log "Rollback: cp -a '$backup/sshd_config' /etc/ssh/sshd_config"; fi
log 'REBOOT REQUIRED: sudo reboot (schedule a maintenance window).'
log 'After reboot, verify the negotiated KEX remotely. Configuration-only changes do not restart SSH.'
summary 0
exit 0

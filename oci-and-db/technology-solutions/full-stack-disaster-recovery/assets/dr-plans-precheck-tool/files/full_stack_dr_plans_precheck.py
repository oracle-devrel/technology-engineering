#!/usr/bin/env -S python3 -x
#
# Copyright (c) 2026, Oracle and/or its affiliates.
# Licensed under the Universal Permissive License v1.0 as shown at https://oss.oracle.com/licenses/upl.
#
# Example script written by Antoun Moubarak, Cloud Architecture Specialist

import argparse
import logging
from logging.handlers import RotatingFileHandler
from datetime import datetime
from uuid import uuid4
import re
import sys
from enum import Enum
from pathlib import Path
from typing import Pattern

import oci
from oci.exceptions import ServiceError

# === Constants === #
DRPG_OCID_PATTERN = re.compile(r'^ocid1\.drprotectiongroup\.[^.]+\.[^.]+\.[^.]+$')
TOPIC_OCID_PATTERN = re.compile(r'^ocid1\.onstopic\.[^.]+\.[^.]+\.[^.]+$')
REGION_PATTERN = re.compile(r'^[a-z0-9]{2}-[a-z0-9]+-\d{1}$')

REGION_MAPPING = {
    'iad': 'us-ashburn-1',
    'phx': 'us-phoenix-1',
}


# === Enums === #
class DrPlanType(Enum):
    SWITCHOVER = "SWITCHOVER"
    FAILOVER = "FAILOVER"
    START_DRILL = "START_DRILL"
    STOP_DRILL = "STOP_DRILL"


# === Logging Configuration === #
def setup_logger(drpg_ocid: str, base_dir: Path):
    logs_dir = base_dir / "logs"
    run_id = datetime.now().strftime("%Y%m%d_%H%M%S_%f") + "_" + uuid4().hex[:8]
    # Never use unvalidated input as a filename.
    valid = DRPG_OCID_PATTERN.fullmatch(drpg_ocid) and not any(
        c in drpg_ocid for c in ("/", "\\", "\x00")
    )
    log_name = drpg_ocid if valid else "invalid_drpg"
    all_log = logs_dir / f"{log_name}.log"
    notification_log = logs_dir / f"{log_name}_{run_id}_notification.log"

    logger = logging.getLogger("drpg_precheck")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    for handler in logger.handlers[:]:
        logger.removeHandler(handler)
        handler.close()

    formatter = logging.Formatter(
        "%(asctime)s - %(levelname)s - %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    console = logging.StreamHandler(sys.stderr)
    console.setFormatter(formatter)
    logger.addHandler(console)

    try:
        logs_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        for handler in (
            RotatingFileHandler(all_log, maxBytes=5 * 1024 * 1024,
                                backupCount=5, encoding="utf-8"),
        ):
            handler.setFormatter(formatter)
            logger.addHandler(handler)
        notification = logging.FileHandler(notification_log, encoding="utf-8")
        notification.setFormatter(formatter)
        logger.addHandler(notification)
    except (OSError, ValueError) as exc:
        logger.error("Unable to initialize file logging in %s: %s", logs_dir, exc)
        for handler in logger.handlers[:]:
            logger.removeHandler(handler)
            handler.close()
        raise SystemExit(1) from exc

    logger.info("Persistent log: %s", all_log)
    return logger, notification_log


# === Utility Functions === #
def is_valid_ocid(ocid: str, pattern: Pattern) -> bool:
    return bool(pattern.fullmatch(ocid)) and not any(c in ocid for c in ("/", "\\", "\x00"))

def normalize_region(region: str) -> str:
    if REGION_PATTERN.match(region):
        return region
    return REGION_MAPPING.get(region)


# === Authentication === #
AUTH_TYPES = ("instance_principal", "api_key", "security_token",
              "resource_principal")


def get_authentication(auth_type, config_file, profile):
    if auth_type == "instance_principal":
        return {}, oci.auth.signers.InstancePrincipalsSecurityTokenSigner()
    if auth_type == "resource_principal":
        return {}, oci.auth.signers.get_resource_principals_signer()
    if auth_type not in ("api_key", "security_token"):
        raise ValueError(f"Unsupported authentication type: {auth_type}")
    config = oci.config.from_file(
        file_location=str(Path(config_file).expanduser()), profile_name=profile)
    if auth_type == "api_key":
        oci.config.validate_config(config)
        return config, None
    token = Path(config["security_token_file"]).expanduser().read_text(
        encoding="utf-8").strip()
    key = oci.signer.load_private_key_from_file(
        str(Path(config["key_file"]).expanduser()), config.get("pass_phrase"))
    return {}, oci.auth.signers.SecurityTokenSigner(token, key)


def create_oci_client(client_class, auth, region):
    config, signer = auth
    client_config = {**config, "region": region}
    if signer is None:
        return client_class(config=client_config)
    return client_class(config=client_config, signer=signer)


# === OCI Interactions === #
def get_drpg_details(drpg_ocid, client, logger):
    try:
        return client.get_dr_protection_group(drpg_ocid)
    except ServiceError as e:
        logger.error(f"Service error: {e.message}", exc_info=True)
    except Exception as e:
        logger.error(f"Unexpected error: {str(e)}", exc_info=True)
    return None

def list_active_dr_plans(drpg_ocid, client, logger):
    transitional_states = {"CREATING", "UPDATING", "DELETING"}

    try:
        all_dr_plans = client.list_dr_plans(drpg_ocid)
        for plan in all_dr_plans.data.items:
            if plan.lifecycle_state in transitional_states:
                logger.error(f"Found transitional state for plan: {plan.display_name} in state {plan.lifecycle_state}")
                return plan.lifecycle_state

        # No transitional plans found, fetch ACTIVE ones
        active_plans = client.list_dr_plans(drpg_ocid, lifecycle_state="ACTIVE")
        logger.info(f"Found {len(active_plans.data.items)} active DR plans.")
        return active_plans.data.items  # Return list of active plans

    except Exception as e:
        logger.error(f"Failed to list DR plans: {str(e)}", exc_info=True)
        return None

def send_notification(auth, drpg_name, drpg_ocid, topic_ocid, log, logger):
    try:
        content = f"{drpg_name}: {drpg_ocid}\n\n" + log.read_text(encoding="utf-8")
        topic_region_code = topic_ocid.split('.')[3]
        region = normalize_region(topic_region_code)

        if not region:
            logger.error("Unable to determine valid region for the topic.")
            return False

        client = create_oci_client(oci.ons.NotificationDataPlaneClient, auth, region)

        subject = f"FSDR Precheck Results for {drpg_name} - {drpg_ocid}"

        client.publish_message(
            topic_id=topic_ocid,
            message_details=oci.ons.models.MessageDetails(
                body=content,
                title=subject
            )
        )

        logger.notification_sent = True
        return True

    except Exception as e:
        logger.error(f"Failed to send notification: {str(e)}", exc_info=True)
        return False


# === Main Logic === #
def run_prechecks(drpg_ocid: str, topic_ocid: str, base_dir: Path,
                  auth_type="instance_principal", config_file="~/.oci/config",
                  profile="DEFAULT"):
    logger, notification_log = setup_logger(drpg_ocid, base_dir)
    logger.notification_sent = False
    completed = False
    try:
        _run_prechecks(drpg_ocid, topic_ocid, logger, notification_log,
                       auth_type, config_file, profile)
        completed = True
    except KeyboardInterrupt:
        logger.warning("Execution interrupted by user")
        raise SystemExit(130)
    except Exception:
        logger.exception("Precheck execution aborted unexpectedly")
        raise SystemExit(1)
    finally:
        for handler in logger.handlers[:]:
            logger.removeHandler(handler)
            handler.close()
        # Preserve failed or unsent notification logs for investigation.
        if logger.notification_sent or (completed and not topic_ocid):
            try:
                notification_log.unlink(missing_ok=True)
            except OSError as exc:
                print(f"WARNING: Cannot remove {notification_log}: {exc}", file=sys.stderr)


def _run_prechecks(drpg_ocid, topic_ocid, logger, notification_log,
                       auth_type, config_file, profile):
    logger.info("Starting FSDR prechecks")
    logger.info("Authentication method: %s", auth_type)
    if auth_type in ("api_key", "security_token"):
        logger.info("OCI config: %s; profile: %s", Path(config_file).expanduser(), profile)
    logger.info("Initializing OCI authentication...")
    auth = get_authentication(auth_type, config_file, profile)
    logger.info("OCI authentication initialized; credentials will be verified by the first API request")

    if not is_valid_ocid(drpg_ocid, DRPG_OCID_PATTERN):
        logger.error(f"Invalid DRPG OCID format: {drpg_ocid}")
        if topic_ocid:
            send_notification(auth, "", drpg_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)

    if topic_ocid and not is_valid_ocid(topic_ocid, TOPIC_OCID_PATTERN):
        logger.error(f"Invalid Notification Topic OCID format: {topic_ocid}")
        sys.exit(1)

    region = normalize_region(drpg_ocid.split('.')[3])
    if not region:
        logger.error("Unable to determine region for DRPG.")
        if topic_ocid:
            send_notification(auth, "", drpg_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)

    logger.info("Creating FSDR client for region %s", region)
    dr_client = create_oci_client(oci.disaster_recovery.DisasterRecoveryClient, auth, region)
    logger.info("Retrieving DR protection group...")

    drpg = get_drpg_details(drpg_ocid, dr_client, logger)
    if not drpg:
        if topic_ocid:
            send_notification(auth, "", drpg_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)

    role = drpg.data.role
    peer_ocid = drpg.data.peer_id
    peer_region = drpg.data.peer_region

    if role == "UNCONFIGURED":
        logger.error("DRPG is unconfigured.")
        if topic_ocid:
            send_notification(auth, drpg.data.display_name, drpg_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)

    if role == "PRIMARY":
        logger.warning("DRPG is PRIMARY, switching to PEER.")
        region = normalize_region(peer_region)
        if not region:
            logger.error("Unknown peer region.")
            sys.exit(1)
        dr_client = create_oci_client(oci.disaster_recovery.DisasterRecoveryClient, auth, region)
        drpg = get_drpg_details(peer_ocid, dr_client, logger)
        if not drpg:
            logger.error("Failed to get peer DRPG details.")
            if topic_ocid:
                send_notification(auth, "", peer_ocid, topic_ocid, notification_log, logger)
            sys.exit(1)

    standby_ocid = drpg.data.id
    standby_name = drpg.data.display_name
    standby_state = drpg.data.lifecycle_state

    logger.info(f"Standby DRPG: {standby_name} ({standby_ocid}) is {standby_state}")

    if standby_state not in ("ACTIVE", "INACTIVE"):
        logger.error(f"Standby DRPG is {standby_state}.")
        if topic_ocid:
            send_notification(auth, standby_name, standby_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)

    dr_plans = list_active_dr_plans(standby_ocid, dr_client, logger)

    if dr_plans is None or len(dr_plans) == 0:
        logger.error(f"No Active DR plans found in {standby_name}.")
        if topic_ocid:
            send_notification(auth, standby_name, standby_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)
    
    if isinstance(dr_plans, str):
        if topic_ocid:
            send_notification(auth, standby_name, standby_ocid, topic_ocid, notification_log, logger)
        sys.exit(1)
    elif isinstance(dr_plans, list):
        for plan in dr_plans:
            plan_type = DrPlanType(plan.type)
            logger.info(f"Running precheck for {plan_type.value} plan: {plan.display_name}")

            if plan_type == DrPlanType.SWITCHOVER:
                options = oci.disaster_recovery.models.SwitchoverPrecheckExecutionOptionDetails()
            elif plan_type == DrPlanType.FAILOVER:
                options = oci.disaster_recovery.models.FailoverPrecheckExecutionOptionDetails()
            elif plan_type == DrPlanType.START_DRILL:
                options = oci.disaster_recovery.models.StartDrillPrecheckExecutionOptionDetails()
            elif plan_type == DrPlanType.STOP_DRILL:
                options = oci.disaster_recovery.models.StopDrillPrecheckExecutionOptionDetails()
            else:
                logger.error(f"Unknown plan type: {plan.type}")
                sys.exit(1)

            execution = dr_client.create_dr_plan_execution(
                oci.disaster_recovery.models.CreateDrPlanExecutionDetails(
                    plan_id=plan.id,
                    execution_options=options
                )
            )

            oci.wait_until(dr_client, dr_client.get_dr_plan_execution(execution.data.id), 'lifecycle_state', 'IN_PROGRESS')
            oci.wait_until(dr_client, get_drpg_details(standby_ocid, dr_client, logger), 'lifecycle_state', standby_state)
            final_status = dr_client.get_dr_plan_execution(execution.data.id)

            if final_status.data.lifecycle_state == "SUCCEEDED":
                logger.info(f"Precheck passed: {plan.display_name}")
            else:
                logger.error(f"Precheck failed: {plan.display_name}")

        if notification_log.exists() and notification_log.stat().st_size > 0 and topic_ocid:
            send_notification(auth, standby_name, standby_ocid, topic_ocid, notification_log, logger)


# === Entry Point === #
if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Run prechecks on all Active DR plans for a given OCI DRPG."
    )
    parser.add_argument("-id", "--drpg-ocid", required=True, help="DRPG OCID")
    parser.add_argument("-nf", "--ons-topic-ocid", help="Notification Topic OCID")
    parser.add_argument("--auth", choices=AUTH_TYPES, default="instance_principal",
                        help="OCI authentication method (default: instance_principal)")
    parser.add_argument("--config-file", default="~/.oci/config",
                        help="OCI config file for API key or security token authentication")
    parser.add_argument("--profile", default="DEFAULT",
                        help="OCI config profile (default: DEFAULT)")
    args = parser.parse_args()

    current_dir = Path(__file__).resolve().parent
    run_prechecks(args.drpg_ocid, args.ons_topic_ocid, current_dir,
                  args.auth, args.config_file, args.profile)
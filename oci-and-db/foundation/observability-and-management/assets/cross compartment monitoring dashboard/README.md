# XCOMPARTMENTDASHBOARD

Two OCI Log Analytics dashboards bring Monitoring metrics and database backup events from multiple compartments into one operational view.

## Audience

- **DBAs** can see when backups start and complete, find the last observed successful backup for a database, and investigate failed or canceled runs.
- **Cloud operations and SRE teams** can compare OCI metrics across compartments and spot gaps in metric delivery.
- **OCI administrators** can deploy the streams, connectors, rule, content, and scoped IAM policies.

## What problem does it solve?

A fleet split across compartments requires several console views to compare utilization and inspect backup activity. This project centralizes the records and preserves their source compartment, so operators can investigate from a shared dashboard and narrow their view when needed.

**Cross-compartment OCI Metrics** shows metric record volume, compute CPU and memory, database cluster filesystem utilization, VCN ingress drops, OKE etcd object counts, WebLogic JMS backlog, and Connector Hub source errors. **XcompartmentBackup** shows daily backup starts, completion outcomes, the latest observed successful backup for each database, recent events, failure and cancellation records, and completed backups by database and type.

![Redacted OCI metrics dashboard](files/metrics-dashboard-redacted.png)

![Redacted database backup dashboard](files/backup-dashboard-redacted.png)



## Architecture

![OCI service architecture for both pipelines](files/oci-architecture.svg)

The streams, connectors, log groups, and dashboards sit in a dedicated dashboard compartment. The Events rule lives in a parent that contains the database compartments. The rule covers that compartment and its children. Each stream has its own Log Analytics source and parser because metrics and CloudEvents use different JSON schemas.

## Requirements

- One OCI region with Log Analytics enabled. Use a Stream Pool reachable by the OCI Events action. For direct Events delivery, use a stream with a public service endpoint and restrict access through IAM.
- A parent compartment containing your database resources and a child such as `XCOMPARTMENTDASHBOARD` for the pipeline and dashboard resources.
- Database services that emit supported backup events. Enable telemetry on Base Database systems as required by Oracle. Recent records can only be visible after the rule and connector begin collecting them.


## IAM policy 

Have an IAM administrator grant the example group `monitoring_team` the permissions below. Replace the compartment placeholders with OCIDs. Use the dashboard compartment for the streams, connectors, log groups, and dashboards. Use the parent compartment for the backup Events rule. Repeat the metrics statement for each monitored compartment.

```text
Allow group monitoring_team to read compartments in tenancy
Allow group monitoring_team to read metrics in compartment id <metric_compartment_ocid>
Allow group monitoring_team to manage cloudevents-rules in compartment id <event_parent_compartment_ocid>
Allow group monitoring_team to manage stream-family in compartment id <dashboard_compartment_ocid>
Allow group monitoring_team to manage serviceconnectors in compartment id <dashboard_compartment_ocid>
Allow group monitoring_team to use loganalytics-features-family in tenancy
Allow group monitoring_team to use loganalytics-resources-family in compartment id <dashboard_compartment_ocid>
Allow group monitoring_team to manage management-dashboard-family in compartment id <dashboard_compartment_ocid>
Allow group monitoring_team to read log-content in compartment id <dashboard_compartment_ocid>
```

The example assumes Log Analytics and the compartments are already set up.

## Deploy

1. **Create two streams and two Log Analytics log groups.** In your deployment region, open **Navigation menu → Analytics & AI → Messaging → Streaming → Create stream**. Fill in the form for each stream.

   | Console field | Metrics stream | Backup events stream |
   | --- | --- | --- |
   | Stream name | `XCOMPARTMENTDASHBOARD-METRICS` | `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` |
   | Compartment | `XCOMPARTMENTDASHBOARD` | `XCOMPARTMENTDASHBOARD` |
   | Stream pool | Select a pool in the dashboard compartment | Select a pool in the dashboard compartment with a public endpoint for direct delivery from Events |
   | Retention (in hours) | `24` for a test deployment | `24` for a test deployment |
   | Number of partitions | `1` for a test deployment | `1` for a test deployment |

   Click **Create** for each stream. If you need a pool, use **Auto-Create a default stream pool** or **Create new stream pool** in the stream form. Adjust retention and partitions for production volume and recovery needs.

   Open **Navigation menu → Observability & Management → Log Analytics → Administration → Log Groups**. Set the compartment filter to `XCOMPARTMENTDASHBOARD` and click **Create Log Group** twice. Set **Name** to `XCOMPARTMENTDASHBOARD-METRICS` for the first group and `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` for the second. Leave the optional description and tags blank or supply your own. Verify that both streams show **Active** and both log groups appear in the dashboard compartment. 

2. **Import the Log Analytics sources and parsers.** Open **Navigation menu → Observability & Management → Log Analytics → Administration → Overview → Import Configuration Content** in your deployment region.

   | Dialog input | Value |
   | --- | --- |
   | Configuration file | [log-analytics-content.zip](files/exports/log-analytics-content.zip) |
   | Overwrite existing definitions | Leave cleared for a fresh import |

   Click **Import**. Under **Administration → Sources**, verify that `XCOMPARTMENTDASHBOARD Metrics Stream` and `events Streaming` are listed with their parsers. 
3. **Create the Monitoring-to-Streaming connector.** Open **Navigation menu → Analytics & AI → Messaging → Connector Hub → Create connector**. Create one connector for all monitored compartments.

   | Console field | Value |
   | --- | --- |
   | Connector name | `Monitoring-to-Metrics-Stream` |
   | Connector compartment | `XCOMPARTMENTDASHBOARD` |
   | Select source | **Monitoring** |
   | Metric compartment | Add `DEMO`, `DBASSISTANT`, `DEMO_EXA_CHARGEBACK`, `Flexcube`, and `ORDS` in the reference deployment. Click **+ Another compartment** for each additional compartment. |
   | Namespaces | Select the namespaces available in each compartment. Start with `oci_computeagent`, `oci_database_cluster`, `oci_vcn`, `oci_oke`, and `oci_service_connector_hub` where available. |
   | Connector task | Skip |
   | Target | **Streaming** |
   | Target compartment | `XCOMPARTMENTDASHBOARD` |
   | Stream | `XCOMPARTMENTDASHBOARD-METRICS` |

   The Monitoring source supports five compartments and up to 50 namespace entries in total. OCI collects all metrics in each selected namespace. Have the IAM administrator apply the default policies offered in the wizard, click **Create**, and verify that the connector shows **Active**.
4. **Create the backup Events rule.** Open **Navigation menu → Observability & Management → Events Service → Rules**. Select the parent compartment containing your database compartments, such as `DEMO`, then click **Create Rule**.

   | Console field | Value |
   | --- | --- |
   | Display name | `XCOMPARTMENTDASHBOARD-DatabaseBackupEvents` |
   | Description | `Send database backup lifecycle events to the backup events stream` |
   | Condition | **Event Type** |
   | Service name and event type | For each Oracle Database service you monitor, select the available **Begin** and **End** events for manual and automatic backups, backup updates or deletion, and restores. Include Autonomous Database and Autonomous Container Database events where applicable. Use **Add Condition** to add another service. |
   | Action type | **Streaming** |
   | Action compartment | `XCOMPARTMENTDASHBOARD` |
   | Stream | `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` |

   Use **Validate rule** with a backup event example, click **Create Rule**, and verify that the rule and its Streaming action are enabled.

5. **Create two connectors in Connector Hub.** In the OCI Console, select the region where you created the streams. Open **Navigation menu → Analytics & AI → Messaging → Connector Hub**. On the **Connectors** page, select the `XCOMPARTMENTDASHBOARD` compartment and click **Create connector**. Complete the form once for metrics and once for backup events.

   | Console field | Metrics connector | Backup events connector |
   | --- | --- | --- |
   | Connector name | `Metrics-to-Log-Analytics` | `Backup-Events-to-Log-Analytics` |
   | Connector compartment | `XCOMPARTMENTDASHBOARD` | `XCOMPARTMENTDASHBOARD` |
   | Select source | **Streaming** | **Streaming** |
   | Source compartment | `XCOMPARTMENTDASHBOARD` | `XCOMPARTMENTDASHBOARD` |
   | Stream pool | Pool containing the metrics stream | Pool containing the backup events stream |
   | Stream | `XCOMPARTMENTDASHBOARD-METRICS` | `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` |
   | Read position | **Trim Horizon** | **Trim Horizon** |
   | Connector task | Skip | Skip |
   | Target | **Logging Analytics** | **Logging Analytics** |
   | Target compartment | `XCOMPARTMENTDASHBOARD` | `XCOMPARTMENTDASHBOARD` |
   | Log group | `XCOMPARTMENTDASHBOARD-METRICS` | `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` |
   | Log source identifier | `XCOMPARTMENTDASHBOARD Metrics Stream` | `events Streaming` |

   **Trim Horizon** starts at the oldest retained message. Choose **Latest** if you only want new messages. To capture connector run logs, enable **Run Log** and select an OCI Logging log group for those logs.

   When the wizard offers **Create policy** for source or target access, have the IAM administrator accept the defaults. Finish creating each connector and confirm that both show **Active**.
6. **Import the dashboards.** In the source OCI environment, go to **Navigation menu → Observability & Management → Log Analytics → Dashboards**. Use **Actions → Export** beside each dashboard to download its native JSON. Open the same Console path in the destination region and click **Import dashboards**.

   | Dialog input | Value |
   | --- | --- |
   | JSON file | Select the native export for **Cross-compartment OCI Metrics** or **XcompartmentBackup**. Repeat for the other file. |
   | Compartment option | **Specify a compartment** |
   | Destination compartment | `XCOMPARTMENTDASHBOARD` |

   Click **Import**. Open both dashboards in the destination compartment and confirm their widgets and filters appear.

   The repository includes two review copies with hashed OCIDs and example environment labels. Use native OCI exports for direct import.

   - [Cross-compartment OCI Metrics](files/exports/cross-compartment-oci-metrics.json)
   - [XcompartmentBackup](files/exports/xcompartment-backup.json)

7. **Verify ingestion in Log Explorer.** Open **Navigation menu → Observability & Management → Log Analytics → Log Explorer**. Set the scope to the `XCOMPARTMENTDASHBOARD` log group compartment and choose a time range that covers recent metric collection and a known database backup.

   | Query filter | Metrics | Backup events |
   | --- | --- | --- |
   | **Log Group** | `XCOMPARTMENTDASHBOARD-METRICS` | `XCOMPARTMENTDASHBOARD-BACKUP-EVENTS` |
   | **Log Source** | `XCOMPARTMENTDASHBOARD Metrics Stream` | `events Streaming` |

   Run each search. Confirm that metrics appear from the selected source compartments. For backups, open a completion record and confirm the event type, database, and status. If results are missing, check the **Run Log** for the relevant connector if logging was enabled.

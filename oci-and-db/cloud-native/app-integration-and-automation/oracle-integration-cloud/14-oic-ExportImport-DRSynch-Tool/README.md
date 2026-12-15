# OIC Transfer Console

A secure, dependency-light web application for moving Oracle Integration Cloud integrations (`.iar`) and OIC 3 projects (`.car`) between two instances. All OIC communication is performed by the Node.js backend; credentials, access tokens, and artifact archives are never written to browser storage or returned to the browser.

## Disclaimer

The OIC Transfer Console is an optional utility for synchronizing artifacts between primary and disaster recovery instances and is provided as is. It carries no Oracle certification as a Customer Managed Disaster Recovery (DR) solution.

## Features

- Connect two OIC instances with basic authentication, an existing bearer access token, or OAuth 2.0 client credentials.
- Validate credentials server-side before retaining a connection.
- Browse, search, filter, select, and refresh integrations, projects, and connections on either instance.
- Inspect project integrations and connections, and activate/deactivate integrations on either instance.
- Check the runtime/configuration state of top-level OIC connections and project-scoped connections from the UI.
- Save synchronization jobs with encrypted credentials, manual/hourly/daily/weekly schedules with selectable timezones, pause/resume controls, and durable run history.
- Synchronize primary to DR with a server-owned preview, full artifact refresh, active-artifact checks, and per-artifact audit results.
- Transfer in both directions using OIC's export/archive and import/archive REST APIs.
- Permanently delete selected integrations or projects from either connected instance with explicit confirmation and per-artifact results.
- Detect exact identifier/version conflicts and choose overwrite, skip, or cancel.
- Track export/import progress and per-artifact results.
- Persist a credential-free JSON Lines audit trail and show transfer history in the UI.
- Responsive interface with keyboard navigation, visible focus, semantic controls, dialogs, live status regions, and reduced-motion support.
- No runtime npm dependencies; Node 18.17 or newer is sufficient.

## Illustrated tutorial

This walkthrough covers the application's user-facing features. Screenshots show the actual interface with **fictional sample data and simulated API responses**, not a live OIC environment. Instance names, inventories, and successful results are illustrative. No real credentials or OIC artifacts were used to produce them.

Start with [Local setup](#local-setup), then follow these workflows:

1. [Connect your instances](#1-connect-your-instances)
2. [Browse, search, filter, and select](#2-browse-search-filter-and-select)
3. [Inspect project contents](#3-inspect-project-contents)
4. [Check connections and manage activation](#4-check-connections-and-manage-activation)
5. [Transfer in either direction](#5-transfer-in-either-direction)
6. [Delete selected artifacts](#6-delete-selected-artifacts)
7. [Preview and run primary-to-DR synchronization](#7-preview-and-run-primary-to-dr-synchronization)
8. [Save a job and schedule future runs](#8-save-a-job-and-schedule-future-runs)
9. [Manage saved jobs and inspect run reports](#9-manage-saved-jobs-and-inspect-run-reports)
10. [Review activity and finish your session](#10-review-activity-and-finish-your-session)

### 1. Connect your instances

1. Open the application at `http://127.0.0.1:3000` after starting the server.
2. Click **Connect instance** in the **Source** panel.
3. Enter a **Display name** such as `Primary`, the **OIC instance URL**, and the **Service instance name** if your endpoint requires it. Use the base origin, without an API path, query string, or embedded credentials.
4. Choose an authentication method and fill in the corresponding fields:

   | Authentication | Required credentials |
   | --- | --- |
   | Username and password | Username and Password |
   | OAuth 2.0 client credentials | Token URL, Client ID, Client secret, and Scope |
   | Existing bearer access token | Access token |

5. Click **Validate & connect**. The server validates access before showing the connected inventory. If validation fails, correct the details shown in the dialog and try again.
6. Repeat in the **Target** panel. Both instances must be connected to transfer artifacts or preview synchronization; a single connected instance is sufficient for browsing and its own artifact actions.

![Connection dialog with username and password authentication](files/docs/screenshots/02-connect.png)

For recurring synchronization, use OAuth client credentials so the server can request new access tokens. Existing bearer tokens can expire. See [OAuth client credentials](#oauth-client-credentials) for token endpoint and allowlist configuration.

![OAuth client credentials fields](files/docs/screenshots/03-oauth.png)

Interactive credentials remain in the server's expiring session; saving a synchronization job separately persists encrypted credentials. Authentication fields are cleared after successful submission.

### 2. Browse, search, filter, and select

The left panel is **Source** and the right panel is **Target**. Each shows its connection name, URL, and inventory counts. The center buttons determine the transfer direction.

![Connected source and target inventories with transfer controls](files/docs/screenshots/01-workspace.png)

1. Select **Integrations**, **Projects**, or **Connections** in either panel. Rows show the artifact name, identifier/version, state, and available actions.
2. Type in **Search name or identifier** to narrow that panel's list. Search also matches integration codes and versions and ignores letter case.
3. Use **All statuses** to select an available status. Search and status filters apply together.
4. Select individual integration or project checkboxes. **Select all** toggles selection of the currently filtered rows; it does not select every hidden result.
5. Check the **selected** count before transferring or deleting. Selections can persist across tabs and filters, so hidden selected artifacts may still be included. Return to the relevant tab and clear unwanted checkboxes.
6. Click the **↻** button to reload the current artifact type, or **Refresh all** to reload all three inventories on every connected instance.

Connections can be inspected and tested, but cannot be selected for standalone transfer or deletion. Transfer buttons become available when both instances are connected and the sending panel has selected artifacts. An empty filtered list can mean that no artifacts match; clear the search and choose **All statuses** to see the full list.

### 3. Inspect project contents

1. Open **Projects** on either instance.
2. Click **View contents** beside a project.
3. Use the dialog's **Integrations** and **Connections** tabs to inspect its members, identifiers, versions, and states.
4. Use **Refresh** in the dialog to reload the active tab, then **Close** when finished.

![Project contents showing integrations and activation actions](files/docs/screenshots/04-project-integrations.png)

Project integrations expose **Activate** or **Deactivate** actions. Project connections expose **Check state** using that project's connection endpoint.

![Project contents showing project-scoped connection checks](files/docs/screenshots/05-project-connections.png)

Selecting a project in the main inventory transfers its complete archive. The contents dialog does not provide member selection for partial project transfers.

### 4. Check connections and manage activation

**Check a connection:** open **Connections** and click **Check state** beside the desired row. The button displays **Checking…** while the server calls OIC's connection test endpoint, then reloads the connection inventory. Use the same action in a project's **Connections** tab for a project-scoped connection. Failures appear in the application's error message area.

![Top-level connections with Check state controls](files/docs/screenshots/06-connections.png)

**Change integration state:** open **Integrations**, locate the integration on the intended instance, and click **Activate** or **Deactivate**. These actions are also available inside project contents. The button shows progress while the request runs; the inventory and activity history refresh afterward. These buttons submit the state change immediately, without a separate confirmation dialog.

Before activating an imported integration, configure its destination connections and credentials in OIC. Transfer and synchronization do not automatically activate integrations. Active DR integrations block synchronization replacement; arrange any required deactivation deliberately before creating a fresh preview.

### 5. Transfer in either direction

1. Connect both instances and select integrations or projects in the sending panel.
2. Click **To target →** to move Source selections to Target, or **← To source** to move Target selections to Source. Transfers export and import archives; they do not remove the sending artifacts.
3. If an identifier/version already exists at the destination, the **Resolve naming conflicts** dialog appears. Choose an action for each conflict:

   | Action | Effect |
   | --- | --- |
   | Overwrite | Replace the destination artifact. This is the initial selection for each conflict. |
   | Skip | Leave that destination artifact unchanged and continue processing the remaining selection. |
   | Cancel transfer | Close the dialog without starting this transfer. |

4. Click **Continue transfer** after reviewing every conflict. If there are no conflicts, the transfer starts directly after clicking the direction button.

![Per-artifact overwrite and skip choices](files/docs/screenshots/07-conflicts.png)

5. Watch the **Moving artifacts** dialog for export/import progress and individual result messages. A finished job can contain errors; review each result instead of relying only on the progress bar.
6. Click **Close** when processing finishes. The destination inventory and activity history refresh, and the sending selection is cleared. Validate the imported configuration in OIC before activation.

![Completed transfer with an individual artifact result](files/docs/screenshots/08-transfer-results.png)

Integration archives use `.iar`; project archives use `.car`. Project overwrite backs up the destination archive, deletes the project, then imports the replacement. It attempts restoration if import fails, but restoration can also fail. Replacing a project replaces all of its contents, including destination-only members. See [OIC REST operations](#oic-rest-operations) for API details.

### 6. Delete selected artifacts

1. Select integrations and/or projects in the instance you intend to clean up.
2. Click that panel's **Delete** button.
3. Review every artifact and the instance in the confirmation dialog: **instance A** means Source; **instance B** means Target.
4. To proceed, check **I understand these artifacts will be permanently deleted from this instance**, then click **Delete artifacts**. Choose **Cancel** to leave the artifacts in place.
5. Review the deletion results, close the completed progress dialog, and inspect the refreshed inventory and activity history.

![Permanent deletion confirmation listing the selected artifact](files/docs/screenshots/09-delete.png)

Deletion is permanent and does not provide undo. Oracle may reject active, locked, prebuilt, or dependency-protected artifacts. The job reports individual outcomes and continues after a failure. Deleting a project removes its contents; this differs from **Delete saved job**, which only removes a saved synchronization configuration and its history.

### 7. Preview and run primary-to-DR synchronization

1. Connect the primary instance as **Source** and the DR instance as **Target**. Synchronization always runs in this direction.
2. Scroll to **Synchronize primary → DR** and choose a **Scope**: **Projects and standalone integrations**, **Standalone integrations**, or **Projects**. This uses the entire selected scope, independently of inventory checkboxes and search filters.
3. Click **Preview synchronization** and review the instance URLs/service names and each proposed action:

   | Preview action | Meaning |
   | --- | --- |
   | CREATE | Import an artifact missing from DR. |
   | REPLACE | Refresh an existing artifact, even if its content may be identical. |
   | BLOCKED | An artifact cannot be replaced, for example because the DR integration is active. |
   | RETAIN | Keep a DR-only top-level artifact. |

![Synchronization preview with create, replace, blocked, and retain actions](files/docs/screenshots/10-sync-preview.png)

4. Check **I have reviewed the destination and replacement actions**, then click **Synchronize to DR**. Alternatively, choose **Cancel** or save the job as described below. The start button is disabled if there are no create/replace actions.
5. Review progress and each result. Blocked or failed artifacts require attention even if other artifacts succeed. If available after a polling interruption, **View synchronization progress** reopens the current job's progress.
6. Correct failures and create a fresh preview for a retry. Previews expire after 10 minutes and are consumed when started.

This is a full archive refresh, not a content comparison or complete environment clone. When projects are included, their integrations are excluded from standalone processing. DR-only top-level artifacts remain, but DR-only members inside a replaced project do not. Configure connections, credentials, certificates, schedules, and other environment settings separately. See [Primary-to-DR synchronization](#primary-to-dr-synchronization) for replacement checks and operational limits.

### 8. Save a job and schedule future runs

1. Generate a synchronization preview and acknowledge its destination and replacement actions.
2. Expand **Save this synchronization job** and enter a **Job name**.
3. Choose a frequency and timezone:

   | Frequency | When it runs |
   | --- | --- |
   | Manual only | Only when you click **Run now**. |
   | Hourly (on the hour) | At the start of each local hour in the selected timezone. |
   | Daily | At the selected **Local time** each day. |
   | Weekly | On the selected **Local day**, at the selected **Local time**. |

4. Check **Save connection credentials and authorize future runs with these replacement rules**.
5. Click **Save job and schedule**. Saving does not start an immediate run; use **Run now** if desired.

![Expanded save-job form with a daily schedule and credential consent](files/docs/screenshots/11-save-schedule.png)

Each future run reads a fresh inventory and includes newly added artifacts within the saved scope. The application server must remain running, but the browser can be closed. Timezone and daylight-saving behavior, persistent storage, and encrypted credential requirements are described in [Saved synchronization jobs and schedules](#saved-synchronization-jobs-and-schedules).

### 9. Manage saved jobs and inspect run reports

Find **Saved synchronization jobs** beneath the synchronization controls. Each card shows its instance pair, scope, frequency, timezone, status, and next run when scheduled.

![Saved synchronization job with schedule editor and expanded run history](files/docs/screenshots/12-saved-jobs.png)

- **Run now** starts a fresh run using the saved connections and scope. It is unavailable while that job is already running.
- **Pause schedule** prevents future starts; it does not cancel a running import. **Resume schedule** enables a non-manual schedule again.
- **Edit schedule** opens the frequency, local time/day, and timezone controls. Click **Apply schedule** to save. Applying a non-manual schedule enables it; applying **Manual only** leaves it unscheduled.
- **Run history** expands the saved reports. Expand an individual run to see its timestamps, status, error if present, and per-artifact results. The latest 20 completed reports are retained.
- **Refresh jobs** reloads the cards. They also refresh periodically when you are not editing or inspecting their expanded details.
- **Delete saved job** asks for confirmation, then removes its saved credentials and history. OIC artifacts remain. Running jobs must finish first.

To change credentials, instance pairs, or scope, create a replacement job from a new preview and delete the old one. Saved jobs belong to this browser through a separate ownership cookie. Disconnecting an interactive instance does not stop them. Pause or delete schedules before clearing cookies; clearing cookies loses access without stopping future runs. If a server restart interrupts a run, its schedule is paused for review.

### 10. Review activity and finish your session

1. Scroll to **Activity history** and click **Show history**.
2. Review **Time**, **Artifact**, **Direction**, **Result**, and **Details** for transfers, deletions, and activation changes. Synchronization artifact operations also appear here.
3. Click **Refresh** to load recent entries or **Hide history** to collapse the table. The UI requests the latest 100 entries for the session; saved-job reports are available separately under **Run history**.
4. Click **Disconnect** in either instance panel to clear that interactive connection and its displayed inventory/selection. To switch instances, disconnect and connect again.

![Expanded activity history with transfer and activation results](files/docs/screenshots/13-history.png)

The backend also writes a credential-free JSON Lines audit trail at `AUDIT_LOG_PATH`. Saved job credentials and schedules have their own lifecycle, independent of interactive disconnection or session expiry.

For keyboard use, press Tab to reach **Skip to workspace**, then move through inputs, tabs, row actions, and dialog controls. Focus indicators and status messages help identify the current control and operation. The layout adapts to narrow screens and respects reduced-motion preferences.

### Troubleshooting common workflows

| What you see | What to do |
| --- | --- |
| Connection validation fails | Check the base URL, service instance name, credentials, OIC permissions, and server host allowlists. For OAuth, verify token URL and scope. |
| A transfer button is disabled | Connect both panels and select at least one integration or project in the sending panel. Connections are not transferable. |
| An inventory is empty | Clear search/status filters and refresh. Review any API error; a projects API error may require using standalone integration scope on that instance. |
| Activation or a connection check fails | Read the error message and correct the artifact's configuration, credentials, or permissions in OIC, then retry. |
| A synchronization preview expired or became stale | Refresh the inventories and create a new preview before starting. Avoid concurrent deployment changes. |
| A transfer, deletion, or synchronization finishes with errors | Inspect individual results and activity/run history. Correct the affected artifacts before retrying. |
| A saved run fails after previously succeeding | Inspect **Run history**, check credentials/token expiry and destination state, and create a replacement job if credentials need changing. |
| A scheduled run does not start | Check that the schedule is enabled, the displayed timezone/next run is correct, and the server is running. Review interrupted runs after a restart. |


## Local setup

1. Copy the environment template and edit it:

   ```sh
   cp .env.example .env
   ```

   This application deliberately does not load `.env` itself. Export the values through your shell, process supervisor, or secrets platform. For a local shell:

   ```sh
   set -a
   . ./.env
   set +a
   ```

2. Start the server:

   ```sh
   npm start
   ```

3. Open `http://127.0.0.1:3000` and connect both instances. Use the OIC base origin only, for example `https://design.integration.region.ocp.oraclecloud.com`; do not include an API path.

The service instance name is required by some OIC 3 tenancy endpoints and optional on others. It is appended as the `integrationInstance` query parameter when supplied.

Instance-specific OIC URLs can redirect Developer API calls to a regional `design.integration...` endpoint. The backend follows only HTTPS redirects within the same Oracle OIC regional service suffix (or to an explicitly allowlisted host), adopts Oracle's canonical `integrationInstance` value, and caches the resolved endpoint for the session. Unrelated or path-changing redirects are rejected.

## Primary-to-DR synchronization

1. Connect the primary OIC instance as **Source** and the disaster recovery instance as **Target**.
2. Open **DR synchronization** and choose projects, standalone integrations, or both. Use standalone integrations for instances without the projects API.
3. Click **Preview synchronization**. Review the displayed instance URLs/service names and create, replace, blocked, and retain actions.
4. Acknowledge the replacement actions and click **Synchronize to DR**. Progress shows individual outcomes and error messages; completed artifact operations also appear in activity history.
5. Validate DR endpoints, credentials, connections, certificates, and other environment configuration before activating integrations or enabling schedules.

This is an on-demand full refresh of the selected scope: missing identifiers/versions are imported and existing ones are replaced, including artifacts that may already be identical. Cross-instance timestamps are not used as evidence that archive contents match. Projects are synchronized as complete archives; their integrations are excluded from standalone processing when projects are included. DR-only top-level artifacts are retained. **Replacing a project replaces its entire contents, including DR-only artifacts inside that project.** The existing project replacement implementation exports a destination backup before deletion and attempts restoration if import fails; restoration can fail and require administrator intervention.

Active DR integrations, including active members of projects, block replacement and appear as failures if other eligible artifacts are synchronized. The workflow does not automatically deactivate or activate integrations. It does not clone the whole OIC environment: standalone connections, security credentials, certificates, schedules, runtime data, and instance configuration require separate setup. Archive dependencies remain subject to Oracle import behavior and permissions. See Oracle's [integration replacement API](https://docs.oracle.com/en/cloud/paas/application-integration/rest-api/op-ic-api-integration-v1-integrations-archive-put.html) and [project import API](https://docs.oracle.com/en/cloud/paas/application-integration/rest-api/op-ic-api-integration-v1-projects-archive-post.html).

Previews expire after 10 minutes and belong to the current session. Starting consumes the preview and checks that the same connections are still selected. The job rechecks inventory metadata before imports and checks destination metadata and activation state again before replacement. These checks are not atomic OIC transactions or content checksums; avoid concurrent edits, transfers, or deployments during synchronization. A failed artifact does not stop later artifacts, and a retry requires a new preview. Synchronization jobs to the same resolved destination cannot overlap within this server process. Ad hoc jobs and previews are held in memory. To retain a configuration or run it automatically, save it as described below.

Synchronization API (uses the existing session cookie and JSON/CSRF protections):

| Method | Endpoint | Body / result |
| --- | --- | --- |
| POST | `/api/synchronizations/preview` | `{ "scope": "all" }` (`all`, `integration`, or `project`); returns plan ID and actions without imports. |
| POST | `/api/synchronizations` | `{ "planId": "..." }`; starts the reviewed source-to-target plan and returns a job ID. |
| GET | `/api/synchronizations/:id` | Session-scoped job status, progress, individual results, and any job-level error. |

## Saved synchronization jobs and schedules

From **Preview synchronization**, review the destination and replacement rules, then expand **Save this synchronization job**. Enter a name, choose **Manual only**, **Hourly**, **Daily**, or **Weekly**, select a timezone, and acknowledge credential storage and future runs. Click **Save job and schedule**. Saving does not immediately run the job; use **Run now** to start it immediately.

Hourly jobs run at the start of each local hour in the selected timezone, including fractional UTC offsets. Daily and weekly jobs use the selected local time and weekday. Timezones use IANA identifiers such as `America/New_York`, `Europe/London`, or `Asia/Kolkata`; existing jobs default to `UTC`. During daylight-saving changes, nonexistent daily/weekly times are skipped, and repeated times run once at their first occurrence. Hourly schedules include both occurrences of a repeated hour. Upcoming runs and run start/finish times show the timezone and UTC offset. Each run retains the timezone in effect when it started, even if the schedule is later edited. Legacy run reports display UTC. The server checks due jobs every 15 seconds. The **Saved synchronization jobs** area shows the next run, allows schedule changes or pause/resume, and retains the latest 20 completed run reports with artifact results. Pausing prevents future starts; it does not cancel a running import. Deleting a saved job removes its stored credentials and history, not OIC artifacts; running jobs must finish before deletion.

Each run builds a fresh inventory and applies the saved scope and replacement policy, including artifacts created since the job was saved. The usual active-artifact protection and destination lock apply. Empty scopes produce a successful no-op report. Failed runs are recorded and the next scheduled run remains scheduled. Existing bearer tokens can expire: use OAuth client credentials for recurring work. To replace saved credentials or change the instance pair/scope, connect the new credentials, preview and save a replacement job, and delete the old job.

Schedules run inside the application server, independently of an open browser or the connection session. Keep the server running and use a persistent volume for `SYNC_JOBS_PATH` and its key. When the server was offline, one overdue run is started on recovery; missed intervals are not replayed as a backlog. A run that was in progress at server shutdown is marked **interrupted** on startup and its schedule is paused for review. Graceful shutdown waits for running scheduled work to finish. Run one application process per job store; file storage and destination locks do not coordinate multiple replicas.

Saved-job ownership uses a separate random HttpOnly, SameSite cookie, renewed for one year, so jobs remain accessible after session expiry and server restart in the same browser. This app does not have account login: saved jobs are not shared between browsers. Clearing that cookie loses browser access to existing jobs but does not stop their schedules; pause/delete jobs before clearing it. Keep the app behind your existing access-control layer.

Credentials are encrypted with AES-256-GCM before writing to the job store. By default, startup generates a private 32-byte key at `SYNC_JOBS_PATH.key`; both files use owner-only permissions. Alternatively supply `SYNC_ENCRYPTION_KEY` as 64 hexadecimal characters through your secret manager. Retain the same key across restarts and back up the store and key securely. Losing or changing the key prevents loading existing jobs. A key stored beside the data does not protect against an attacker who can read both files. Cached OAuth access tokens and in-flight token requests are not saved.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/sync-schedules` | List this browser's saved jobs and latest run reports. |
| POST | `/api/sync-schedules` | Save `{ planId, name, schedule: { frequency, time, day, timeZone }, acknowledged: true }` from a valid preview. `time` is `HH:MM` in `timeZone` (defaults to `UTC`); `day` is 0–6 (Sunday–Saturday). |
| PATCH | `/api/sync-schedules/:id` | Update `{ schedule, enabled }`; fields are optional. |
| POST | `/api/sync-schedules/:id/run` | Run now using stored connections. |
| DELETE | `/api/sync-schedules/:id` | Delete an idle saved job and its history. |

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Server bind address. |
| `PORT` | `3000` | Server port. |
| `NODE_ENV` | `development` | Set to `production` for secure cookies, HSTS, HTTPS-only OIC origins, and required allowlisting. |
| `OIC_ALLOWED_HOSTS` | empty | Comma-separated exact OIC hostnames. Required in production and strongly recommended everywhere. |
| `OAUTH_ALLOWED_HOSTS` | empty | Comma-separated exact identity/token endpoint hostnames. Required in production when client-credentials authentication is used. |
| `SESSION_TTL_MINUTES` | `60` | Sliding lifetime for in-memory credentials. Maximum 24 hours. |
| `MAX_ARCHIVE_MB` | `250` | Maximum artifact archive size accepted from OIC. |
| `SYNC_JOBS_PATH` | `./data/sync-jobs.json` | Persistent saved synchronization store; mount its directory on durable storage. |
| `SYNC_ENCRYPTION_KEY` | generated key file | Optional 64-character hexadecimal encryption key; must remain stable. |
| `AUDIT_LOG_PATH` | `./data/audit.jsonl` | Credential-free audit log location. |

## OIC REST operations

The centralized adapter in `src/oic-client.js` uses these Oracle APIs:

| Operation | Integration | Project |
| --- | --- | --- |
| List | `GET /ic/api/integration/v1/integrations` | `GET /ic/api/integration/v1/projects` |
| Export | `GET /ic/api/integration/v1/integrations/{id}/archive` | `POST /ic/api/integration/v1/projects/{id}/archive` |
| Import new | `POST /ic/api/integration/v1/integrations/archive` | `POST /ic/api/integration/v1/projects/archive` |
| Overwrite | `PUT /ic/api/integration/v1/integrations/archive` | Backup, `DELETE /projects/{id}`, then import; restore backup if import fails |
| Delete | `DELETE /ic/api/integration/v1/integrations/{id}` | `DELETE /ic/api/integration/v1/projects/{id}` |

Integration IDs are the OIC composite `CODE|VERSION`. Project overwrite requires delete/import because Oracle does not provide a project archive replace endpoint. A project that contains active or locked integrations cannot be deleted; OIC will reject that operation and the UI will report the failure.

Direct deletion is deliberately separate from transfer. The user must select artifacts, open the delete confirmation, review the exact identifiers, and acknowledge that deletion is permanent. The backend then deletes artifacts sequentially, records each result in the audit log, and continues after individual failures. Oracle may reject active, locked, prebuilt, or dependency-protected artifacts; the original OIC response status is surfaced as a sanitized failure.

Oracle references: [integration endpoints](https://docs.oracle.com/en/cloud/paas/application-integration/rest-api/api-integrations-integrations.html), [project endpoints](https://docs.oracle.com/en/cloud/paas/application-integration/rest-api/api-integrations-projects.html), and [project export](https://docs.oracle.com/en/cloud/paas/application-integration/rest-api/op-ic-api-integration-v1-projects-id-archive-post.html).

Connection state checks use Oracle's `POST /ic/api/integration/v1/connections/{id}/test` and `POST /ic/api/integration/v1/projects/{projectId}/connections/{id}/test` Developer API endpoints.

### OAuth client credentials

Choose **OAuth 2.0 client credentials** in the connection dialog and provide:

- Token URL, typically `https://<identity-domain-host>/oauth2/v1/token`
- Client ID
- Client secret
- The scope configured for the OIC confidential application

The backend sends a form-encoded token request with `grant_type=client_credentials` and `scope`, authenticating the client through an HTTP Basic header. It caches the returned access token in memory for the connection session or scheduled run and requests a replacement 30 seconds before expiry. Client-credentials grants do not use refresh tokens.

In production, add the token endpoint's exact hostname to `OAUTH_ALLOWED_HOSTS`. For example:

```env
OIC_ALLOWED_HOSTS=design-integration-region.ocp.oraclecloud.com
OAUTH_ALLOWED_HOSTS=my-domain.identity.oraclecloud.com
```

See Oracle's [client-credentials instructions for OIC Developer APIs](https://docs.oracle.com/en/cloud/paas/application-integration/integrations-user/call-developer-apis-client-credentials.html).

## Security considerations

- Terminate TLS at a trusted reverse proxy in production. The app sets `Secure`, `HttpOnly`, and `SameSite=Strict` session cookies in production, plus HSTS and a restrictive Content Security Policy.
- Set `OIC_ALLOWED_HOSTS` to the exact source and destination hostnames. URL validation rejects embedded credentials, paths, query strings, loopback/private IP literals, and non-HTTPS remote origins. Enforce the same allowlist with network egress policy to mitigate DNS rebinding.
- Interactive connection credentials stay in expiring server sessions. Saving a synchronization job explicitly persists its credentials encrypted; cached OAuth tokens remain in memory. Credentials are not logged, included in API responses, or written to browser storage. Form fields are cleared after submission.
- Use least-privilege OIC service identities and short-lived OAuth access tokens where possible. The identity needs list/export access on the source and list/import (plus delete for project overwrite) on the destination.
- Audit records contain timestamp, action, artifact identifier/type, direction, hostnames, result, and sanitized result text. They contain no authorization headers or archive contents. Protect and rotate the audit file at the operating-system level.
- For horizontal scaling, replace `SessionStore` and the in-memory job map with shared encrypted stores and route job workers through a durable queue. The modules are injected into the HTTP app to support that replacement. Never put plaintext credentials in a shared cache.
- Archives stay in backend memory and are capped by `MAX_ARCHIVE_MB`. Capacity-plan concurrent transfers accordingly.

## Tests and checks

Run the full test suite:

```sh
npm test
```

Run syntax checks:

```sh
npm run check
```

Tests cover connection/URL validation, OAuth token exchange/caching/redaction, safe public connection shapes, paginated listing, authentication/API errors, archive operations, deletion endpoints/jobs/failures, conflict detection, overwrite/skip behavior, successful export/import, and terminal failure reporting.

## Production deployment

Run one process behind an HTTPS reverse proxy and mount a restricted writable directory for `AUDIT_LOG_PATH`. The process should run as a non-root user and outbound traffic should be limited to the configured OIC hosts. Example container files are included:

```sh
docker build -t oic-transfer-console .
docker run --read-only --tmpfs /tmp -v "$PWD/data:/app/data" --env-file .env -p 3000:3000 oic-transfer-console
```

Transfer and synchronization do not automatically activate imported integrations or modify their connection properties. You can explicitly activate or deactivate integrations with the row actions in the UI. Review and configure imported artifacts in the destination OIC instance before activation.

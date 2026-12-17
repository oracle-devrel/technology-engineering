# Deploy `oic-transfer-console` on OCI

This guide deploys the app on **Oracle Cloud Infrastructure Compute** using:

- An **Ubuntu VM**
- **Docker** for the Node.js container
- **Nginx** for HTTPS termination and reverse proxying
- A host-mounted writable directory for the app's audit and server logs

This is the most direct OCI deployment model for the current codebase because the application:

- already includes a production `Dockerfile`
- expects TLS termination at a trusted reverse proxy
- requires a writable path for `AUDIT_LOG_PATH` and `LOG_PATH`
- runs well as a single long-lived process

## 1. Understand what this app needs

Before deploying, align the infrastructure with the application's runtime behavior:

- The app listens on port `3000` inside the container.
- In production, `NODE_ENV=production` requires `OIC_ALLOWED_HOSTS` to be set.
- If OAuth client-credentials authentication will be used, set `OAUTH_ALLOWED_HOSTS` too.
- The app writes audit and server logs to disk.
- The app should sit behind HTTPS.
- Outbound access from OCI must be allowed to:
  - the source OIC hostname
  - the destination OIC hostname
  - the Oracle Identity hostname if OAuth token exchange is used

## 2. Prepare deployment values

Collect these values before starting:

- OCI region
- compartment
- VM name
- public DNS name for the app, for example `oic-console.example.com`
- source OIC hostname, for example `source-design.integration.us-ashburn-1.ocp.oraclecloud.com`
- destination OIC hostname, for example `target-design.integration.us-phoenix-1.ocp.oraclecloud.com`
- Oracle Identity hostname if needed, for example `mydomain.identity.oraclecloud.com`

Decide on the final environment values. Example:

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=3000
SESSION_TTL_MINUTES=60
MAX_ARCHIVE_MB=250
AUDIT_LOG_PATH=/app/data/audit.jsonl
LOG_PATH=/app/data/server.log.jsonl
OIC_ALLOWED_HOSTS=source-design.integration.us-ashburn-1.ocp.oraclecloud.com,target-design.integration.us-phoenix-1.ocp.oraclecloud.com
OAUTH_ALLOWED_HOSTS=mydomain.identity.oraclecloud.com
```

## 3. Create the OCI network

In the OCI Console:

1. Open `Networking` -> `Virtual cloud networks`.
2. Create a VCN, or use an existing one.
3. Create or confirm:
   - one public subnet for the VM
   - an Internet Gateway
   - route rules allowing outbound internet access
4. Configure the subnet security rules or network security group to allow:
   - inbound TCP `22` from your admin IP
   - inbound TCP `80` from `0.0.0.0/0`
   - inbound TCP `443` from `0.0.0.0/0`
5. Do **not** expose container port `3000` publicly. Nginx will handle inbound traffic.

## 4. Create the Compute instance

In the OCI Console:

1. Open `Compute` -> `Instances` -> `Create instance`.
2. Choose:
   - a name such as `oic-transfer-console-prod`
   - your compartment
   - the public subnet
   - an Ubuntu image such as `Ubuntu 22.04`
3. Pick a shape appropriate for a small internal tool. A common starting point is:
   - `VM.Standard.E4.Flex`
   - `1 OCPU`
   - `8 GB` memory
4. Add your SSH public key.
5. Ensure the instance receives a public IP.
6. Create the instance.

After creation, note the public IP address.

## 5. Point DNS to the instance

Create an `A` record for your hostname, for example:

- `oic-console.example.com` -> `<instance-public-ip>`

Wait until DNS resolves correctly before requesting the TLS certificate.

## 6. Connect to the VM

From your workstation:

```bash
ssh ubuntu@<instance-public-ip>
```

Replace `ubuntu` with the default user for the image if different.

## 7. Install Docker and Nginx

On the OCI VM:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg nginx
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
newgrp docker
```

Verify:

```bash
docker --version
nginx -v
```

## 8. Copy the application to the server

Use one of these approaches:

### Option A: Copy the current project directory

From your local machine:

```bash
scp -r /path/to/oicutil ubuntu@<instance-public-ip>:/home/ubuntu/oicutil
```

### Option B: Pull from your Git repository

On the server:

```bash
git clone <your-repo-url> /home/ubuntu/oicutil
```

This guide assumes the project ends up at:

```bash
/home/ubuntu/oicutil
```

## 9. Create the persistent data directory

The app writes:

- `/app/data/audit.jsonl`
- `/app/data/server.log.jsonl`

Create a host directory to persist those files:

```bash
sudo mkdir -p /srv/oic-transfer-console/data
sudo chown -R ubuntu:ubuntu /srv/oic-transfer-console
chmod 700 /srv/oic-transfer-console/data
```

## 10. Create the production environment file

Create `/srv/oic-transfer-console/.env`:

```bash
cat > /srv/oic-transfer-console/.env <<'EOF'
NODE_ENV=production
HOST=0.0.0.0
PORT=3000
SESSION_TTL_MINUTES=60
MAX_ARCHIVE_MB=250
AUDIT_LOG_PATH=/app/data/audit.jsonl
LOG_PATH=/app/data/server.log.jsonl
OIC_ALLOWED_HOSTS=source-design.integration.us-ashburn-1.ocp.oraclecloud.com,target-design.integration.us-phoenix-1.ocp.oraclecloud.com
OAUTH_ALLOWED_HOSTS=mydomain.identity.oraclecloud.com
EOF
```

Adjust the values to match your OIC environments.

If you do not use OAuth client credentials, `OAUTH_ALLOWED_HOSTS` can be left empty:

```env
OAUTH_ALLOWED_HOSTS=
```

Secure the file:

```bash
chmod 600 /srv/oic-transfer-console/.env
```

## 11. Build the Docker image

From the project directory on the VM:

```bash
cd /home/ubuntu/oicutil
docker build -t oic-transfer-console:prod .
```

The included `Dockerfile` already:

- uses Node 20
- runs as the non-root `node` user
- exposes port `3000`
- defaults to `NODE_ENV=production`

## 12. Run the container manually first

Start the app before wiring in automatic restart:

```bash
docker run -d \
  --name oic-transfer-console \
  --restart unless-stopped \
  --read-only \
  --tmpfs /tmp \
  --env-file /srv/oic-transfer-console/.env \
  -v /srv/oic-transfer-console/data:/app/data \
  -p 127.0.0.1:3000:3000 \
  oic-transfer-console:prod
```

Why this shape matters:

- `--read-only` matches the app's secure deployment model
- `/tmp` remains writable for temporary runtime needs
- `/app/data` stays writable for audit and server logs
- binding to `127.0.0.1` keeps the app reachable only through Nginx

Verify the container:

```bash
docker ps
docker logs --tail 100 oic-transfer-console
```

Expected startup output should include the app listening on port `3000`.

## 13. Configure Nginx as a reverse proxy

Create `/etc/nginx/sites-available/oic-transfer-console`:

```nginx
server {
    listen 80;
    server_name oic-console.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/oic-transfer-console /etc/nginx/sites-enabled/oic-transfer-console
sudo nginx -t
sudo systemctl reload nginx
```

At this point, the app should be reachable over plain HTTP.

## 14. Add TLS with Let's Encrypt

Install Certbot:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
```

Request the certificate:

```bash
sudo certbot --nginx -d oic-console.example.com
```

Choose the redirect option when prompted so HTTP is redirected to HTTPS.

Verify renewal:

```bash
sudo systemctl status certbot.timer
sudo certbot renew --dry-run
```

## 15. Verify the application end to end

From your browser:

1. Open `https://oic-console.example.com`
2. Confirm the UI loads
3. Try connecting to one OIC instance
4. Confirm list operations succeed
5. Confirm audit and server log files are being created

On the VM:

```bash
ls -l /srv/oic-transfer-console/data
tail -n 20 /srv/oic-transfer-console/data/audit.jsonl
tail -n 20 /srv/oic-transfer-console/data/server.log.jsonl
```

## 16. Configure OCI instance firewalling carefully

After the application works:

1. Restrict inbound SSH to your office IP or bastion IP.
2. Keep only `80` and `443` open publicly.
3. If your organization uses OCI Network Security Groups, move the instance into a dedicated NSG.
4. If you use OCI security lists only, keep the rules minimal and documented.

For outbound traffic, allow access only to:

- the OIC hostnames in `OIC_ALLOWED_HOSTS`
- the Oracle Identity hostname in `OAUTH_ALLOWED_HOSTS` if applicable

The app already validates hostnames internally, but OCI egress controls should enforce the same boundary at the network level.

## 17. Set up update and rollback procedure

For future releases:

1. Copy or pull the updated source code to `/home/ubuntu/oicutil`
2. Build a new image tag
3. Stop and remove the old container
4. Start the new container with the same volume and env file

Example:

```bash
cd /home/ubuntu/oicutil
docker build -t oic-transfer-console:prod-2026-08-06 .
docker stop oic-transfer-console
docker rm oic-transfer-console
docker run -d \
  --name oic-transfer-console \
  --restart unless-stopped \
  --read-only \
  --tmpfs /tmp \
  --env-file /srv/oic-transfer-console/.env \
  -v /srv/oic-transfer-console/data:/app/data \
  -p 127.0.0.1:3000:3000 \
  oic-transfer-console:prod-2026-08-06
```

Keep the previous image until the new version is verified:

```bash
docker images
```

If you need to roll back, restart the old tag with the same command.

## 18. Optional: use OCI Container Registry for image storage

If you want OCI-native image storage instead of building only on the VM:

1. Create an OCI Container Registry repository.
2. Build the image locally or in CI.
3. Tag it for OCIR.
4. Push it to OCIR.
5. Pull it on the Compute instance before running the container.

Typical OCIR tag format:

```text
<region-key>.ocir.io/<tenancy-namespace>/<repo-name>:<tag>
```

This is useful if you later add:

- CI/CD
- multiple environments
- multiple instances
- a blue/green or staged rollout process

## 19. Recommended OCI hardening extras

For a production deployment, add these where possible:

- Use an OCI Bastion service instead of opening SSH broadly.
- Store deployment secrets in **OCI Vault** and inject them during deployment instead of keeping long-lived values in ad hoc files.
- Send host and container logs to **OCI Logging** if your operations model requires centralized retention.
- Snapshot or back up `/srv/oic-transfer-console/data` if audit retention matters.
- Use a reserved public IP if the endpoint should survive instance replacement.
- Consider an OCI Load Balancer in front of the VM if you need managed TLS, health checks, or future scaling.

## 20. Troubleshooting

### App fails immediately on startup

Check logs:

```bash
docker logs oic-transfer-console
```

Common causes:

- `OIC_ALLOWED_HOSTS` is missing while `NODE_ENV=production`
- invalid numeric environment values
- `/app/data` is not writable

### UI loads but OIC connections fail

Check:

- the hostname entered in the UI exactly matches an entry in `OIC_ALLOWED_HOSTS`
- the OIC endpoint is HTTPS
- the VM has outbound internet access
- the target OIC service is reachable from OCI

### OAuth token exchange fails

Check:

- the token endpoint hostname is included in `OAUTH_ALLOWED_HOSTS`
- client ID, client secret, and scope are correct
- the OCI VM can resolve and reach the identity host

### Nginx returns `502 Bad Gateway`

Check:

```bash
docker ps
docker logs oic-transfer-console
sudo tail -n 50 /var/log/nginx/error.log
```

Usually this means the container is not running or is not listening successfully on `127.0.0.1:3000`.

## 21. Minimal command summary

If you already know OCI well, this is the condensed flow:

1. Create OCI VCN, subnet, and security rules for `22`, `80`, `443`.
2. Launch Ubuntu Compute instance with public IP.
3. Install Docker and Nginx.
4. Copy this repo to the VM.
5. Create `/srv/oic-transfer-console/data`.
6. Create `/srv/oic-transfer-console/.env` with production values.
7. Run:

```bash
cd /home/ubuntu/oicutil
docker build -t oic-transfer-console:prod .
docker run -d \
  --name oic-transfer-console \
  --restart unless-stopped \
  --read-only \
  --tmpfs /tmp \
  --env-file /srv/oic-transfer-console/.env \
  -v /srv/oic-transfer-console/data:/app/data \
  -p 127.0.0.1:3000:3000 \
  oic-transfer-console:prod
```

8. Reverse proxy with Nginx.
9. Add TLS with Certbot.
10. Test the app against your OIC environments.

## 22. Notes specific to this repository

These deployment instructions are based on the current code:

- the app entrypoint is `src/server.js`
- the image listens on port `3000`
- production mode requires `OIC_ALLOWED_HOSTS`
- the app uses `/app/data` for persistent audit and server logging
- the included `Dockerfile` is already suitable for OCI Compute deployment

If you want, the next improvement after this document is to add:

- a `docker-compose.yml` for simpler service management
- a `systemd` unit to manage the container explicitly
- an OCI DevOps or GitHub Actions pipeline that builds and pushes to OCIR

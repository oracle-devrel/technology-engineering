# Local Tests

Use a Terraform CLI with mock-provider support. These tests do not create OCI
resources.

```sh
terraform -chdir=files init -backend=false
terraform -chdir=files test
terraform -chdir=files/infra init -backend=false
terraform -chdir=files/infra test
terraform -chdir=files/oke init -backend=false
terraform -chdir=files/oke test
```

In a Python test environment, install `tests/requirements.txt` to include the
Resource Manager form checks:

```sh
python3 -m pip install -r tests/requirements.txt
python3 -m unittest discover -s tests -v
```

To check the planned NSG attachments on fixed and autoscaled worker pools:

```sh
terraform -chdir=files test -json -verbose > /tmp/oke-rm-tests.jsonl
python3 scripts/verify-nsg-attachments.py /tmp/oke-rm-tests.jsonl
```

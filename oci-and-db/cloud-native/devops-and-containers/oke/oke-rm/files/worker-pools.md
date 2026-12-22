# Node Pools

## Graphical Mode

In **Node Pools**, select **graphical** and add a managed pool. **Create pool**
is unchecked for new entries. Check it to enable the pool.
Set the shape, node count, OCPUs, memory, and boot volume size (70 GB by default).
Choose an availability domain if you want to control placement.

Leave the name blank to generate one. Give pools explicit names if you might
reorder the list; moving unnamed entries can change their generated names.

## Advanced Mode

Select **advanced** to edit a JSON object keyed by pool name. The form comes
with four disabled examples: standard managed, managed with GVA, dedicated
system nodes, and virtual nodes. Enable and customize only the pools you need.
Use the [example JSON](worker-pools.example.json) as a starting point and the
[JSON Schema](worker-pools.schema.json) for editor completion.

- Check subnet and shape compatibility before enabling Generic VNIC Attachment
  (GVA) on a managed pool.
- The `taints` field is for virtual nodes. The managed system pool uses
  `oke/cloud-init/system.yml` to set its taint. For your own cloud-init, supply YAML,
  base64 content, or a relative file path bundled in the ZIP.
- To use an Ubuntu custom image, set `image_type` to `custom` and supply its
  `image_id`.

With Terraform, you can set `worker_pool_configuration = "advanced"` and supply
`worker_pools` in your `.tfvars` instead. Leave the JSON at its default or set
it to `{}`; do not customize both inputs.

Graphical and advanced settings are not merged. When switching modes, keep the
same pool names and review the plan for replacements or deletions.

# Globally Distributed AI Database Data Replication 

Oracle Globally Distributed AI Database relies on replication for availability. Oracle Globally Distributed AI Database provides various means of replication depending on user needs.

Replication provides high availability, disaster recovery, and additional scalability for reads. 

We introduce the concept of Unit of Replication. A unit of replication can be:
- a shard; 
- a portion of a shard;
- a group of shards.

GDSCTL command syntax is used to declaratively specify the replication topology.

The sort of Replication you can use for Oracle Globally Distributed AI Database to replicate your data:
- <b>Oracle Data Guard</b> 
- <b>Raft replication</b> 

The first option can also be referred as <b>Shard-Level Replication</b> as a Shard is a physical database in Globally Distributed AI Database.

Oracle Globally Distributed AI Database automatically deploys the specified replication topology to the procured systems and enables data replication.

## Oracle Data Guard - Shard-Level Replication

 Oracle Data Guard is tightly integrated with Oracle Globally Distributed AI Database to provide high availability and disaster recovery with strict data consistency and zero data loss.
One or more synchronized copies (standbys) of a shard (the primary) are maintained by Oracle Data Guard for high availability and data protection.

With Oracle Data Guard:
- Standbys can be deployed locally or remotely;
- When Active Data Guard is in place, read-only access is allowed.

You can use Real Application Cluster (RAC) for <b>Shard-Level</b> High Availability together with the replication. This means that each shard can be deployed on Oracle RAC cluster to provide protection from instance failure. With Globally Distributed AI Database, database connections are automatically failed over from a Shard to its replica in an outage event. 

## Raft Replication

<b><i>Raft replication</i></b> feature in Oracle Globally Distributed AI Database creates smaller replication units and distributes them automatically among the shards to handle chunk assignment, chunk movement, workload distribution, and balancing upon scaling (addition or removal of shards), including planned or unplanned shard availability changes.

Raft replication is built into Oracle Globally Distributed AI Database to provide a consensus-based, high-performance, low-overhead availability solution, with distributed replicas and fast failover with zero data loss. Raft Replication automatically maintains the replication factor if shards fail.

Raft replication does not need to be reconfigured when shards are added or removed, and replicas do not need to be actively managed.


Reviewed: 02.12.2026

# Useful Links
- [Oracle Globally Distributed AI Database Shard-Level Replication](https://docs.oracle.com/en/database/oracle/oracle-database/26/shard/data-guard-chapter-orientation.html#GUID-29ABC133-A3EF-403B-A756-D80FC62BE597)

- [Oracle Globally Distributed AI Database Raft Replication](https://docs.oracle.com/en/database/oracle/oracle-database/26/shard/raft-replication.html#GUID-AB5D3A4B-51BD-456C-B03E-4C6B3EDB4C2B)


# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](https://github.com/oracle-devrel/technology-engineering/blob/main/LICENSE.txt) for more details.

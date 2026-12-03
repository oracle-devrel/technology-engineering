# Globally Distributed Database Schema Design - Data Distribution and Creating Sharded Tables

Sharded tables can be created in the following distribution methods:

- <b>System-Managed Data Distribution</b>: data is automatically distributed across the shards using partitioning by consistent hash;

- <b>User-Defined Data Distribution</b>: User explicitly maps data to individual shards. A sharded table in a user-defined distributed database can be partitioned by range or list and no table space sets are created;

- <b>Composite Data Distribution</b>: is a combining of the two previous methods. Composite data distribution method allows you to partition subsets of data that correspond to a range or list of key values in a table partitioned by consistent hash.

Reviewed: 2.12.2026

## System-Managed Data Distribution Method
With System-managed data distribution method:
- Is not required for the user to specify mapping of data to shards as data is automatically distributed across shards using partitioning by consistent hash;
- The partitioning algorithm for this method evenly and randomly distributes data across shards.
- Is intended to eliminate hot spots and provide uniform performance across shard;

Partitioning strategy uses Consistent hash commonly used in scalable distributed systems and it is different from traditional hash partitioning.

You can specify the number of chunks in a distributed database with system-managed data distribution when the shard catalog is created. Default value is 120.


# Useful Links

- [Globally Distributed Database Schema Design](https://docs.oracle.com/en/database/oracle/oracle-database/26/shard/schema-design-considerations.html)

# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](https://github.com/oracle-devrel/technology-engineering/blob/main/LICENSE.txt) for more details.

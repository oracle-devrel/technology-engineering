# AI & Search

## Presenter purpose
Help SQL developers understand why semantic retrieval matters, what embeddings contribute, and how Oracle keeps search close to structured application data. Avoid implying that vector search requires a generative AI model.

## Introduction — why developers should care
Keyword search is excellent when a user knows the exact product name, error code, or phrase. But a customer may describe a problem using different words from the documentation. Semantic search looks for **similar meaning** rather than identical wording; hybrid search combines that flexibility with precise lexical matching.

This creates opportunities in support knowledge bases, product documentation, incident search, and enterprise application search, especially when results must also respect business filters and permissions.

## The capabilities and what to notice

### Embeddings and VECTOR — represent meaning
An embedding model converts content and a query into compatible numeric vectors. Oracle stores them in `VECTOR` columns. `VECTOR_DISTANCE` ranks nearby representations; the model defines what similarity means. Embeddings are **not** created automatically by declaring a VECTOR column, and a large language model is not required simply to retrieve similar content.

### Vector indexes — scale retrieval
As a corpus grows, approximate vector indexes can reduce the cost of similarity retrieval, with accuracy/latency trade-offs to evaluate on real data. The right index and search configuration depend on corpus size, workload, and recall requirements.

### Hybrid search — meaning plus exact terms
Pure semantic similarity may overlook an exact product identifier, error code, or required phrase. Hybrid search combines lexical and semantic signals, allowing application search to use both. SQL predicates, joins, and existing data relationships remain important for narrowing results to the right business context.

### In-database embedding generation — optional model placement
A compatible ONNX embedding model can be imported and invoked from SQL or PL/SQL. This can avoid a separate inference call, but shifts model deployment, resource usage, and lifecycle management to the database. External embedding services remain an option. The key is using compatible embeddings for stored content and incoming queries.

# Oracle AI Database 26ai – Vector Index Types

Oracle AI Database 26ai supports two fundamental vector indexing algorithms,
**HNSW** and **IVF**, as well as quantized variants and hybrid vector indexes.

| Index type | Description | When to use | Concerns |
|---|---|---|---|
| **HNSW** – Hierarchical Navigable Small World | In-memory, multi-layer graph connecting similar vectors. | Real-time semantic search, RAG, recommendation systems and latency-sensitive applications. | High memory consumption, index construction overhead and DML maintenance costs. |
| **IVF** – Inverted File Flat | Groups vectors into clusters and searches only the most relevant clusters. Primarily disk-based. | Very large vector datasets, limited memory resources and cost-sensitive deployments. | Generally slower than HNSW. Search accuracy may degrade as the data distribution changes. |
| **Scalar Quantized HNSW** | Compresses individual vector dimensions while retaining the HNSW graph structure. | When HNSW performance is required but memory is constrained. | Potential accuracy loss; rescoring introduces additional computation. |
| **Product Quantized HNSW** | Compresses vectors by dividing them into subvectors represented by trained codebooks. | Very large vector datasets requiring substantial memory reduction. | Additional training overhead and potential accuracy loss. |
| **Scalar Quantized IVF** | Combines IVF clustering with compressed vector representations. | Large-scale, storage-efficient vector search. | Compression-related accuracy trade-offs and cluster maintenance. |
| **Hybrid Vector Index (HVI)** | Combines Oracle Text indexing with semantic vector indexing in a single domain index. | Enterprise document search, RAG, and combined keyword and semantic search. | Additional indexing complexity, storage and synchronization overhead. |

## Quick Decision Guide

| Primary requirement | Recommended index |
|---|---|
| Lowest search latency | HNSW |
| High search accuracy and performance | HNSW |
| Limited memory | IVF |
| Balance between speed and memory consumption | Scalar Quantized HNSW |
| Maximum HNSW memory efficiency | Product Quantized HNSW |
| Minimize disk storage | Scalar Quantized IVF |
| Keyword + semantic search | Hybrid Vector Index |
| Guaranteed 100% search accuracy | Exact vector search (no ANN index) |

## Important Considerations

- **Accuracy:** All ANN (Approximate Nearest Neighbor) indexes trade search
  accuracy for performance.
- **Distance metric:** Must match the metric used by the embedding model
  and the search query.
- **Partitioning:** Local and global index configurations can improve
  scalability and partition-aware searches.
- **Release updates:** Advanced variants and capabilities depend on the
  installed 26ai Release Update (RU).

> **Classification note:** Quantized indexes are variants of HNSW and IVF,
> not independent indexing algorithms. Hybrid Vector Index is a composite
> search index. The recommendations are general workload-selection
> guidelines rather than benchmark guarantees.

## References

- [Oracle AI Vector Search User's Guide – 26ai](https://docs.oracle.com/en/database/oracle/oracle-database/26/vecse/)
- [Manage Different Categories of Vector Indexes](https://docs.oracle.com/en/database/oracle/oracle-database/26/vecse/manage-different-categories-vector-indexes.html)

## Demo coaching
`ai_and_search_demo.sqlnb` uses **prepared vectors** to isolate retrieval mechanics from model setup. Show similarity ranking and the vector-index concept, then explain why hybrid retrieval matters. The small vectors are teaching aids; they are not a production semantic benchmark. The optional `in_database_embeddings/` notebook explores importing and using an ONNX model.

If someone asks about RAG, distinguish retrieval from generation: a later application can pass retrieved context to an LLM, but that is a separate design choice.

## Close-out — the memorable point
Applications can search by meaning and still combine results with SQL and business data. The developer gets a richer search option without automatically introducing a separate vector-only data silo. Start with a search experience where users routinely know the problem but not the exact wording.

**Assets:** `ai_and_search_demo.sqlnb`, `ai_and_search_cleanup.sql`; optional `in_database_embeddings/in_database_embeddings.sqlnb`.

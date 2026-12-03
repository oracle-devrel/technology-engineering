#!/usr/bin/env python3
"""Build the unified Resource Manager archive without local state or credentials."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def package(destination: Path) -> list[str]:
    project = Path(__file__).resolve().parents[1]
    source = project / "files"
    paths = list(source.glob("*.tf")) + [source / "schema.yaml"]
    paths += [source / "worker-pools.schema.json", source / "worker-pools.example.json", source / "worker-pools.md"]
    paths += list((source / "infra").glob("*.tf"))
    paths += list((source / "infra/modules/network").glob("*.tf"))
    paths += list((source / "oke").glob("*.tf"))
    paths += list((source / "oke/cloud-init").glob("*.yml"))
    paths += [source / "oke/POLICIES.md", source / "oke-oci-karpenter-guide.md"]
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for path in sorted(paths):
            archive.write(path, path.relative_to(source).as_posix())
        archive.write(project / "LICENSE", "LICENSE")
    return [path.relative_to(source).as_posix() for path in sorted(paths)] + ["LICENSE"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination ZIP, for example /tmp/oke-rm.zip")
    args = parser.parse_args()
    entries = package(args.output)
    print(f"Created {args.output.resolve()} ({len(entries)} files)")

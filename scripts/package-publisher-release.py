"""Build and independently verify a client-only CrazyGames review ZIP.

Requires Python 3.9+ and the existing Node generator. No pip/npm downloads.
This is technical packaging, not proof of commercial eligibility.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 20_000_000


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def validate_manifest(audit):
    if audit["status"] != "PASS":
        raise ValueError("Source audit did not pass")
    entries = audit["manifest"]
    paths = [entry["path"] for entry in entries]
    for name in paths:
        path = PurePosixPath(name)
        if (path.is_absolute() or not path.parts or ".." in path.parts
                or "\\" in name or ":" in name or str(path) != name):
            raise ValueError("Unsafe ZIP path: " + name)
    if (len(set(paths)) != len(paths) or len(set(p.casefold() for p in paths)) != len(paths)
            or "index.html" not in paths or len(paths) != audit["fileCount"]):
        raise ValueError("Invalid file list")
    if sum(e["bytes"] for e in entries) != audit["bytes"] or audit["bytes"] > LIMIT:
        raise ValueError("Invalid source size")
    return {e["path"]: e for e in entries}


def verify_archive(archive, audit):
    expected = validate_manifest(audit)
    with zipfile.ZipFile(archive) as zipped:
        infos = zipped.infolist()
        if len(infos) != len(expected) or set(zipped.namelist()) != set(expected):
            raise ValueError("Archive contains missing, duplicate or unexpected entries")
        for info in infos:
            entry = expected[info.filename]
            if (info.is_dir() or info.flag_bits & 1 or info.file_size != entry["bytes"]
                    or (info.external_attr >> 16) & 0o170000 != 0o100000):
                raise ValueError("Unexpected archive entry: " + info.filename)
            if sha256(zipped.read(info)) != entry["sha256"]:
                raise ValueError("Archive hash mismatch: " + info.filename)
        if zipped.testzip() is not None:
            raise ValueError("ZIP CRC check failed")
    if Path(archive).stat().st_size > LIMIT:
        raise ValueError("Compressed file exceeds size target")


def write_archive(site, archive, audit):
    expected = validate_manifest(audit)
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zipped:
        for name in sorted(expected):
            source = site.joinpath(*PurePosixPath(name).parts)
            if source.is_symlink() or not source.is_file():
                raise ValueError("Invalid source: " + name)
            data = source.read_bytes()
            if len(data) != expected[name]["bytes"] or sha256(data) != expected[name]["sha256"]:
                raise ValueError("Source changed after audit: " + name)
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            zipped.writestr(info, data, compresslevel=9)
    verify_archive(archive, audit)


def package(destination, target="crazygames"):
    if target not in ("crazygames", "itch"):
        raise ValueError("Unknown publisher target")
    destination = Path(destination).expanduser().resolve()
    report_path = destination.with_suffix(".audit.json")
    if destination.suffix.lower() != ".zip":
        raise ValueError("Choose a .zip output filename")
    if destination.is_relative_to(ROOT):
        raise ValueError("Write the review ZIP outside the source checkout")
    if destination.exists() or report_path.exists():
        raise FileExistsError("Output already exists; choose a new filename")
    if not destination.parent.is_dir():
        raise ValueError("Output parent folder must exist")
    created = []
    try:
        with tempfile.TemporaryDirectory(prefix="royal-publisher-") as temp:
            site = Path(temp) / "site"
            subprocess.run(["node", str(ROOT / "scripts/prepare-publisher-preview.mjs"), str(site), target],
                           cwd=ROOT, check=True)
            audit = json.loads(subprocess.check_output(
                ["node", str(ROOT / "scripts/check-publisher-release.mjs"), str(site)], cwd=ROOT, text=True))
            archive = Path(temp) / "build.zip"
            write_archive(site, archive, audit)
            payload = archive.read_bytes()
            report = dict(audit, publisherTarget=target, archiveBytes=len(payload), archiveSha256=sha256(payload),
                          archiveName=destination.name, archiveVerified=True,
                          releaseApproval="PENDING: rights, privacy, portal QA and owner approval")
            # Publish local results only after all verification; never replace a file.
            for path, data in ((destination, payload), (report_path, (json.dumps(report, indent=2)+"\n").encode())):
                with path.open("xb") as f:
                    created.append(path)
                    f.write(data)
            verify_archive(destination, audit)
            if sha256(destination.read_bytes()) != report["archiveSha256"]:
                raise ValueError("Persisted ZIP differs from verified source")
        return report
    except BaseException:
        for path in reversed(created):
            path.unlink(missing_ok=True)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", help="New .zip path outside this checkout")
    parser.add_argument("--target", choices=("crazygames", "itch"), default="crazygames")
    args = parser.parse_args()
    report = package(args.destination, args.target)
    print(json.dumps({key: value for key, value in report.items() if key != "manifest"}, indent=2))


if __name__ == "__main__":
    main()

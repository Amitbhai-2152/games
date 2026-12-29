import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("packer", Path(__file__).resolve().parents[1] / "scripts/package-publisher-release.py")
packer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packer)


class PackageTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.site = self.base / "site"
        self.site.mkdir()
        self.data = b"<html>Test only</html>"
        (self.site / "index.html").write_bytes(self.data)
        self.audit = dict(status="PASS", fileCount=1, bytes=len(self.data),
                          manifest=[dict(path="index.html", bytes=len(self.data), sha256=packer.sha256(self.data))])
        self.archive = self.base / "test.zip"

    def test_valid_deterministic_archive(self):
        packer.write_archive(self.site, self.archive, self.audit)
        other = self.base / "other.zip"
        packer.write_archive(self.site, other, self.audit)
        self.assertEqual(self.archive.read_bytes(), other.read_bytes())

    def test_changed_source(self):
        (self.site / "index.html").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError, "Source changed"):
            packer.write_archive(self.site, self.archive, self.audit)

    def test_extra_file_rejected(self):
        packer.write_archive(self.site, self.archive, self.audit)
        with zipfile.ZipFile(self.archive, "a") as z:
            z.writestr("backend.sql", b"private")
        with self.assertRaisesRegex(ValueError, "unexpected entries"):
            packer.verify_archive(self.archive, self.audit)

    def test_hash_mismatch(self):
        packer.write_archive(self.site, self.archive, self.audit)
        self.audit["manifest"][0]["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            packer.verify_archive(self.archive, self.audit)

    def test_traversal(self):
        self.audit["manifest"][0]["path"] = "../index.html"
        with self.assertRaisesRegex(ValueError, "Unsafe ZIP path"):
            packer.validate_manifest(self.audit)

    def test_output_collision_preserves_existing(self):
        self.archive.write_bytes(b"keep")
        with self.assertRaises(FileExistsError):
            packer.package(self.archive)
        self.assertEqual(self.archive.read_bytes(), b"keep")


if __name__ == "__main__":
    unittest.main()

"""Build the single-release SideStore / AltStore Classic feed from an unsigned IPA."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import plistlib
import re
from urllib.parse import quote
from zipfile import BadZipFile, ZipFile


def read_app_info(ipa):
    with ZipFile(ipa) as archive:
        names = archive.namelist()
        plists = [name for name in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", name)]
        if len(plists) != 1:
            raise ValueError("Expected exactly one Payload/*.app/Info.plist")

        # A signed app or extension would require its own entitlement checks.
        root = plists[0].rsplit("/", 1)[0]
        signatures = (f"{root}/_CodeSignature/", f"{root}/embedded.mobileprovision")
        if any(name.startswith(signatures) or ".appex/" in name for name in names):
            raise ValueError("Expected an unsigned IPA without app extensions")
        if archive.testzip() is not None:
            raise ValueError("IPA failed its ZIP integrity check")
        info = plistlib.loads(archive.read(plists[0]))
        if not isinstance(info, dict):
            raise ValueError("Expected a dictionary in Info.plist")
        return info


def ipa_sha256(ipa):
    digest = hashlib.sha256()
    with ipa.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def required_string(info, key):
    value = info.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Expected a non-empty string for {key} in Info.plist")
    return value


def generate_source(ipa, repository, notes):
    expo = json.loads(Path("app.json").read_text(encoding="utf-8"))["expo"]
    info = read_app_info(ipa)
    version = required_string(info, "CFBundleShortVersionString")
    bundle_id = required_string(info, "CFBundleIdentifier")
    if version != expo["version"] or bundle_id != expo["ios"]["bundleIdentifier"]:
        raise ValueError("IPA version or bundle identifier differs from app.json")
    if ipa.name != f"LegadoCat-{version}-unsigned.ipa":
        raise ValueError("IPA filename does not match the release version")

    icon = Path(expo["icon"])
    if not icon.is_file():
        raise ValueError(f"Missing app icon: {icon}")
    tag = f"v{version}"
    releases = f"https://github.com/{repository}/releases"
    icon_url = f"https://raw.githubusercontent.com/{repository}/{tag}/{quote(icon.as_posix())}"
    release = {
        "version": version,
        "buildVersion": required_string(info, "CFBundleVersion"),
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "downloadURL": f"{releases}/download/{tag}/{ipa.name}",
        "size": ipa.stat().st_size,
        "sha256": ipa_sha256(ipa),
        "minOSVersion": required_string(info, "MinimumOSVersion"),
    }
    if notes:
        release["localizedDescription"] = re.sub(r"^###\s+", "", notes, flags=re.MULTILINE)

    privacy = {key: required_string(info, key) for key in info if "UsageDescription" in key}
    app = {
        "name": expo["name"],
        "bundleIdentifier": bundle_id,
        "developerName": repository.split("/")[0],
        "localizedDescription": "在 iPhone 和 iPad 上阅读 TXT、EPUB、网络连载与 RSS 订阅。支持 Legado 书源与备份。",
        "iconURL": icon_url,
        "versions": [release],
        "appPermissions": {"entitlements": [], "privacy": privacy},
    }
    return {
        "name": expo["name"],
        "identifier": f"{bundle_id}.source",
        "sourceURL": f"{releases}/latest/download/source.json",
        "website": f"https://github.com/{repository}",
        "iconURL": icon_url,
        "apps": [app],
        "news": [],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", required=True, help="GitHub owner/repository")
    parser.add_argument("--ipa", type=Path, required=True)
    parser.add_argument("--notes", type=Path, help="Release notes extracted from CHANGELOG.md")
    parser.add_argument("--output", type=Path, default=Path("source.json"))
    args = parser.parse_args()
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", args.repository):
        parser.error("Expected --repository owner/repository")
    try:
        notes = args.notes.read_text(encoding="utf-8").strip() if args.notes else ""
        source = generate_source(args.ipa, args.repository, notes)
        args.output.write_text(json.dumps(source, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, ValueError, KeyError, BadZipFile, plistlib.InvalidFileException) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()

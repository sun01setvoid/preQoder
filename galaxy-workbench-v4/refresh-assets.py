"""Compatibility entry; content versions use the cross-platform Node implementation."""
from pathlib import Path
import subprocess
if __name__ == "__main__":
    subprocess.run(["node", str(Path(__file__).resolve().parent.parent / "scripts" / "refresh-assets.mjs")], check=True)

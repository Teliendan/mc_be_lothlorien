"""Block/item/entity format 1.26.70 for this mod's generators: re-exports the workspace skill helper
(.claude/skills/bedrock-blocks/scripts/block_format.py) so a generator needs one import."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / ".claude/skills/bedrock-blocks/scripts"))
from block_format import CURRENT_FORMAT, collision, selection, mining  # noqa: E402,F401

FMT = CURRENT_FORMAT

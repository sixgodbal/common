"""Build the Ark prompt JSON for the 4-style path-ring sheet."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROMPTS = ROOT / "prompts"
PROMPTS.mkdir(exist_ok=True)

PROMPT = """16-bit pixel art STYLE-SELECTION SHEET for a top-down bomberman-style garden path floor tile set. Exactly 4 separate square mini-map panels in a neat 2x2 grid on one flat plain cream background (#F7F1E3), equal size, generous even cream gaps, nothing crossing between panels, no labels, no text, no numbers, no watermark, no grid lines, no characters, no props, no shadows.

Each panel is ONE complete 4x4-tile map seen from directly above: a continuous warm-orange sand walking path forming a closed rectangular loop near the outer border. The path is exactly 3/4 of one tile wide (about 30 px at game scale), with a 1/8-tile (5 px) grass margin between the path and the panel edge, and a large plain grass area inside the loop. The path must be continuous and unbroken around all four sides, with four clean 90-degree turns; both long edges are irregular organic hand-placed pixel lines with a thin 1px dark green + brown soil edging. No forks, no dead ends, no extra paths.

REFERENCE: the attached image shows the exact construction and layout to follow (4x4 tiles, grass frame + orange path ring + inner grass island). Keep its ring layout and grass/sand construction, but create four different texture variants.

PALETTE (all panels): fresh grass green (#4FAF4F, #7CCB5E, shadow #2E7D32, deep edge #245C24), warm light-orange sand (#F2C377, #FFE1AE, shadow #E0A95C, speckle brown #C98B48), thin soil line #8A5A2A. Bright playful toy saturation, low contrast, crisp chunky 1-pixel texture, flat cel shading, top-left light, no anti-aliasing, no blur, no drop shadows, no 3D render.

TOP-LEFT PANEL - SOFT MEADOW: short fresh green grass, very fine pale sand with tiny darker grains, clean and calm.
TOP-RIGHT PANEL - PEBBLE GARDEN: slightly denser grass with tiny clover specks, sand with a few small pebbles and shell bits.
BOTTOM-LEFT PANEL - DRY SEASON: yellow-green dry grass with sparse blades, sand with thin 1px dry cracks.
BOTTOM-RIGHT PANEL - FLOWER WALK: green grass with tiny white 2px flowers, clean sand with a few tiny fallen leaves.

RULES: each panel's grass and sand must read as one coherent style; the path ring must be clearly readable at 1x; no large motifs, no stone slabs, no water, no trees, no bushes, no objects bigger than 2 px."""


def main():
    items = [
        {
            "name": "path_styles_sheet_a",
            "image": str(ROOT / "out" / "ref_ring_layout_8x.png"),
            "seed": 3301,
            "prompt": PROMPT,
        }
    ]
    out = PROMPTS / "path_styles_sheet_a.json"
    out.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()

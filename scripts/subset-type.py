"""Optional regeneration of the committed Newsreader subsets with fonttools[woff]."""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

fonts = Path(__file__).resolve().parents[1] / "src/static/fonts"

def make_subset(style, name, text, axes):
    font = TTFont(fonts / f"newsreader-latin-standard-{style}.woff2")
    selection = subset.Subsetter()
    selection.populate(text=text)
    selection.subset(font)
    instantiateVariableFont(font, axes, inplace=True)
    font.save(fonts / f"newsreader-{name}.woff2")

make_subset("normal", "headings", "".join(map(chr, range(32, 127))) + "‘’“”–—…‑", {"wght": (450, 520, 560)})
make_subset("italic", "greeting", "Rivka!", {"wght": 450})

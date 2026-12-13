#!/bin/sh
# Subsets the licensed fonts in assets/fonts to Latin and writes WOFF2 files to
# assets/fonts/web/ (gitignored, like everything in assets/). Variable axes are kept in the site's
# file; the resume PDF gets three files with a fixed weight each. Of the
# OpenType layout features, the common ones stay: contextual forms, fractions and the number
# styles. pyftsubset drops the number styles unless asked, and the counters need tabular numbers
# to keep their width. The 14 stylistic sets, case forms, ordinals and rare ligatures go, because
# no page asks for them: the file is 40 KB where it was 50 KB. Needs uv (runs fonttools
# ephemerally). After it, run ./scripts/r2-fonts.sh put, so deploys get the new file.
#   ./scripts/subset-fonts.sh
set -eu
cd "$(dirname "$0")/../assets/fonts"
mkdir -p web timeless

# Timeless ships zipped; extract only the variable WOFF2 we use.
unzip -o -j -q Timeless-Type-Family-1.094.zip \
  "Timeless-Type-Family-1.094/Sans-Grotesk/TimelessSansVF.woff2" \
  -d timeless

LATIN="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD"

FONTTOOLS="uvx --quiet --from fonttools[woff]==4.60.1"

# subset <source> <output> [axis limits…]: pins unused axes and narrows wght before subsetting.
subset() {
  src=$1 out=$2
  shift 2
  tmp="web/.$out.ttf"
  $FONTTOOLS fonttools varLib.instancer "$src" "$@" -q -o "$tmp"
  $FONTTOOLS pyftsubset "$tmp" \
    --layout-features+=tnum,pnum --unicodes="$LATIN" --flavor=woff2 --output-file="web/$out"
  rm "$tmp"
  echo "web/$out $(wc -c < "web/$out" | tr -d ' ') bytes (from $(wc -c < "$src" | tr -d ' '))"
}

# The weight range must match `timelessSans()` in packages/ui/src/fonts.ts.
subset timeless/TimelessSansVF.woff2 timeless-sans.woff2 wght=400:700 ital=0 STYL=0

# Three fixed weights for the resume PDF (`resumeFont()` in packages/ui/src/fonts.ts). Chromium
# does not put a variable font in a PDF: it draws each letter as a shape (a Type 3 font), which
# has no name and no weight. A fixed weight goes in as a font. Each file gets the name of its
# weight, because some tools that read a PDF find bold text by the font's name.
#   fixed <weight> <style name>
fixed() {
  out="timeless-sans-$1.woff2"
  tmp="web/.$out.ttf"
  $FONTTOOLS fonttools varLib.instancer timeless/TimelessSansVF.woff2 \
    "wght=$1" ital=0 STYL=0 -q -o "$tmp"
  $FONTTOOLS python - "$tmp" "$2" << 'PY'
import sys
from fontTools.ttLib import TTFont

path, style = sys.argv[1], sys.argv[2]
font = TTFont(path)
names = {
    1: f"Timeless Sans Grotesk {style}",
    2: "Regular",
    4: f"Timeless Sans Grotesk {style}",
    6: f"TimelessSans-Grotesk{style}",
}
for record in font["name"].names:
    if record.nameID in names:
        record.string = names[record.nameID]
font.save(path)
PY
  $FONTTOOLS pyftsubset "$tmp" \
    --layout-features+=tnum,pnum --unicodes="$LATIN" --flavor=woff2 --output-file="web/$out"
  rm "$tmp"
  echo "web/$out $(wc -c < "web/$out" | tr -d ' ') bytes"
}

fixed 400 Regular
fixed 600 Semibold
fixed 700 Bold

#!/bin/sh
# Fetches the typefaces, both under the SIL Open Font License, and writes them to
# ./public/fonts/ with only the letters and the weights the site needs, each
# licence beside them. The PDF of a work gets its own files in ./src/pdf/fonts/:
# one file for each weight, each drawn for the size it is printed at, and a
# third typeface for the Cyrillic and the Greek among the sources. Needs uv and curl.
# Run from the top of the repository:
#   ./tools/fonts.sh <empty folder for the originals>
set -eu
from="$1"
out=./public/fonts
base=https://raw.githubusercontent.com/google/fonts/main/ofl
letters="U+0020-007E,U+00A0-017F,U+2010-2015,U+2018-201F,U+2026,U+203A,U+2197,U+2234"
mkdir -p "$out"
get() { # folder, file as in the address, file on the disk
	[ -s "$from/$3" ] || curl -sfL "$base/$1/$2" -o "$from/$3"
	[ -s "$out/$1.OFL.txt" ] || curl -sfL "$base/$1/OFL.txt" -o "$out/$1.OFL.txt"
}
cut_to() { # original, name, axes to keep or pin
	shift_axes="$3"
	# shellcheck disable=SC2086
	uv run --quiet --with 'fonttools[woff]' fonttools varLib.instancer "$from/$1" $shift_axes --output "$from/$2.cut" --quiet
	uv run --quiet --with 'fonttools[woff]' pyftsubset "$from/$2.cut" --unicodes="$letters" --layout-features='*' --flavor=woff2 --output-file="$out/$2.woff2"
}
get newsreader 'Newsreader%5Bopsz%2Cwght%5D.ttf' newsreader.ttf
get newsreader 'Newsreader-Italic%5Bopsz%2Cwght%5D.ttf' newsreader-italic.ttf
get inter 'Inter%5Bopsz%2Cwght%5D.ttf' inter.ttf
cut_to newsreader.ttf newsreader "wght=400:600"
cut_to newsreader-italic.ttf newsreader-italic "wght=400:600"
cut_to inter.ttf inter "opsz=14 wght=400:600"

# For the PDF. The typesetter takes no variable files, and tells a file by its
# family, weight and style, so every size of drawing is a family of its own.
print=./src/pdf/fonts
mkdir -p "$print"
paper() { # original, family, style, weight, size of drawing, letters
	name="$print/$(echo "$2-$3-$4" | tr -d ' ' | tr '[:upper:]' '[:lower:]').ttf"
	uv run --quiet --with fonttools fonttools varLib.instancer "$from/$1" "wght=$4" "opsz=$5" --output "$name.cut" --quiet
	uv run --quiet --with fonttools pyftsubset "$name.cut" --unicodes="${6:-$letters}" --layout-features='*' --name-IDs='0,1,2,3,4,5,6,13,14' --output-file="$name"
	uv run --quiet --with fonttools python3 - "$name" "$2" "$3" "$4" <<'END'
import sys
from fontTools.ttLib import TTFont
path, family, style, weight = sys.argv[1:]
font = TTFont(path)
names = font["name"]
for record in list(names.names):
    if record.nameID in (16, 17, 21, 22, 25):
        names.removeNames(nameID=record.nameID)
names.setName(family, 1, 3, 1, 0x409)
names.setName(style, 2, 3, 1, 0x409)
names.setName(f"{family} {weight} {style}", 4, 3, 1, 0x409)
names.setName(f"{family}-{weight}{style}".replace(" ", ""), 6, 3, 1, 0x409)
font["OS/2"].usWeightClass = int(weight)
italic = style == "Italic"
font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0x61) | (0x01 if italic else 0x40)
font["head"].macStyle = 2 if italic else 0
if "STAT" in font:
    del font["STAT"]
font.save(path)
END
	rm "$name.cut"
}
get sourceserif4 'SourceSerif4%5Bopsz%2Cwght%5D.ttf' sourceserif4.ttf
paper newsreader.ttf "Reading" Regular 400 11 &
paper newsreader.ttf "Reading" Regular 500 11 &
paper newsreader.ttf "Reading" Regular 600 11 &
paper newsreader-italic.ttf "Reading" Italic 400 11 &
paper newsreader.ttf "Reading Small" Regular 400 8 &
paper newsreader.ttf "Reading Small" Regular 600 8 &
paper newsreader-italic.ttf "Reading Small" Italic 400 8 &
paper newsreader.ttf "Reading Large" Regular 400 40 &
paper newsreader.ttf "Reading Large" Regular 500 24 &
paper inter.ttf "Label" Regular 400 14 &
paper inter.ttf "Label" Regular 500 14 &
paper inter.ttf "Label" Regular 600 14 &
paper sourceserif4.ttf "Reading Other" Regular 400 11 "U+0370-03FF,U+0400-045F,U+1F00-1FFF" &
wait
for name in newsreader inter; do cp "$out/$name.OFL.txt" "$print/"; done
mv "$out/sourceserif4.OFL.txt" "$print/"

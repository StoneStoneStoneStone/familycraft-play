#!/bin/zsh
# Copies the fox's race game from ../familycraft-home into home/ of this site, so it also works online
# (play.familyjourney.io). serve.mjs on this computer reads ../familycraft-home directly; GitHub Pages only has this folder.
# Run again after race.html or its pictures/voices change, then commit home/.
set -e; cd "$(dirname "$0")/.."; S=../familycraft-home; D=home
mkdir -p $D/img/fox $D/img/q $D/fq $D/music/voice/jingjok-sing $D/models
cp $S/race.html $D/
cp $S/img/fox/*.webp $D/img/fox/; cp $S/img/q/*.webp $D/img/q/; cp $S/img/p3-*.webp $S/img/rc-*.* $D/img/
cp $S/fq/*.mp3 $D/fq/
cp $S/music/voice/jingjok-sing/*.mp3 $D/music/voice/jingjok-sing/; cp $S/music/voice/v-*.mp3 $D/music/voice/
cp $S/models/std-sing.gltf.json $S/models/std-boy.gltf.json $S/models/std-man.gltf.json $D/models/   # the fox, you and Dad in the karts
echo "race game copied: $(du -sh $D | cut -f1) in home/"

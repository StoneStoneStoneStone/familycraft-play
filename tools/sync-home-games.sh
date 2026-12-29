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

# Uncle Beaver's bridge game (home/bridge.html): the page, its code, and only the pictures/sounds it loads
mkdir -p $D/bridge $D/art/bridge-v3/kaykit $D/art/scene-v5/tex $D/art/bridgelab/cut $D/art/bridge-v4/kit $D/art/card-v5 \
  $D/art/stars-v5 $D/art/ui-wood $D/art/bridge-v5talk $D/art/beaver $D/voice/beaver $D/audio/bridge
cp $S/bridge.html $D/
rsync -a --delete --exclude tests --exclude '*.md' --exclude 'scene-test.html' $S/bridge/ $D/bridge/
cp $S/art/bridge-v3/*.webp $S/art/bridge-v3/*.json $D/art/bridge-v3/; cp $S/art/bridge-v3/kaykit/*.{gltf,bin,png} $D/art/bridge-v3/kaykit/
cp $S/art/scene-v5/bg-paper.webp $D/art/scene-v5/; cp $S/art/scene-v5/tex/*.webp $D/art/scene-v5/tex/
cp $S/art/bridgelab/cut/*.png $D/art/bridgelab/cut/; cp $S/art/bridge-v4/kit/*.svg $D/art/bridge-v4/kit/
mkdir -p $D/art/card-v6 $D/art/ui-v6; cp $S/art/card-v6/job-*.webp $D/art/card-v6/; cp $S/art/ui-v6/*.webp $D/art/ui-v6/; rm -f $D/art/ui-v6/*-v1.webp   # v6 look (default since 2026-12-16)
cp $S/art/card-v5/job-*.webp $D/art/card-v5/; cp $S/art/stars-v5/*.webp $D/art/stars-v5/; cp $S/art/ui-wood/oak-tile.webp $D/art/ui-wood/
cp $S/art/bridge-v5talk/bust-*.webp $D/art/bridge-v5talk/; cp $S/art/beaver/beaver-faces-web.webp $D/art/beaver/
cp $S/voice/beaver/*.mp3 $D/voice/beaver/; cp $S/audio/bridge/* $D/audio/bridge/
echo "bridge game copied: $(du -sh $D | cut -f1) in home/"

# Build-piece sounds (night hunters Part 2, 2026-12-17), same proven route: real-recording parts from earshot, layered with ffmpeg.
# 1. ~/.venvs/earshot/bin/earshot make --spec tools/night/parts-pieces.json -o <work>/snd/parts
# 2. cd <work> && python3 <repo>/tools/night/build-pieces.py <repo>/audio/sfx/mob
# open = a door's handle/latch + a short light hinge creak; shut = a wooden cupboard door + the creak's tail; knock = three bony
# knocks on hollow wood (a skeleton at the door: spooky-cute, not scary); latch = a small metal latch + a soft wooden tap (gate);
# place = a heavy wooden thump + a tick, the piece set down.
# bash (2026-12-17, owner: 'the house is being hit') = a club swish, then a heavy hollow thud on a wall (wooden landing + a ball
#   off a wall + a low car-boot thump) and a dry tick: parts from tools/night/parts-bash.json, built with: build-pieces.py <out> bash
import subprocess, sys, os
P = 'snd/parts/'; OUT = sys.argv[1] if len(sys.argv) > 1 else 'snd/new'; os.makedirs(OUT, exist_ok=True)
def L(f, r=1, ss=0, d=None, at=0, g=0): return (f, r, ss, d, at, g)
V = {'piece': {
  'open':  [[L('door_open_1', 1.05, 0, .55), L('door_creak_1', 1.25, .2, .7, 120, -6)], [L('door_open_2', 1.05, 0, .55), L('door_creak_2', 1.2, .2, .7, 120, -6)]],
  'shut':  [[L('door_creak_1', 1.3, .6, .35, 0, -9), L('cupboard_1', .75, 0, None, 200), L('thump_1', 1.1, 0, .3, 210, -8)], [L('door_creak_2', 1.3, .5, .35, 0, -9), L('cupboard_2', .75, 0, None, 200), L('thump_2', 1.1, 0, .3, 210, -8)]],
  'knock': [[L('knock_hollow_1', .8), L('knock_hollow_2', .85, 0, None, 190, -1), L('knock_hollow_3', .75, 0, None, 380, 1), L('door_knock_1', .9, 0, None, 0, -8)],
            [L('knock_hollow_3', .82), L('knock_hollow_4', .78, 0, None, 200, -1), L('knock_hollow_1', .76, 0, None, 400, 1), L('door_knock_2', .9, 0, None, 0, -8)]],
  'latch': [[L('latch_1', 1), L('tick_1', .8, 0, None, 60, -6)], [L('latch_2', 1), L('tick_2', .8, 0, None, 60, -6)]],
  'bash':  [[L('swish_1', 1.2, 0, .25, 0, -9), L('land_wood_1', .85, 0, .45, 150), L('wall_bounce_1', .7, 0, None, 150, -3), L('trunk_1', .9, 0, .4, 155, -7), L('tick_1', .7, 0, None, 170, -8)],
            [L('swish_2', 1.15, 0, .25, 0, -9), L('land_wood_2', .8, 0, .45, 140), L('wall_bounce_2', .72, 0, None, 140, -3), L('trunk_2', .88, 0, .4, 145, -7), L('tick_2', .72, 0, None, 160, -8)]],
  'place': [[L('thump_1', 1.35, 0, .4), L('tick_1', 1, 0, None, 90, -4)], [L('thump_2', 1.35, 0, .4), L('tick_2', 1, 0, None, 90, -4)]]}}
LUFS = {'bash': -16, 'open': -19, 'shut': -18, 'knock': -16, 'latch': -19, 'place': -19}
for k, slots in V.items():
  for s, takes in slots.items():
    if len(sys.argv) > 2 and s not in sys.argv[2:]: continue
    for t, layers in enumerate(takes, 1):
      args, fl = ['ffmpeg', '-v', 'error', '-y'], []
      for i, (f, r, ss, d, at, g) in enumerate(layers):
        args += ['-i', P + f + '.wav']
        ch = f'[{i}:a]aformat=channel_layouts=mono,aresample=44100,atrim=start={ss}' + (f':duration={d}' if d else '') + ',asetpts=PTS-STARTPTS'
        if d: ch += f',afade=t=out:st={max(0, d - .12):.3f}:d=0.12'
        ch += f',afade=t=in:d=0.01,asetrate={44100 * r:.0f},aresample=44100,volume={g}dB,adelay={at}:all=1[a{i}]'; fl.append(ch)
      n = len(layers); mix = ''.join(f'[a{i}]' for i in range(n)) + (f'amix=inputs={n}:normalize=0:duration=longest' if n > 1 else 'anull')
      fl.append(mix + f',loudnorm=I={LUFS[s]}:TP=-1.5:LRA=11,aresample=22050,silenceremove=stop_periods=1:stop_threshold=-55dB:stop_duration=0.05[o]')
      subprocess.run(args + ['-filter_complex', ';'.join(fl), '-map', '[o]', '-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le', f'{OUT}/{k}-{s}-{t}.wav'], check=True)
print('built', OUT)

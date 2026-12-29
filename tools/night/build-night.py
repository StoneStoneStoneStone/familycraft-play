# Night-hunter skeleton voices (owner 2026-12-16: "กระดูกมีเสียงครวญคราง น่ากลัว"), same proven route as tools/mob-voices:
# real-recording parts from earshot (tools/night/parts.json), then ffmpeg trims, pitches, layers and levels them.
# 1. ~/.venvs/earshot/bin/earshot make --spec tools/night/parts.json -o <work>/snd/parts
# 2. cd <work> && python3 <repo>/tools/night/build-night.py <repo>/audio/sfx/mob
# moan = a wolf howl pitched way down into a low ghostly 'ooooh' alone (a bone rattle layered in made it read as a phone buzz; earshot rank 'spooky low ghostly moan':
#   strong, where yawn/owl/sigh mixes only scored weak; spooky but not a horror scream: kids 4-12);
# move = two quick hollow bone knocks; attack = a plank swoosh + hollow knock; ouch/die = hollow knocks + a dice clatter; crumble = a slow bone-pile clatter + creak.
import subprocess, sys, os
P = 'snd/parts/'; OUT = sys.argv[1] if len(sys.argv) > 1 else 'snd/new'; os.makedirs(OUT, exist_ok=True)
def L(f, r=1, ss=0, d=None, at=0, g=0): return (f, r, ss, d, at, g)
V = {'nightbone': {
  'moan':    [[L('wolf_1', .6, 0, 2.2)], [L('wolf_2', .52, 0, 2.4)], [L('wolf_2', .6, .3, 2.1)]],
  'move':    [[L('knock_hollow_1', 1.6), L('knock_hollow_2', 1.8, 0, None, 80, -4)], [L('knock_hollow_3', 1.7), L('knock_hollow_4', 1.5, 0, None, 75, -4)]],
  'attack':  [[L('plank_1', 1.1), L('knock_hollow_1', .9, 0, None, 170, -2)], [L('plank_2', 1.15), L('knock_hollow_3', .95, 0, None, 160, -2)]],
  'ouch':    [[L('knock_hollow_2', 1.1), L('squeak_toy_2', .75, 0, .25, 20, -6)], [L('knock_hollow_4', 1.15), L('squeak_toy_4', .8, 0, .25, 20, -6)]],
  'die':     [[L('knock_hollow_1', .9), L('dice_1', .9, 0, .7, 90), L('knock_hollow_3', .8, 0, None, 420, -4)], [L('knock_hollow_2', .9), L('dice_2', .9, 0, .6, 90), L('knock_hollow_4', .8, 0, None, 400, -4)]],
  'crumble': [[L('dice_1', .75, 0, .76), L('dice_2', .7, 0, .7, 260, -2), L('floor_creak_1', 1.1, .4, .8, 0, -8), L('rustle_1', .8, .1, .9, 500, -6)],
              [L('dice_2', .72, 0, .7), L('dice_1', .68, 0, .76, 240, -2), L('floor_creak_2', 1.15, .1, .8, 0, -8), L('rustle_2', .8, .1, .9, 480, -6)]]}}
LUFS = {'move': -24, 'attack': -17, 'ouch': -17, 'die': -16, 'moan': -19, 'crumble': -17}
for k, slots in V.items():
  for s, takes in slots.items():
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
print('built', sum(len(t) for v in V.values() for t in v.values()))

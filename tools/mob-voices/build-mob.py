# Build the critter voices from earshot's real-recording parts (snd/parts): pitch up (cute, small), trim, layer, level.
# python3 build-mob.py <outdir>   -> <kind>-<slot>-<take>.wav (mono 22.05 kHz)
import subprocess, sys, os
P = 'snd/parts/'; OUT = sys.argv[1] if len(sys.argv) > 1 else 'snd/new'; os.makedirs(OUT, exist_ok=True)
# layer = (part, rate, start s, dur s, delay ms, gain dB)
def L(f, r=1, ss=0, d=None, at=0, g=0): return (f, r, ss, d, at, g)
V = {
 'jelly': {
  'move':   [[L('bubble_1',1.15), L('kiss_1',1.5,0,None,20,-6)], [L('bubble_3',1.3), L('kiss_2',1.6,0,None,25,-6)]],
  'attack': [[L('squeak_toy_1',1.35,0,.32), L('kiss_1',1.4,0,None,0,-4)], [L('squeak_toy_3',1.45,0,.3), L('kiss_3',1.5,0,None,0,-4)]],
  'ouch':   [[L('squeak_toy_2',1.2,0,.3)], [L('squeak_toy_4',1.25,0,.3)]],
  'die':    [[L('straw_1',1.3,.35,.55,0,-3), L('bubble_2',1.2,0,None,40), L('bubble_4',1.5,0,None,170,-2), L('bubble_1',1.9,0,None,300,-4)],
             [L('straw_2',1.3,.3,.55,0,-3), L('bubble_3',1.25,0,None,40), L('bubble_2',1.6,0,None,160,-2), L('bubble_4',2.0,0,None,290,-4)]]},
 'moss': {
  'move':   [[L('rustle_3',1.3,.05,.28)], [L('rustle_2',1.35,.1,.28)]],
  'attack': [[L('croak_2',1.25,.015,.5), L('rustle_1',1.3,.2,.3,30,-6)], [L('croak_2',1.35,.015,.5), L('rustle_3',1.3,.05,.3,30,-6)]],
  'ouch':   [[L('whimper_1',1.35,.267,.29)], [L('whimper_1',1.45,.267,.29)]],
  'die':    [[L('whimper_1',1.25,.267,.29), L('rustle_1',1.1,.15,.5,120,-2), L('pop_mouth_2',1.2,0,None,380,-1)],
             [L('whimper_1',1.15,.267,.29), L('rustle_2',1.1,.1,.5,120,-2), L('pop_mouth_3',1.2,0,None,380,-1)]]},
 'beetle': {
  'move':   [[L('tap_finger_2',2.0,0,.12), L('tap_finger_2',2.3,0,.12,70,-3)], [L('tap_finger_2',2.2,0,.12), L('tap_finger_2',2.0,0,.12,60,-3)]],
  'attack': [[L('knuckles_2',1.6,.2,.2), L('chirp_1',1.0,1.554,.33,110,-2)], [L('knuckles_2',1.8,.2,.2), L('chirp_1',1.1,1.171,.33,100,-2)]],
  'ouch':   [[L('squeak_toy_1',1.9,0,.22)], [L('squeak_toy_3',1.95,0,.22)]],
  'die':    [[L('squeak_mouse_1',1.5,0,.3), L('dice_2',1.6,.05,.5,150,-3)], [L('squeak_mouse_3',1.55,0,.3), L('dice_1',1.6,.05,.5,150,-3)]]},
 'spiky': {
  'move':   [[L('twigs_step_3',1.4,.03,.25)], [L('twigs_step_2',1.45,.03,.25)]],
  'attack': [[L('croak_1',1.6,.323,.45)], [L('croak_2',1.65,.3,.45)]],
  'ouch':   [[L('squeak_toy_2',1.5,0,.25)], [L('squeak_toy_4',1.55,0,.25)]],
  'die':    [[L('squeak_toy_2',1.4,0,.22), L('bubblewrap_1',1.2,0,None,120), L('bubblewrap_3',1.35,0,None,200,-1), L('bubblewrap_2',1.5,0,None,270,-2), L('bubblewrap_4',1.7,0,None,350,-3)],
             [L('squeak_toy_4',1.45,0,.22), L('bubblewrap_2',1.25,0,None,120), L('bubblewrap_4',1.4,0,None,190,-1), L('bubblewrap_1',1.55,0,None,265,-2), L('bubblewrap_3',1.75,0,None,340,-3)]]},
 'bonelet': {
  'move':   [[L('knock_hollow_1',1.7), L('knock_hollow_2',1.9,0,None,90,-3)], [L('knock_hollow_3',1.8), L('knock_hollow_4',1.6,0,None,85,-3)]],
  'attack': [[L('knock_hollow_1',1.6,0,None,0,-12), L('laugh_2',1.15,.495,.99,80,0)], [L('knock_hollow_2',1.7,0,None,0,-12), L('laugh_2',1.15,2.638,.69,80,0)]],
  'ouch':   [[L('knock_hollow_2',1.4,0,None,0,-9), L('squeak_toy_2',1.3,0,.28,15,0)], [L('knock_hollow_4',1.5,0,None,0,-9), L('squeak_toy_4',1.35,0,.28,15,0)]],
  'die':    [[L('squeak_toy_2',1.1,0,.3), L('dice_1',1.3,.0,.7,140,0), L('knock_hollow_3',1.3,0,None,520,-4)], [L('squeak_toy_4',1.1,0,.3), L('dice_2',1.3,0,.6,140,0), L('knock_hollow_1',1.3,0,None,480,-4)]]},
 'frost': {
  'move':   [[L('snow_step_2',1.4,.08,.22), L('bubble_2',1.5,0,None,20,-8)], [L('snow_step_3',1.45,0,.22), L('bubble_4',1.6,0,None,20,-8)]],
  'attack': [[L('squeak_toy_1',1.55,0,.3), L('kiss_2',1.7,0,None,0,-4)], [L('squeak_toy_3',1.65,0,.28), L('kiss_1',1.8,0,None,0,-4)]],
  'ouch':   [[L('squeak_toy_2',1.5,0,.25)], [L('squeak_toy_4',1.55,0,.25)]],
  'die':    [[L('snow_step_1',1.2,0,.3), L('bubble_2',1.4,0,None,90), L('bubble_4',1.8,0,None,200,-2), L('bubble_1',2.2,0,None,310,-4)],
             [L('snow_step_3',1.2,0,.3), L('bubble_3',1.45,0,None,90), L('bubble_2',1.85,0,None,190,-2), L('bubble_4',2.25,0,None,300,-4)]]}}
LUFS = {'move': -22, 'attack': -17, 'ouch': -17, 'die': -16}
for k, slots in V.items():
  for s, takes in slots.items():
    for t, layers in enumerate(takes, 1):
      args, fl = ['ffmpeg','-v','error','-y'], []
      for i, (f, r, ss, d, at, g) in enumerate(layers):
        args += ['-i', P + f + '.wav']
        ch = f'[{i}:a]aformat=channel_layouts=mono,aresample=44100,atrim=start={ss}' + (f':duration={d}' if d else '') + ',asetpts=PTS-STARTPTS'
        if d: ch += f',afade=t=out:st={max(0,d-.06):.3f}:d=0.06'
        ch += f',afade=t=in:d=0.004,asetrate={44100*r:.0f},aresample=44100,volume={g}dB,adelay={at}:all=1[a{i}]'; fl.append(ch)
      n = len(layers); mix = ''.join(f'[a{i}]' for i in range(n)) + (f'amix=inputs={n}:normalize=0:duration=longest' if n > 1 else 'anull')
      fl.append(mix + f',loudnorm=I={LUFS[s]}:TP=-1.5:LRA=11,aresample=22050,silenceremove=stop_periods=1:stop_threshold=-55dB:stop_duration=0.05[o]')
      subprocess.run(args + ['-filter_complex', ';'.join(fl), '-map', '[o]', '-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le', f'{OUT}/{k}-{s}-{t}.wav'], check=True)
print('built', sum(len(t) for v in V.values() for t in v.values()))

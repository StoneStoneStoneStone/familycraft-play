import json,subprocess,re,sys,os
S=os.path.dirname(os.path.abspath(__file__)); OUT='/Users/familyjourney/Documents/game/familycraft-play/music/voice/bonebud'
os.makedirs(OUT,exist_ok=True)
b=int(sys.argv[1]); src=f'{S}/vo/b{b:02d}.mp3'; batch=json.load(open(f'{S}/voice-batches.json'))[b]; n=len(batch)
log=subprocess.run(['ffmpeg','-i',src,'-af','silencedetect=n=-40dB:d=0.45','-f','null','-'],capture_output=True,text=True).stderr
st=[float(x) for x in re.findall(r'silence_start: ([0-9.]+)',log)]; en=[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',log)]
gaps=[(e-s,s,e) for s,e in zip(st,en) if s>0.2]
dur=float(subprocess.run(['ffprobe','-v','0','-show_entries','format=duration','-of','csv=p=0',src],capture_output=True,text=True).stdout)
gaps=[g for g in gaps if g[2]<dur-0.1]
if len(gaps)<n-1: print(f'BATCH {b}: only {len(gaps)} gaps for {n} lines -> FAIL'); sys.exit(1)
gaps=sorted(sorted(gaps,reverse=True)[:n-1],key=lambda g:g[1])
cuts=[0]+[ (s+e)/2 for _,s,e in gaps]+[dur]
for i,(stem,text) in enumerate(batch):
  a,z=cuts[i],cuts[i+1]
  subprocess.run(['ffmpeg','-y','-v','error','-ss',f'{a:.3f}','-to',f'{z:.3f}','-i',src,'-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,adelay=40,apad=pad_dur=0.12,loudnorm=I=-16:TP=-1.5','-ar','44100','-ac','1','-b:a','96k',f'{OUT}/{stem}.mp3'],check=True)
print(f'BATCH {b}: ok {n} clips ({len(gaps)} gaps)')

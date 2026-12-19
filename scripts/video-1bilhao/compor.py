import json, re, subprocess, sys, numpy as np, soundfile as sf
import os
S=os.environ["VIDEO_DIR"]
lines=json.load(open(f"{S}/voice/lines.json"))
starts=[0,3.63,7.05,10.96,13.71,18.02,23.06]; durs=[3.63,3.42,3.91,2.75,4.31,5.04,5.55]; total=sum(durs)
LEAD=0.2
# 1) narration track on the scene timeline
SR=24000; track=np.zeros(int((total+0.5)*SR),dtype=np.float32)
for i,l in enumerate(lines):
    x,sr=sf.read(f"{S}/voice/{l['sourceId']}.wav",dtype="float32"); assert sr==SR
    o=int((starts[i]+LEAD)*SR); track[o:o+len(x)]+=x
sf.write(f"{S}/out/narration.wav",track,SR)
# 2) captions: 2-3 word chunks, timed by character share of the spoken audio
def chunks(text):
    w=text.split(); out=[]; i=0
    while i<len(w):
        n=3 if len(w)-i not in (4,) else 2
        out.append(" ".join(w[i:i+n])); i+=n
    return out
def ts(t): h=int(t//3600); m=int(t%3600//60); s=t%60; return f"{h}:{m:02d}:{s:05.2f}"
ev=[]
for i,l in enumerate(lines):
    cs=chunks(l["text"]); weights=[len(c)+1 for c in cs]; tot=sum(weights); t=starts[i]+LEAD
    for c,wt in zip(cs,weights):
        d=l["seconds"]*wt/tot
        ev.append(("Cap",t,t+d,c)); t+=d
    # keep the last chunk until the scene ends
    k=len(ev)-1; ev[k]=("Cap",ev[k][1],starts[i]+durs[i]-0.05,ev[k][3])
# on-screen numbers (secondary labels, yellow, upper third)
lab=lambda i,a,b,txt: ev.append(("Num",starts[i]+durs[i]*a,starts[i]+durs[i]*b,txt))
lab(1,.45,1.0,"R$ 1.000.000.000")
lab(3,.0,1.0,"10.000.000 de notas")
lab(4,.0,.4,"Nota de R$ 100")
lab(4,.4,1.0,"15,6 cm de largura")
lab(4,.62,1.0,"15,6 cm de largura\\N7 cm de altura")
lab(5,.35,1.0,"≈ 109.200 m² = 15,3 campos\\N1 campo = 105 × 68 m")
ass=f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Poppins,92,&H00FFFFFF,&H000000FF,&H00201015,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,2,60,60,380,1
Style: Num,Poppins,66,&H0030D0FA,&H000000FF,&H00201015,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,8,60,60,230,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
# a replaced label must not overlap the previous one in the same scene
ev.sort(key=lambda e:(e[0],e[1]))
fixed=[]
for e in ev:
    if e[0]=="Num" and fixed and fixed[-1][0]=="Num" and fixed[-1][2]>e[1]:
        p=fixed[-1]; fixed[-1]=("Num",p[1],e[1],p[3])
    fixed.append(e)
for st,a,b,txt in sorted(fixed,key=lambda e:e[1]):
    ass+=f"Dialogue: 0,{ts(a)},{ts(b)},{st},,0,0,0,,{txt}\n"
open(f"{S}/out/captions.ass","w").write(ass)
# 3) mux: frames + voice, dip to black at the "Mas..." turn (start of scene 3), captions, 1080x1920
dip=starts[2]
vf=(f"eq=brightness='-(1-min(1,abs(t-{dip})/0.18))':eval=frame,"
    f"scale=1080:1920:flags=lanczos,subtitles={S}/out/captions.ass:fontsdir=/usr/share/fonts/truetype/google-fonts")
out=sys.argv[1]
cmd=["ffmpeg","-y","-hide_banner","-loglevel","error","-framerate","24","-i",f"{S}/out/frames/f%05d.jpg","-i",f"{S}/out/narration.wav",
     "-vf",vf,"-af","apad,loudnorm=I=-14:TP=-1.5","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p",
     "-c:a","aac","-b:a","192k","-t",f"{total:.2f}","-movflags","+faststart",out]
subprocess.run(cmd,check=True); print("ok",out,round(total,2))

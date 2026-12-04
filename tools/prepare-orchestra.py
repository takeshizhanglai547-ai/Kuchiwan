"""Make the compact embedded PCM bank from the pinned CC0 source WAV files.
Usage: python tools/prepare-orchestra.py <directory-with-original-wavs>
No downloads at build/runtime. Source URLs and hashes live in the manifest.
"""
import array,base64,hashlib,json,math,re,shutil,struct,sys,wave
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
source=Path(sys.argv[1]).resolve()
selection_file=source.parent/'vsco-selected.json'
if not selection_file.exists():selection_file=ROOT/'inu25d/assets/audio/orchestra-manifest.json'
selection=json.loads(selection_file.read_text(encoding='utf-8'))
dest=ROOT/'inu25d/assets/audio';dest.mkdir(parents=True,exist_ok=True)
bank={};manifest={'library':'VSCO 2 Community Edition','authors':'Sam Gossner & Simon Dalzell; sample cutting by Elan Hickler/Soundemote','license':'CC0-1.0','source':'https://github.com/sgossner/VSCO-2-CE','commit':selection['commit'],'sampleRate':22050,'processing':'Mono, DC removal, short attack trim, 3-tap anti-alias downsample, peak normalization, 80ms loop crossfade, 16-bit PCM. Harp is a 2.0s one-shot.','samples':[]}
notes={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
for r in selection['samples']:
    path=source/r['file'];raw=path.read_bytes();assert hashlib.sha256(raw).hexdigest()==r['sourceSha256']
    with wave.open(str(path),'rb')as w:
        channels,width,rate=w.getnchannels(),w.getsampwidth(),w.getframerate();data=w.readframes(w.getnframes())
    assert rate==44100 and width in [2,3]
    frames=[]
    for i in range(0,len(data),channels*width):
        vals=[int.from_bytes(data[i+c*width:i+(c+1)*width],'little',signed=True)/(2**(width*8-1)) for c in range(channels)]
        frames.append(sum(vals)/channels)
    # Locate the instrument attack without retaining the preceding room silence.
    rms=[math.sqrt(sum(x*x for x in frames[i:i+882])/882)for i in range(0,min(len(frames),44100),882)]
    threshold=max(rms)*.18;onset=next((i*882 for i,x in enumerate(rms)if x>threshold),0);onset=max(0,onset-220)
    values=[(frames[i-1]+2*frames[i]+frames[i+1])*.25 for i in range(max(1,onset),min(len(frames)-1,onset+88200),2)]
    mean=sum(values)/len(values);values=[x-mean for x in values];scale=.63/max(abs(x)for x in values);values=[x*scale for x in values]
    match=re.search(r'_([A-G])(#?)(\d)_',r['file']);assert match,r['file']
    # Library naming is C3=middle C (MIDI60), confirmed from actual fundamentals.
    base=(int(match[3])+2)*12+notes[match[1]]+(1 if match[2]else 0)
    if r['instrument']=='harp':base-=12  # Harp filenames use scientific pitch (C4=60).
    expected=440*2**((base-69)/12);center=round(22050/expected);a=values[11025:13073]
    costs=[]
    for lag in range(max(2,round(center*.8)),round(center*1.2)+1):
        costs.append((sum((a[i]-a[i+lag])**2 for i in range(len(a)-lag))/(len(a)-lag),lag))
    best=min(costs)[1];measured=22050/best;assert abs(math.log2(measured/expected))<.13,(r['file'],base,measured)
    sustained=r['instrument']!='harp';start,end=(.5,1.8)if sustained else(0,len(values)/22050)
    if sustained:
        n=round(end*22050);values=values[:n];fade=1764;ls=round(start*22050)
        for i in range(fade):
            u=(i+.5)/fade;values[n-fade+i]=values[n-fade+i]*(1-u)+values[ls-fade+i]*u
    else:
        fade=round(.12*22050)
        for i in range(fade):values[-fade+i]*=1-i/fade
    for i in range(110):values[i]*=i/110
    pcm=struct.pack('<'+'h'*len(values),*(round(max(-.999,min(.999,x))*32767)for x in values))
    bank.setdefault(r['instrument'],[]).append({'base':base,'rate':22050,'loopStart':start,'loopEnd':end,'pcm':base64.b64encode(pcm).decode('ascii')})
    manifest['samples'].append({**r,'base':base,'measuredFundamental':round(measured,2),'processedSha256':hashlib.sha256(pcm).hexdigest(),'frames':len(values),'loopStart':start,'loopEnd':end})
for rows in bank.values():rows.sort(key=lambda r:r['base'])
(dest/'orchestra-bank.json').write_text(json.dumps(bank,separators=(',',':')),encoding='utf-8')
(dest/'orchestra-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
shutil.copyfile(source/'LICENSE',dest/'VSCO-CC0-LICENSE.txt')
print('Prepared',len(manifest['samples']),'recordings;', (dest/'orchestra-bank.json').stat().st_size,'bytes')

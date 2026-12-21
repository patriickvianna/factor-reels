# Mede a fluidez do movimento da câmera/cena (GUT #328, PTK 21/12): fluxo óptico na faixa do meio (sem títulos e legenda).
# Uso: python3 render/fluidez.py video.mp4 [--regua]
#   trancos = quadros em que o movimento muda de repente (inclui os cortes de tomada de verdade).
#   Régua: no máximo 0,6 tranco por segundo (antes: ~2 a 4 por segundo nos Reels tremidos; câmera suave: ~0,3).
import cv2, numpy as np, sys, json
def medir(f, y0=0.40, y1=0.78):
    cap=cv2.VideoCapture(f); prev=None; vs=[]
    while True:
        ok,fr=cap.read()
        if not ok: break
        h=fr.shape[0]; g=cv2.cvtColor(fr[int(h*y0):int(h*y1)],cv2.COLOR_BGR2GRAY); g=cv2.resize(g,(g.shape[1]//4,g.shape[0]//4),interpolation=cv2.INTER_AREA)
        if prev is not None:
            fl=cv2.calcOpticalFlowFarneback(prev,g,None,0.5,3,15,3,5,1.2,0)
            vs.append(np.median(fl.reshape(-1,2),axis=0))
        prev=g
    v=np.array(vs)                      # px/quadro (em 1/4 da resolução)
    vel=np.linalg.norm(v,axis=1)
    jerk=np.linalg.norm(np.diff(v,axis=0),axis=1)   # mudança brusca de um quadro pro outro
    cortes=jerk>4                                    # cortes de tomada (troca de cena) não contam
    j=jerk[~cortes]
    inv=int(np.sum((np.einsum('ij,ij->i',v[1:],v[:-1])<0)&(vel[1:]>0.15)&(vel[:-1]>0.15)))
    return {"quadros":len(v)+1,"vel_media":round(float(vel.mean()),3),"tranco_medio":round(float(j.mean()),3),"tranco_p95":round(float(np.percentile(j,95)),3),"inversoes":inv,"cortes":int(cortes.sum())}
LIMITE = 0.6  # trancos por segundo
if __name__=="__main__":
    regua = "--regua" in sys.argv
    ruim = False
    for f in [a for a in sys.argv[1:] if not a.startswith("--")]:
        r = medir(f); r["trancos_por_s"] = round(r["cortes"] / (r["quadros"] / 30), 2)
        r["fluidez"] = "ok" if r["trancos_por_s"] <= LIMITE else "REPROVA: câmera aos trancos"
        ruim |= r["trancos_por_s"] > LIMITE
        print(f, json.dumps(r, ensure_ascii=False))
    sys.exit(1 if (regua and ruim) else 0)

# Reference: the user's GhPython 'build' logic, Rhino-free (2D u, v), to compare segments and loads
import json, sys
def build(u, v, P, Infl=0.2):
    n=len(u); gaps=n-3; Infl=[Infl]*max(gaps,1)
    segs=[(u[0],u[1],u[1],v[1],(v[0]-v[1])/(u[0]-u[1])**2)]
    for g,i in enumerate(range(1,n-2)):
        x1,y1,x2,y2=u[i],v[i],u[i+1],v[i+1]; L,dy,r=x2-x1,y2-y1,Infl[g]
        if abs(dy)<1e-12: segs.append((x1,x2,x1,y1,0.0)); continue
        xi=x1+r*L if y1>y2 else x2-r*L; d1,d2=xi-x1,x2-xi
        segs.append((x1,xi,x1,y1,dy/(d1*L))); segs.append((xi,x2,x2,y2,-dy/(d2*L)))
    segs.append((u[-2],u[-1],u[-2],v[-2],(v[-1]-v[-2])/(u[-1]-u[-2])**2))
    w=[2*s[4]*P for s in segs]
    V0=P*2*segs[0][4]*(segs[0][0]-segs[0][2]); V1=-P*2*segs[-1][4]*(segs[-1][1]-segs[-1][2])
    return [(s[0],s[1],ww) for s,ww in zip(segs,w)], V0, V1
case=json.load(open('pt_case.json'))
segs,V0,V1=build(case['u'],case['v'],case['P'],case['infl'])
print(json.dumps({'segs':segs,'V0':V0,'V1':V1}))

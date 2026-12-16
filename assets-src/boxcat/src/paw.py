"""Giant 3D stomp paw (차원 발 내려찍기): leg comes down from above, sole + toe beans toward viewer."""
import numpy as np
from sdf import Scene, render, rot_x, sd_ellipsoid, sd_capsule
MATS=[((246,162,82),0.15),((255,238,214),0.15),((255,150,170),0.35)]
S=Scene()
T=lambda p: rot_x(p-np.array([0,0.8,0]),-0.35)
S.add(lambda p: sd_capsule(T(p),(0,0.3,-0.25),(0,4.0,-0.7),0.6),0)
S.add(lambda p: sd_ellipsoid(T(p),np.zeros(3),np.array([0.85,0.62,0.62])),0)
S.add(lambda p: sd_ellipsoid(T(p),np.array([0,-0.12,0.5]),np.array([0.34,0.26,0.16])),2)
for x,y in ((-0.5,0.2),(-0.18,0.36),(0.18,0.36),(0.5,0.2)):
    S.add(lambda p,x=x,y=y: sd_ellipsoid(T(p),np.array([x,y,0.44]),np.array([0.14,0.16,0.12])),2)
img=render(S,MATS,size=256,ss=2,cam=(0.8,1.6,6.5),target=(0,1.3,0),fov=0.34,light=(-0.5,0.8,1.0))
img.save('out/stomp_paw.png')

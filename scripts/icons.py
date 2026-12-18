import sys, cairocffi as cairo
out = sys.argv[1]
COLS = [(0x2f,0x6f,0xe4),(0x8a,0x4f,0xd6),(0xdd,0x8a,0x1a),(0xd6,0x3f,0x6c)]
def draw(size, scale, path, rounded):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size); c = cairo.Context(s)
    c.set_source_rgb(0x1a/255,0x22/255,0x38/255)
    if rounded:
        r=size*0.22; c.new_sub_path()
        c.arc(size-r,r,r,-1.5708,0); c.arc(size-r,size-r,r,0,1.5708); c.arc(r,size-r,r,1.5708,3.1416); c.arc(r,r,r,3.1416,4.7124); c.close_path(); c.fill()
    else:
        c.paint()
    w = size*scale; x0=(size-w)/2; gap=w*0.07; bw=(w-3*gap)/4
    base = size/2 + w*0.27
    heights=[0.34,0.5,0.62,0.74]
    for i,(col,h) in enumerate(zip(COLS,heights)):
        x=x0+i*(bw+gap); hh=w*h; y=base-hh; r=bw/2
        c.set_source_rgb(*[v/255 for v in col])
        c.new_sub_path(); c.arc(x+r,y+r,r,3.1416,0); c.line_to(x+bw,base); c.line_to(x,base); c.close_path(); c.fill()
    # today tick line under the bars
    c.set_source_rgb(1,1,1); c.rectangle(x0, base+w*0.06, w, w*0.045); c.fill()
    s.write_to_png(path)
draw(180,0.56,f'{out}/apple-touch-icon.png',False)
draw(192,0.56,f'{out}/icon-192.png',True)
draw(512,0.56,f'{out}/icon-512.png',True)
draw(512,0.46,f'{out}/icon-maskable-512.png',False)
draw(64,0.6,f'{out}/favicon-64.png',True)

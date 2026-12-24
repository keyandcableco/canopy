// Canopy — tools/card-window.c: lets a real Chrome window draw on the NVIDIA card of a Bumblebee laptop. serve.py builds it once and puts it in front of the bridge (primus) that optirun uses.
//
// Why: Chrome picks the kind of window (its X "visual") from the desktop's own graphics, the Intel chip, and asks the 3D driver for a framebuffer with that visual's number. optirun's driver
// answers with the numbers of the hidden desktop on the NVIDIA card, none matches ("Invalid visual ID requested"), and Chrome gives up on 3D altogether. A hidden (headless) Chrome never asks,
// which is why pictures and tests always worked.
// What it does: stands in for libGL.so.1, hands every call on to primus, and changes two answers. Chrome's first question lists framebuffers and looks for its number: it is given the same good
// one (8 bits each for red, green, blue and alpha, 24 depth, 8 stencil) once for every visual this desktop has, each time under the next number, so where it stops tells which it wanted.
// From then on that framebuffer goes by that number. Nothing on the system is changed. Found and tested with Chrome 159, driver 535.309, 2026-12-24.
//   gcc -shared -fPIC -O2 -o libGL.so.1 card-window.c -Wl,-soname,libGL.so.1 -l:libX11.so.6
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <GL/glx.h>
#define PRIMUS "/usr/lib/x86_64-linux-gnu/primus/libGL.so.1"

typedef void (*fn)(void);
static int (*attrib)(Display *, GLXFBConfig, int, int *);
static fn (*proc)(const GLubyte *);
static GLXFBConfig *(*choose)(Display *, int, const int *, int *);
static VisualID *list, asked;           // the desktop's visuals; the one Chrome wants, once known
static int count, at, asking;

static void init(void) {
  if (proc) return;
  void *r = dlopen(PRIMUS, RTLD_NOW | RTLD_LOCAL);
  if (!r) { fprintf(stderr, "card-window: %s\n", dlerror()); abort(); }
  attrib = dlsym(r, "glXGetFBConfigAttrib"); choose = dlsym(r, "glXChooseFBConfig"); proc = dlsym(r, "glXGetProcAddressARB");
  if (!attrib || !choose || !proc) { fprintf(stderr, "card-window: this is not the primus it knows\n"); abort(); }
}
static int get(Display *d, GLXFBConfig c, int a) { int v = 0; attrib(d, c, a, &v); return v; }
static int good(Display *d, GLXFBConfig c) {
  return get(d, c, GLX_VISUAL_ID) && get(d, c, GLX_RED_SIZE) == 8 && get(d, c, GLX_ALPHA_SIZE) == 8 && get(d, c, GLX_DEPTH_SIZE) == 24 && get(d, c, GLX_STENCIL_SIZE) == 8
    && get(d, c, GLX_DOUBLEBUFFER) && !get(d, c, GLX_SAMPLES);
}

GLXFBConfig *glXChooseFBConfig(Display *d, int screen, const int *want, int *n) {
  init(); GLXFBConfig *r = choose(d, screen, want, n), g = 0; asking = 0;
  if (asked || !r) return r;
  for (int j = 0; j < *n && !g; j++) if (good(d, r[j])) g = r[j];
  if (!g) return r;
  if (!list) {
    XVisualInfo t; int k = 0; t.class = TrueColor; XVisualInfo *v = XGetVisualInfo(d, VisualClassMask, &t, &k);
    if (!v || !(list = malloc(sizeof *list * k))) return r;
    for (int j = 0; j < k; j++) list[count++] = v[j].visualid;
    XFree(v);
  }
  GLXFBConfig *o = malloc(sizeof *o * count); if (!o) return r;          // Chrome gives it back with XFree, which is free()
  for (int j = 0; j < count; j++) o[j] = g;
  XFree(r); *n = count; at = 0; asking = 1; return o;
}
int glXGetFBConfigAttrib(Display *d, GLXFBConfig c, int a, int *v) {
  init();
  if (asking && a == GLX_VISUAL_ID && at < count) { *v = asked = list[at++]; return Success; }
  asking = 0; int r = attrib(d, c, a, v);
  if (a == GLX_VISUAL_ID && asked && good(d, c)) *v = asked;
  return r;
}
fn glXGetProcAddressARB(const GLubyte *name) {
  init(); const char *s = (const char *)name;
  if (!strcmp(s, "glXGetFBConfigAttrib")) return (fn)glXGetFBConfigAttrib;
  if (!strcmp(s, "glXChooseFBConfig")) return (fn)glXChooseFBConfig;
  return proc(name);
}
fn glXGetProcAddress(const GLubyte *name) { return glXGetProcAddressARB(name); }

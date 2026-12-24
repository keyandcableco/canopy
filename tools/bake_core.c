/* Canopy bake: the two slow loops, compiled by bake_core.py with gcc and called through ctypes.
   simplify(): fewer triangles by folding vertices onto neighbours that stay as they are (so uv, normal and colour stay true), cheapest first by quadric error,
               with open edges (a leaf's outline) and uv seams kept in line. Same idea as meshoptimizer's.
   raster():   a small orthographic rasteriser with a cut-out test: the triangle and the place on it nearest the eye, for every sample. */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define K 5 /* attributes: u, v, nx, ny, nz, already scaled to metres of error */
typedef struct { double a[6], b[3], c; } Quad;
typedef struct { Quad q; double g[K][4], w; } AQuad;
typedef struct { float cost; int a, b, wa[2], wb[2], n; } Cand;

static void q_add(Quad *q, const Quad *r) { for (int i = 0; i < 6; i++) q->a[i] += r->a[i]; for (int i = 0; i < 3; i++) q->b[i] += r->b[i]; q->c += r->c; }
static void q_plane(Quad *q, const double *n, double d, double w) {
  q->a[0] += w * n[0] * n[0]; q->a[1] += w * n[1] * n[1]; q->a[2] += w * n[2] * n[2]; q->a[3] += w * n[0] * n[1]; q->a[4] += w * n[0] * n[2]; q->a[5] += w * n[1] * n[2];
  q->b[0] += w * n[0] * d; q->b[1] += w * n[1] * d; q->b[2] += w * n[2] * d; q->c += w * d * d; }
static double q_at(const Quad *q, const float *p) { double x = p[0], y = p[1], z = p[2];
  return q->a[0] * x * x + q->a[1] * y * y + q->a[2] * z * z + 2 * (q->a[3] * x * y + q->a[4] * x * z + q->a[5] * y * z) + 2 * (q->b[0] * x + q->b[1] * y + q->b[2] * z) + q->c; }
static void sub(const float *a, const float *b, double *o) { for (int i = 0; i < 3; i++) o[i] = (double)a[i] - b[i]; }
static void cross(const double *a, const double *b, double *o) { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; }
static double dot(const double *a, const double *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static int by_cost(const void *x, const void *y) { float a = ((const Cand *)x)->cost, b = ((const Cand *)y)->cost; return a < b ? -1 : a > b; }

/* weld[v]: the first vertex in the same place. idx is changed in place; gives back the triangles left */
int simplify(int nv, const float *pos, const float *attr, const int *weld, int nt, int *idx, int target, double max_err, double border_w) {
  Quad *Q = calloc(nv, sizeof(Quad)); AQuad *A = calloc(nv, sizeof(AQuad));
  int *remap = malloc(sizeof(int) * nv), *start = malloc(sizeof(int) * (nv + 1)), *adj = malloc(sizeof(int) * nt * 3); char *lock = malloc(nv), *kind = malloc(nv);
  Cand *cand = malloc(sizeof(Cand) * nt * 3); unsigned char *ek = malloc(nt * 3);
  for (int t = 0; t < nt; t++) {
    const int *f = idx + t * 3; const float *p0 = pos + f[0] * 3, *p1 = pos + f[1] * 3, *p2 = pos + f[2] * 3; double e1[3], e2[3], n[3]; sub(p1, p0, e1); sub(p2, p0, e2); cross(e1, e2, n);
    double len = sqrt(dot(n, n)), ar = len / 2; if (len < 1e-20) continue; for (int i = 0; i < 3; i++) n[i] /= len;
    double P0[3] = {p0[0], p0[1], p0[2]}; Quad q; memset(&q, 0, sizeof q); q_plane(&q, n, -dot(n, P0), ar); for (int k = 0; k < 3; k++) q_add(&Q[weld[f[k]]], &q);
    double d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), den = d11 * d22 - d12 * d12; if (den < 1e-30) continue;
    AQuad aq; memset(&aq, 0, sizeof aq); aq.w = ar;
    for (int k = 0; k < K; k++) { double s0 = attr[f[0] * K + k], s1 = attr[f[1] * K + k] - s0, s2 = attr[f[2] * K + k] - s0, x = (s1 * d22 - s2 * d12) / den, y = (s2 * d11 - s1 * d12) / den, g[3];
      for (int i = 0; i < 3; i++) g[i] = x * e1[i] + y * e2[i]; double d = s0 - dot(g, P0); q_plane(&aq.q, g, d, ar); for (int i = 0; i < 3; i++) aq.g[k][i] = g[i] * ar; aq.g[k][3] = d * ar; }
    for (int k = 0; k < 3; k++) { AQuad *o = &A[f[k]]; q_add(&o->q, &aq.q); o->w += ar; for (int i = 0; i < K; i++) for (int j = 0; j < 4; j++) o->g[i][j] += aq.g[i][j]; }
  }
  int first = 1;
  for (int pass = 0; pass < 200 && nt > target; pass++) {
    /* triangles round each place */
    memset(start, 0, sizeof(int) * (nv + 1)); for (int i = 0; i < nt * 3; i++) start[weld[idx[i]] + 1]++; for (int i = 0; i < nv; i++) start[i + 1] += start[i];
    { int *fill = malloc(sizeof(int) * nv); memcpy(fill, start, sizeof(int) * nv); for (int i = 0; i < nt * 3; i++) adj[fill[weld[idx[i]]]++] = i / 3; free(fill); }
    /* what each edge is: 0 inside, 1 open, 2 seam, 3 tangled; then what each place is: 0 free, 1 on an open edge, 2 on a seam, 3 stays */
    int *nb = calloc(nv, sizeof(int)), *ns = calloc(nv, sizeof(int)), *w1 = malloc(sizeof(int) * nv), *nw = calloc(nv, sizeof(int)); char *bad = calloc(nv, 1); memset(w1, -1, sizeof(int) * nv);
    for (int i = 0; i < nt * 3; i++) { int v = idx[i], p = weld[v]; if (w1[p] < 0) { w1[p] = v; nw[p] = 1; } else if (w1[p] != v && nw[p] == 1) { nw[p] = 2; start[p] = start[p]; } }
    { int *w2 = malloc(sizeof(int) * nv); memset(w2, -1, sizeof(int) * nv); for (int i = 0; i < nt * 3; i++) { int v = idx[i], p = weld[v]; if (v != w1[p]) { if (w2[p] < 0) w2[p] = v; else if (w2[p] != v) nw[p] = 3; } } free(w2); }
    for (int t = 0; t < nt; t++) for (int e = 0; e < 3; e++) {
      int va = idx[t * 3 + e], vb = idx[t * 3 + (e + 1) % 3], a = weld[va], b = weld[vb], opp = 0, same = 0, seam = 0;
      for (int j = start[a]; j < start[a + 1]; j++) { int *f = idx + adj[j] * 3; for (int k = 0; k < 3; k++) { int x = f[k], y = f[(k + 1) % 3]; if (weld[x] == b && weld[y] == a) { opp++; if (x != vb || y != va) seam = 1; } if (weld[x] == a && weld[y] == b) same++; } }
      int k = (opp > 1 || same > 1) ? 3 : opp == 0 ? 1 : seam ? 2 : 0; ek[t * 3 + e] = k;
      if (k == 3) bad[a] = bad[b] = 1; if (k == 1) { nb[a]++; nb[b]++; } if (k == 2) { ns[a]++; ns[b]++; } /* a seam is seen from both sides, so it counts twice */
      if (first && (k == 1 || k == 2)) { /* a wall along the edge holds the outline in place */
        const float *p0 = pos + va * 3, *p1 = pos + vb * 3, *p2 = pos + idx[t * 3 + (e + 2) % 3] * 3; double d[3], h[3], n[3], m[3]; sub(p1, p0, d); sub(p2, p0, h); cross(d, h, n); cross(d, n, m); double l = sqrt(dot(m, m)), L2 = dot(d, d); if (l > 1e-20) { for (int i = 0; i < 3; i++) m[i] /= l; double P0[3] = {p0[0], p0[1], p0[2]}; Quad q; memset(&q, 0, sizeof q); q_plane(&q, m, -dot(m, P0), L2 * border_w * (k == 1 ? 1 : .3)); q_add(&Q[a], &q); q_add(&Q[b], &q); } }
    }
    first = 0;
    for (int p = 0; p < nv; p++) kind[p] = bad[p] ? 3 : (nb[p] == 0 && ns[p] == 0 && nw[p] == 1) ? 0 : (nb[p] == 2 && ns[p] == 0 && nw[p] == 1) ? 1 : (nb[p] == 0 && ns[p] == 4 && nw[p] == 2) ? 2 : 3;
    int nc = 0;
    for (int t = 0; t < nt; t++) for (int e = 0; e < 3; e++) {
      int k = ek[t * 3 + e], va = idx[t * 3 + e], vb = idx[t * 3 + (e + 1) % 3]; if (k == 3) continue; if (k != 1 && weld[va] > weld[vb]) continue; /* each edge once */
      Cand best; best.cost = 1e30f;
      for (int s = 0; s < 2; s++) { int x = s ? vb : va, y = s ? va : vb, a = weld[x], b = weld[y]; if (kind[a] == 3 || a == b || (kind[a] && kind[a] != k)) continue;
        Cand c; c.a = a; c.b = b; c.n = 1; c.wa[0] = x; c.wb[0] = y;
        if (kind[a] == 2) { /* the other side of the seam folds along with it */
          int ok = 0; for (int j = start[a]; j < start[a + 1] && !ok; j++) { int *f = idx + adj[j] * 3; for (int q = 0; q < 3; q++) { int u = f[q], w = f[(q + 1) % 3]; if (weld[u] == a && weld[w] == b && u != x) { c.wa[1] = u; c.wb[1] = w; ok = 1; } else if (weld[w] == a && weld[u] == b && w != x) { c.wa[1] = w; c.wb[1] = u; ok = 1; } } }
          if (!ok) continue; c.n = 2; }
        const float *pb = pos + y * 3; double err = q_at(&Q[a], pb);
        for (int j = 0; j < c.n; j++) { AQuad *o = &A[c.wa[j]]; const float *at = attr + c.wb[j] * K; double r = q_at(&o->q, pb); for (int i = 0; i < K; i++) r += o->w * at[i] * at[i] - 2 * at[i] * (o->g[i][0] * pb[0] + o->g[i][1] * pb[1] + o->g[i][2] * pb[2] + o->g[i][3]); err += r > 0 ? r : 0; }
        c.cost = err > 0 ? err : 0; if (c.cost < best.cost) best = c; }
      if (best.cost < 1e29f && best.cost <= max_err) cand[nc++] = best;
    }
    if (!nc) { free(nb); free(ns); free(w1); free(nw); free(bad); break; }
    qsort(cand, nc, sizeof(Cand), by_cost); memset(lock, 0, nv); for (int i = 0; i < nv; i++) remap[i] = i;
    int goal = (nt - target) / 2 + 1, done = 0; float lim = cand[goal < nc ? goal : nc - 1].cost * 1.5f;
    for (int i = 0; i < nc && done < goal; i++) {
      Cand *c = &cand[i]; if (c->cost > lim && done > goal / 10 + 1) break; int a = c->a, b = c->b; if (lock[a] || lock[b]) continue;
      /* the fold must not turn a triangle over, nor pinch the skin */
      int ok = 1, on_edge = 0, common = 0; const float *pb = pos + b * 3, *pa = pos + a * 3;
      for (int j = start[a]; j < start[a + 1] && ok; j++) { int *f = idx + adj[j] * 3, v[3], ia = -1; for (int k = 0; k < 3; k++) { v[k] = weld[remap[f[k]]]; if (v[k] == a) ia = k; }
        if (ia < 0 || v[0] == v[1] || v[1] == v[2] || v[0] == v[2]) continue; if (v[(ia + 1) % 3] == b || v[(ia + 2) % 3] == b) { on_edge++; continue; }
        const float *p1 = pos + v[(ia + 1) % 3] * 3, *p2 = pos + v[(ia + 2) % 3] * 3; double e[3], x[3], y[3], n0[3], n1[3]; sub(p2, p1, e); sub(pa, p1, x); sub(pb, p1, y); cross(e, x, n0); cross(e, y, n1);
        double l0 = dot(n0, n0), l1 = dot(n1, n1); if (dot(n0, n1) < .3 * sqrt(l0 * l1) || l1 < 1e-24) ok = 0; }
      if (ok) { int seen[128], ns2 = 0; for (int j = start[a]; j < start[a + 1]; j++) { int *f = idx + adj[j] * 3; for (int k = 0; k < 3; k++) { int v = weld[remap[f[k]]]; if (v == a || v == b) continue; int s = 0; for (int q = 0; q < ns2; q++) s |= seen[q] == v; if (!s && ns2 < 128) seen[ns2++] = v; } }
        char hit[128] = {0}; for (int j = start[b]; j < start[b + 1]; j++) { int *f = idx + adj[j] * 3; for (int k = 0; k < 3; k++) { int v = weld[remap[f[k]]]; for (int q = 0; q < ns2; q++) if (seen[q] == v) hit[q] = 1; } } for (int q = 0; q < ns2; q++) common += hit[q]; if (common > on_edge) ok = 0; }
      if (!ok) continue;
      for (int j = 0; j < c->n; j++) { remap[c->wa[j]] = c->wb[j]; AQuad *o = &A[c->wb[j]], *r = &A[c->wa[j]]; q_add(&o->q, &r->q); o->w += r->w; for (int x = 0; x < K; x++) for (int y = 0; y < 4; y++) o->g[x][y] += r->g[x][y]; }
      q_add(&Q[b], &Q[a]); lock[a] = lock[b] = 1; done += on_edge > 1 ? 1 : 1;
      if (kind[a] == 1) goal++; /* folding an outline removes one triangle, not two */
      if (goal > nc) goal = nc;
    }
    free(nb); free(ns); free(w1); free(nw); free(bad);
    int n = 0; for (int t = 0; t < nt; t++) { int a = remap[idx[t * 3]], b = remap[idx[t * 3 + 1]], c = remap[idx[t * 3 + 2]]; if (weld[a] == weld[b] || weld[b] == weld[c] || weld[a] == weld[c]) continue; idx[n * 3] = a; idx[n * 3 + 1] = b; idx[n * 3 + 2] = c; n++; }
    if (n == nt || !done) { nt = n; break; } nt = n;
  }
  free(Q); free(A); free(remap); free(start); free(adj); free(lock); free(kind); free(cand); free(ek); return nt;
}

/* xyz: sample x, sample y, nearness (bigger is nearer). alpha: every mip of an S x S cut-out one after the other (NULL: solid). tri is -1 where nothing is. */
void raster(int nt, const int *idx, const float *xyz, const float *uv, const uint8_t *alpha, int S, int cut, int W, int H, float *zb, int *tri, float *bar) {
  for (int i = 0; i < W * H; i++) { zb[i] = -1e30f; tri[i] = -1; }
  int levels = 0; size_t off[16]; if (alpha) { size_t o = 0; for (int s = S; s >= 1; s >>= 1) { off[levels++] = o; o += (size_t)s * s; } }
  for (int t = 0; t < nt; t++) {
    const float *a = xyz + idx[t * 3] * 3, *b = xyz + idx[t * 3 + 1] * 3, *c = xyz + idx[t * 3 + 2] * 3; double ar = (double)(b[0] - a[0]) * (c[1] - a[1]) - (double)(c[0] - a[0]) * (b[1] - a[1]); if (fabs(ar) < 1e-9) continue;
    float x0f = fminf(a[0], fminf(b[0], c[0])), x1f = fmaxf(a[0], fmaxf(b[0], c[0])), y0f = fminf(a[1], fminf(b[1], c[1])), y1f = fmaxf(a[1], fmaxf(b[1], c[1]));
    int x0 = (int)floorf(x0f), x1 = (int)ceilf(x1f), y0 = (int)floorf(y0f), y1 = (int)ceilf(y1f); if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > W - 1) x1 = W - 1; if (y1 > H - 1) y1 = H - 1;
    const float *ua = uv + idx[t * 3] * 2, *ub = uv + idx[t * 3 + 1] * 2, *uc = uv + idx[t * 3 + 2] * 2; int L = 0, s = S;
    if (alpha) { double ua2 = fabs((double)(ub[0] - ua[0]) * (uc[1] - ua[1]) - (double)(uc[0] - ua[0]) * (ub[1] - ua[1])) * S * S; double r = .5 * log2(ua2 / fabs(ar) + 1e-9); L = r > 0 ? (int)(r + .3) : 0; if (L > levels - 1) L = levels - 1; s = S >> L; }
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      double px = x + .5, py = y + .5, w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / ar, w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / ar, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      float z = w0 * a[2] + w1 * b[2] + w2 * c[2]; int i = y * W + x; if (z <= zb[i]) continue;
      if (alpha) { double u = (w0 * ua[0] + w1 * ub[0] + w2 * uc[0]) * s - .5, v = (w0 * ua[1] + w1 * ub[1] + w2 * uc[1]) * s - .5; int iu = (int)floor(u), iv = (int)floor(v); double fu = u - iu, fv = v - iv; const uint8_t *m = alpha + off[L];
        #define AT(X, Y) m[(size_t)(((Y) % s + s) % s) * s + (((X) % s + s) % s)]
        double q = (AT(iu, iv) * (1 - fu) + AT(iu + 1, iv) * fu) * (1 - fv) + (AT(iu, iv + 1) * (1 - fu) + AT(iu + 1, iv + 1) * fu) * fv; if (q < cut) continue; }
      zb[i] = z; tri[i] = t; bar[i * 2] = w1; bar[i * 2 + 1] = w2; }
  }
}

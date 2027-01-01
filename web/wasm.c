/* SPDX-License-Identifier: GPL-3.0-only */
/* The instrument (core/fm1_native.h) for the web app: fixed buffers the JavaScript side reads and writes. */
#include <emscripten/emscripten.h>
#include <string.h>
#include "fm1_native.h"

#define X EMSCRIPTEN_KEEPALIVE
static float lr[2 * FM1_BLOCK];
static uint8_t file[FM1_SAVE_SIZE + 1];
static char a[32], b[32];
static int n;

X float *w_lr(void) { fm1_run(lr); return lr; }
X uint8_t *w_file(void) { return file; }
X int w_file_size(void) { return (int)FM1_SAVE_SIZE; }
X char *w_a(void) { return a; }
X char *w_b(void) { return b; }
X int w_n(void) { return n; }
X void w_save(void) { fm1_save(file); }
X int w_load(int len) { return len < 0 || len > (int)sizeof file ? 0 : fm1_load(file, (size_t)len); }
X void w_boot(uint32_t r) { fm1_boot(r); }
X void w_button(int i, int d) { fm1_button(i, d); }
X void w_key(int i, int d) { fm1_key(i, d); }
X void w_turn(int e, int c) { fm1_turn(e, c); }
X void w_master(int v) { fm1_master(v); }
X void w_release(void) { fm1_release_all(); }
X const uint16_t *w_screen(void) { return fm1_screen(); }
X uint32_t w_screen_rev(void) { return fm1_screen_rev(); }
X uint32_t w_flash_rev(void) { return fm1_flash_rev(); }
X uint32_t w_lit_buttons(void) { return fm1_lit_buttons(); }
X uint32_t w_lit_keys(void) { return fm1_lit_keys(); }
X int w_playing(void) { fm1_status_t s; fm1_status(&s); return s.playing; }
X void w_enc_label(int e) { fm1_enc_label(e, a, b); }
X int w_enc_options(int e) { return fm1_enc_options(e, &n); }      /* w_n: the chosen one */
X void w_enc_option(int e, int j) { fm1_enc_option(e, j, a); }
X void w_key_label(int k) { fm1_key_label(k, a, &n); }             /* w_n: the octave */

import { ExamplePen, ReferenceItem } from '../types/msx';

export const EXAMPLE_PENS: ExamplePen[] = [
  {
    id: 'star-runner',
    title: 'Starfield Runner',
    mode: 'basic',
    category: 'Games',
    screenMode: 'SCREEN 2',
    description: 'Playable sprite dodger in high-resolution graphics with scrolling stars, asteroids, and PSG sound.',
    controls: 'Arrow keys or WASD to move · Space to restart after collision',
    code: `10 REM === MSXLab Starfield Runner ===
20 SCREEN 2,2 : COLOR 15,1,1 : CLS
30 ' Define 16x16 Spaceship sprite pattern 0
40 S0$=""
50 FOR I=0 TO 31 : READ A : S0$=S0$+CHR$(A) : NEXT I
60 SPRITE$(0)=S0$
70 ' Define 16x16 Asteroid sprite pattern 1
80 S1$=""
90 FOR I=0 TO 31 : READ A : S1$=S1$+CHR$(A) : NEXT I
100 SPRITE$(1)=S1$
110 ' Draw subtle starfield background
120 FOR I=1 TO 90
130   SX=INT(RND(1)*256) : SY=INT(RND(1)*192)
140   C=14 : IF I MOD 3 = 0 THEN C=15 ELSE IF I MOD 5 = 0 THEN C=7
150   PSET (SX,SY),C
160 NEXT I
170 PX=120 : PY=152 : SC=0 : HI=0
180 DIM EX(4),EY(4),EV(4)
190 FOR I=0 TO 3
200   EX(I)=INT(RND(1)*232)+4
210   EY(I)=-I*48-16
220   EV(I)=2+I
230 NEXT I
240 BEEP
250 ' Main game loop
260 D=STICK(0) : IF D=0 THEN D=STICK(1)
270 IF D=3 OR D=2 OR D=4 THEN PX=PX+5
280 IF D=7 OR D=6 OR D=8 THEN PX=PX-5
290 IF D=1 OR D=2 OR D=8 THEN PY=PY-4
300 IF D=5 OR D=4 OR D=6 THEN PY=PY+4
310 IF PX<4 THEN PX=4
320 IF PX>236 THEN PX=236
330 IF PY<40 THEN PY=40
340 IF PY>172 THEN PY=172
350 PUT SPRITE 0,(PX,PY),11,0
360 HIT=0
370 FOR I=0 TO 3
380   EY(I)=EY(I)+EV(I)
390   IF EY(I)>194 THEN EY(I)=-16 : EX(I)=INT(RND(1)*232)+4 : SC=SC+10 : SOUND 0,80 : SOUND 7,62 : SOUND 8,6
400   PUT SPRITE I+1,(EX(I),EY(I)),8+(I MOD 2)*2,1
410   IF ABS(PX-EX(I))<12 AND ABS(PY-EY(I))<12 THEN HIT=1
420 NEXT I
430 SOUND 8,0
440 LOCATE 1,0 : PRINT "SCORE:";SC;"  "
450 IF HIT=1 THEN GOTO 500
460 GOTO 260
500 ' Game over sequence
510 IF SC>HI THEN HI=SC
520 BEEP : PLAY "O3 L16 G F# E D C"
530 LOCATE 9,10 : PRINT "GAME OVER"
540 LOCATE 7,12 : PRINT "SCORE:";SC;" HI:";HI
550 LOCATE 5,15 : PRINT "PRESS SPACE TO PLAY"
560 IF STRIG(0)=0 AND STRIG(1)=0 THEN GOTO 560
570 CLS : GOTO 120
900 ' Spaceship 16x16 bitmap (TL,BL,TR,BR)
910 DATA 1,3,3,7,7,15,31,63,127,255,255,119,34,0,0,0
920 DATA 128,192,192,224,224,240,248,252,254,255,255,238,68,0,0,0
930 ' Asteroid 16x16 bitmap
940 DATA 0,7,31,63,127,127,254,252,248,127,63,31,7,0,0,0
950 DATA 0,224,248,252,254,254,127,63,31,254,252,248,224,0,0,0`,
  },
  {
    id: 'sunset-synthwave',
    title: 'Horizon Sunset',
    mode: 'basic',
    category: 'Graphics',
    screenMode: 'SCREEN 2',
    description: 'Retro perspective grid, striped amber horizon sun, and geometric skyline drawn with MSX LINE and CIRCLE.',
    code: `10 REM === Horizon Sunset Scene ===
20 SCREEN 2 : COLOR 15,1,1 : CLS
30 ' Twilight sky gradient bands
40 LINE (0,0)-(255,34),4,BF
50 LINE (0,35)-(255,58),13,BF
60 LINE (0,59)-(255,78),6,BF
70 LINE (0,79)-(255,95),8,BF
80 LINE (0,96)-(255,110),10,BF
90 ' Stars in upper sky
100 FOR I=1 TO 55
110   SX=INT(RND(1)*256) : SY=INT(RND(1)*52)
120   PSET (SX,SY),15
130 NEXT I
140 ' Sun disc with horizontal scan cutouts
150 FOR Y=-42 TO 42
160   W=SQR(42*42-Y*Y)
170 C=11
172 IF Y>8 THEN C=10
174 IF Y>22 THEN C=9
180   IF Y>6 AND (Y MOD 6)=0 THEN GOTO 200
190   LINE (128-W,84+Y)-(128+W,84+Y),C
200 NEXT Y
210 ' Distant mountain silhouette
220 LINE (0,111)-(255,191),1,BF
230 FOR X=0 TO 255
240   H=INT(12*ABS(SIN(X*0.035))+8*ABS(COS(X*0.075)))
250   IF X>88 AND X<168 THEN H=INT(H*0.35)
260   LINE (X,111-H)-(X,111),1
270 NEXT X
280 ' Horizon line & perspective grid
290 LINE (0,112)-(255,112),7
300 FOR I=-10 TO 10
310   LINE (128+I*6,112)-(128+I*28,191),13
320 NEXT I
330 FOR Y=1 TO 9
340   PY=112+INT(Y*Y*0.97)
350   LINE (0,PY)-(255,PY),5
360 NEXT Y
370 LOCATE 1,1 : COLOR 15,1,1 : PRINT "MSX HORIZON 1983"
380 END`,
  },
  {
    id: 'lissajous-plotter',
    title: 'Lissajous Harmonics',
    mode: 'basic',
    category: 'Graphics',
    screenMode: 'SCREEN 2',
    description: 'Smooth harmonic oscilloscope curves plotted continuously using trigonometric MSX BASIC math.',
    code: `10 REM === Harmonic Lissajous Plotter ===
20 SCREEN 2 : COLOR 15,1,1 : CLS
30 ' Draw subtle oscilloscope frame
40 LINE (12,12)-(243,179),4,B
50 FOR X=28 TO 236 STEP 24
60   LINE (X,12)-(X,179),1
70   FOR Y=16 TO 176 STEP 8 : PSET (X,Y),4 : NEXT Y
80 NEXT X
90 FOR Y=28 TO 172 STEP 24
100  FOR X=16 TO 240 STEP 8 : PSET (X,Y),4 : NEXT X
110 NEXT Y
120 ' Draw 3 layered harmonic ratios
130 CX=128 : CY=96 : RX=98 : RY=68
140 FOR P=0 TO 2
150   A=3+P : B=2+P*2 : PH=P*0.75
160   COL=11 : IF P=1 THEN COL=7 ELSE IF P=2 THEN COL=13
170   OX=CX+SIN(PH)*RX : OY=CY+COS(0)*RY
180   FOR T=0 TO 6.3 STEP 0.03
190     X=CX+SIN(A*T+PH)*RX
200     Y=CY+COS(B*T)*RY
210     LINE (OX,OY)-(X,Y),COL
220     OX=X : OY=Y
230   NEXT T
240 NEXT P
250 LOCATE 3,2 : PRINT "A=3:2 / 4:4 / 5:6"
260 END`,
  },
  {
    id: 'chiptune-jukebox',
    title: 'PSG Chiptune Jukebox',
    mode: 'basic',
    category: 'Audio',
    screenMode: 'SCREEN 2',
    description: 'Three-channel AY-3-8910 chiptune music written in authentic MSX BASIC MML with animated visualizer bars.',
    code: `10 REM === AY-3-8910 Chiptune Jukebox ===
20 SCREEN 2 : COLOR 15,1,1 : CLS
30 LINE (16,18)-(239,172),4,B
40 LOCATE 5,3 : PRINT "AY-3-8910 PSG PLAYER"
50 LOCATE 4,5 : PRINT "PLAYING: STARLIGHT ODE"
60 ' Draw channel labels
70 LOCATE 4,19 : PRINT "CH-A    CH-B    CH-C"
80 A$="T136 V12 O4 L8 E E F G G F E D C C D E E. D16 D4"
90 B$="T136 V10 O4 L4 C G F E D G C G"
100 C$="T136 V9 O3 L8 C G C G D G D G E G E G C G C4"
110 FOR B=1 TO 4
120   ' Visualize bars between phrases
130   FOR K=0 TO 2
140     H=30+INT(RND(1)*55)
150     X=42+K*64
160     LINE (X,68)-(X+36,144),1,BF
170     LINE (X,144-H)-(X+36,144),10+K,BF
180     LINE (X,144-H)-(X+36,144-H+3),15,BF
190   NEXT K
200   PLAY A$,B$,C$
210 NEXT B
220 A2$="T136 V12 O4 L8 D D E C D E16 F16 E C D E16 F16 E D C D O3 G4"
230 B2$="T136 V10 O4 L4 G E F G E F D G"
240 C2$="T136 V9 O3 L8 G B G B A C A C F A F A G B C4"
250 PLAY A2$,B2$,C2$
260 LOCATE 8,21 : PRINT "ENJOY THE SYNTH!"
270 END`,
  },
  {
    id: 'mandelbrot-explorer',
    title: 'Mandelbrot Fractal',
    mode: 'basic',
    category: 'Graphics',
    screenMode: 'SCREEN 2',
    description: 'Classic MSX fractal renderer plotting the Mandelbrot set across the 16-color TMS9918A palette.',
    code: `10 REM === Mandelbrot Fractal ===
20 SCREEN 2 : COLOR 15,1,1 : CLS
30 ' Tip: Switch Speed to Max for instant render!
40 FOR PY=0 TO 191 STEP 2
50   CY=(PY-96)/62
60   FOR PX=0 TO 255 STEP 2
70     CX=(PX-172)/72
80     X=0 : Y=0 : IT=0
90     WHILE X*X+Y*Y<4 AND IT<20
100      XT=X*X-Y*Y+CX
110      Y=2*X*Y+CY
120      X=XT
130      IT=IT+1
140    WEND
150    IF IT=20 THEN C=1 ELSE C=2+(IT MOD 14)
160    LINE (PX,PY)-(PX+1,PY+1),C,BF
170  NEXT PX
180 NEXT PY
190 LOCATE 1,1 : PRINT "MANDELBROT SET"
200 END`,
  },
  {
    id: 'paddle-bounce',
    title: 'Brick Breaker',
    mode: 'basic',
    category: 'Games',
    screenMode: 'SCREEN 2',
    description: 'Classic paddle-and-ball arcade game with colorful bricks, score counter, and responsive sound effects.',
    controls: 'Left/Right arrow keys or A/D to move paddle',
    code: `10 REM === MSX Brick Breaker ===
20 SCREEN 2 : COLOR 15,1,1 : CLS
30 DIM B(5,8)
40 FOR R=0 TO 4
50   C=8+R : IF R=2 THEN C=10 ELSE IF R=3 THEN C=2 ELSE IF R=4 THEN C=7
60   FOR K=0 TO 7
70     B(R,K)=1
80     X=12+K*29 : Y=26+R*11
90     LINE (X,Y)-(X+25,Y+7),C,BF
100  NEXT K
110 NEXT R
120 PX=112 : PY=174 : BX=128 : BY=130 : VX=3 : VY=-3 : SC=0 : BR=40
130 LINE (0,16)-(255,191),4,B
140 ' Main Loop
150 OPX=PX : OBX=BX : OBY=BY
160 D=STICK(0) : IF D=0 THEN D=STICK(1)
170 IF D=3 OR D=2 OR D=4 THEN PX=PX+7
180 IF D=7 OR D=6 OR D=8 THEN PX=PX-7
190 IF PX<4 THEN PX=4
200 IF PX>216 THEN PX=216
210 BX=BX+VX : BY=BY+VY
220 IF BX<5 OR BX>247 THEN VX=-VX : SOUND 0,60 : SOUND 7,62 : SOUND 8,8
230 IF BY<20 THEN VY=-VY : SOUND 0,50 : SOUND 7,62 : SOUND 8,8
240 ' Paddle bounce
250 IF BY>=PY-4 AND BY<=PY+3 AND BX>=PX-2 AND BX<=PX+36 AND VY>0 THEN VY=-ABS(VY) : BEEP
260 ' Brick collision
270 IF BY>=26 AND BY<=84 THEN GOSUB 400
280 ' Redraw paddle & ball
290 LINE (OPX,PY)-(OPX+34,PY+4),1,BF
300 LINE (PX,PY)-(PX+34,PY+4),15,BF
310 LINE (OBX,OBY)-(OBX+3,OBY+3),1,BF
320 LINE (BX,BY)-(BX+3,BY+3),11,BF
330 SOUND 8,0
340 LOCATE 1,0 : PRINT "SCORE:";SC;"  "
350 IF BY>189 THEN LOCATE 10,13 : PRINT "BALL LOST!" : BEEP : SLEEP 1200 : GOTO 20
360 IF BR=0 THEN LOCATE 11,13 : PRINT "YOU WIN!" : PLAY "O5 L8 C E G >C4" : END
370 GOTO 150
400 RK=INT((BY-26)/11) : CK=INT((BX-12)/29)
410 IF RK<0 OR RK>4 OR CK<0 OR CK>7 THEN RETURN
420 IF B(RK,CK)=0 THEN RETURN
430 B(RK,CK)=0 : BR=BR-1 : SC=SC+25 : VY=-VY
440 X=12+CK*29 : Y=26+RK*11
450 LINE (X,Y)-(X+25,Y+7),1,BF
460 BEEP
470 RETURN`,
  },
  {
    id: 'hello-palette',
    title: 'Hello MSX & Palette',
    mode: 'basic',
    category: 'Starter',
    screenMode: 'SCREEN 0',
    description: 'Clean starter program showcasing interactive INPUT, text positioning, and all 16 TMS9918A colors.',
    code: `10 REM === Welcome to MSXLab ===
20 SCREEN 0 : COLOR 15,4,4 : CLS
30 LOCATE 8,3 : PRINT "WELCOME TO MSX BASIC"
40 LOCATE 8,4 : PRINT "--------------------"
50 LOCATE 4,7 : PRINT "TYPE YOUR NAME BELOW:"
60 LOCATE 4,9 : INPUT "NAME"; N$
70 IF N$="" THEN N$="EXPLORER"
80 CLS
90 LOCATE 6,6 : PRINT "HELLO, "; N$; "!"
100 LOCATE 6,8 : PRINT "READY FOR 8-BIT MAGIC."
110 BEEP
120 PLAY "T150 O4 L16 C E G >C"
130 LOCATE 6,12 : PRINT "TRY SWITCHING TO EXAMPLES"
140 LOCATE 6,13 : PRINT "TO RUN GAMES & SYNTH DEMOS."
150 END`,
  },
  {
    id: 'z80-bios-demo',
    title: 'Z80 BIOS Hello',
    mode: 'asm',
    category: 'Assembly',
    screenMode: 'BIOS / ROM',
    description: 'Real Z80 assembly using MSX1 BIOS calls (CLS, CHPUT, POSIT, BEEP) and exportable as a 16KB .ROM cartridge.',
    code: `; === MSXLab Z80 Assembly Demo ===
; Assembles to real Z80 machine code & exportable .ROM!

        ORG 0x4000

; Standard MSX BIOS entry points
CHGMOD: EQU 0x005F
CLS:    EQU 0x00C3
POSIT:  EQU 0x00C6
CHPUT:  EQU 0x00A2
BEEP:   EQU 0x00C0

START:
        LD A, 0             ; SCREEN 0 (40x24 text mode)
        CALL CHGMOD
        CALL CLS

        LD H, 6             ; Column 6 (1-based)
        LD L, 5             ; Row 5 (1-based)
        CALL POSIT

        LD HL, TITLE
        CALL PRINT_STR

        LD H, 6
        LD L, 8
        CALL POSIT

        LD HL, SUBTITLE
        CALL PRINT_STR

        LD H, 6
        LD L, 12
        CALL POSIT

        LD HL, HINT
        CALL PRINT_STR

        CALL BEEP
        HALT

PRINT_STR:
        LD A, (HL)
        OR A                ; Check null terminator
        RET Z
        CALL CHPUT          ; Print char in A
        INC HL
        JR PRINT_STR

TITLE:
        DB "MSX Z80 CARTRIDGE RUNNING!", 0
SUBTITLE:
        DB "EXECUTED VIA BIOS CALLS.", 0
HINT:
        DB "EXPORT > .ROM TO DOWNLOAD.", 0`,
  },
  {
    id: 'c-hello-rom',
    title: 'MSX C Hello ROM',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 1',
    description: 'Compiles pure C into a real 16KB MSX .ROM cartridge right in your browser using SDCC 4.6.0 WebAssembly.',
    code: `#include <stdint.h>
#include "msx.h"

static const char *BANNER = "MSXLAB C CARTRIDGE";
static uint16_t frame_count = 0;

void main(void) {
    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    msx_cls();

    msx_posit(7, 4);
    msx_print(BANNER);

    msx_posit(7, 6);
    msx_print("COMPILED WITH SDCC");

    msx_posit(7, 8);
    msx_print("100% IN-BROWSER WASM");

    msx_posit(5, 13);
    msx_print("FRAMES:");

    msx_posit(5, 16);
    msx_print("PRESS SPACE FOR BEEP");

    msx_beep();

    while (1) {
        msx_wait_vblank();
        frame_count++;

        if ((frame_count & 7) == 0) {
            msx_posit(13, 13);
            msx_print_u16(frame_count);
            msx_print("   ");
        }

        if (msx_gttrig(0)) {
            msx_beep();
        }
    }
}`,
  },
  {
    id: 'c-star-dodge',
    title: 'MSX C Cursor Dodger',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 1',
    description: 'Multi-file 60fps C game (main.c, game.h/c, audio.h/c) compiled to Z80 ROM using direct VRAM writes, PSG sound effects, and joystick input.',
    controls: 'Arrow keys to move ship · Space to restart',
    code: `#include <stdint.h>
#include "msx.h"
#include "game.h"
#include "audio.h"

void main(void) {
    GameState game;
    uint8_t alive;

    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_BLACK, MSX_BLACK);
    msx_gicini();

    while (1) {
        msx_cls();
        game_init(&game);
        msx_beep();
        alive = 1;

        while (alive) {
            msx_wait_vblank();
            alive = game_step(&game);
        }

        play_tick(0, 0);
        msx_beep();
        msx_posit(11, 11);
        msx_print("GAME OVER");
        msx_posit(7, 13);
        msx_print("PRESS SPACE KEY");

        while (!msx_gttrig(0)) {
            msx_wait_vblank();
        }
        while (msx_gttrig(0)) {
            msx_wait_vblank();
        }
    }
}`,
    files: [
      {
        name: 'main.c',
        content: `#include <stdint.h>
#include "msx.h"
#include "game.h"
#include "audio.h"

void main(void) {
    GameState game;
    uint8_t alive;

    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_BLACK, MSX_BLACK);
    msx_gicini();

    while (1) {
        msx_cls();
        game_init(&game);
        msx_beep();
        alive = 1;

        while (alive) {
            msx_wait_vblank();
            alive = game_step(&game);
        }

        play_tick(0, 0);
        msx_beep();
        msx_posit(11, 11);
        msx_print("GAME OVER");
        msx_posit(7, 13);
        msx_print("PRESS SPACE KEY");

        while (!msx_gttrig(0)) {
            msx_wait_vblank();
        }
        while (msx_gttrig(0)) {
            msx_wait_vblank();
        }
    }
}`,
      },
      {
        name: 'game.h',
        content: `#ifndef GAME_H
#define GAME_H

#include <stdint.h>

#define NAMETABLE 0x1800
#define FIELD_W   32
#define FIELD_H   24
#define ROCK_COUNT 6

typedef struct {
    uint8_t px;
    uint8_t rock_x[ROCK_COUNT];
    uint8_t rock_y[ROCK_COUNT];
    uint8_t tick;
    uint16_t score;
} GameState;

void game_init(GameState *g);
uint8_t game_step(GameState *g);

#endif
`,
      },
      {
        name: 'game.c',
        content: `#include <stdint.h>
#include "msx.h"
#include "game.h"
#include "audio.h"

static uint16_t rng_state = 0xACE1;

static uint8_t next_rand(void) {
    rng_state ^= rng_state << 7;
    rng_state ^= rng_state >> 9;
    rng_state ^= rng_state << 8;
    return (uint8_t)(rng_state & 0xFF);
}

static void put_tile(uint8_t x, uint8_t y, uint8_t ch) {
    msx_wrtvrm(NAMETABLE + (uint16_t)y * FIELD_W + x, ch);
}

void game_init(GameState *g) {
    uint8_t i;
    g->px = 16;
    g->score = 0;
    g->tick = 0;

    for (i = 0; i < ROCK_COUNT; i++) {
        g->rock_x[i] = (next_rand() % (FIELD_W - 2)) + 1;
        g->rock_y[i] = (uint8_t)(2 + i * 3);
    }
}

uint8_t game_step(GameState *g) {
    uint8_t dir, i, alive = 1;

    g->tick++;
    put_tile(g->px, 21, ' ');

    dir = msx_gtstck(0);
    if (dir == STICK_LEFT || dir == STICK_UP_LEFT || dir == STICK_DN_LEFT) {
        if (g->px > 1) g->px--;
    } else if (dir == STICK_RIGHT || dir == STICK_UP_RIGHT || dir == STICK_DN_RIGHT) {
        if (g->px < FIELD_W - 2) g->px++;
    }

    put_tile(g->px, 21, '^');

    if ((g->tick % 3) == 0) {
        play_tick(0, 0);
        for (i = 0; i < ROCK_COUNT; i++) {
            put_tile(g->rock_x[i], g->rock_y[i], ' ');
            g->rock_y[i]++;
            if (g->rock_y[i] >= FIELD_H - 1) {
                g->rock_y[i] = 2;
                g->rock_x[i] = (next_rand() % (FIELD_W - 2)) + 1;
                g->score++;
                play_tick(90, 6);
            }
            put_tile(g->rock_x[i], g->rock_y[i], '*');
            if (g->rock_y[i] == 21 && g->rock_x[i] == g->px) {
                alive = 0;
            }
        }
        msx_posit(2, 1);
        msx_print("SCORE ");
        msx_print_u16(g->score);
    }

    return alive;
}
`,
      },
      {
        name: 'audio.h',
        content: `#ifndef AUDIO_H
#define AUDIO_H

#include <stdint.h>

void play_tick(uint8_t period, uint8_t vol);

#endif
`,
      },
      {
        name: 'audio.c',
        content: `#include <stdint.h>
#include "msx.h"
#include "audio.h"

void play_tick(uint8_t period, uint8_t vol) {
    msx_wrtpsg(0, period);
    msx_wrtpsg(1, 0);
    msx_wrtpsg(7, 0x3E);
    msx_wrtpsg(8, vol);
}
`,
      },
    ],
  },
  {
    id: 'c-sprite-collision',
    title: 'MSX C Sprite Collision Demo',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 1',
    description: 'Hardware 16×16 sprites with redefined border tiles, software AABB hit detection (exact colliding sprite & X/Y), and MSX1 5th-sprite scanline monitor.',
    controls: 'Arrow keys to move ship · Line up 5 sprites horizontally to trigger 5S',
    code: `#include <stdint.h>
#include "msx.h"

#define NAMETABLE   0x1800
#define TILE_BORDER 128

#define KIND_GEM    0
#define KIND_HAZARD 1

typedef struct {
    uint8_t x;
    uint8_t y;
    int8_t vx;
    int8_t vy;
    uint8_t kind;
    uint8_t plane;
} Entity;

static const uint8_t border_tile[8] = {
    0xFF, 0x81, 0xBD, 0xA5, 0xA5, 0xBD, 0x81, 0xFF
};

static const uint8_t pat_ship[32] = {
    0x00, 0x01, 0x03, 0x03, 0x07, 0x0F, 0x1F, 0x3E,
    0x3C, 0x38, 0x70, 0x7F, 0x3F, 0x0C, 0x0C, 0x00,
    0x00, 0x80, 0xC0, 0xC0, 0xE0, 0xF0, 0xF8, 0x7C,
    0x3C, 0x1C, 0x0E, 0xFE, 0xFC, 0x30, 0x30, 0x00
};

static const uint8_t pat_gem[32] = {
    0x00, 0x00, 0x01, 0x03, 0x07, 0x0F, 0x1F, 0x3F,
    0x1F, 0x0F, 0x07, 0x03, 0x01, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x80, 0xC0, 0xE0, 0xF0, 0xF8, 0xFC,
    0xF8, 0xF0, 0xE0, 0xC0, 0x80, 0x00, 0x00, 0x00
};

static const uint8_t pat_hazard[32] = {
    0x00, 0x02, 0x07, 0x1F, 0x3B, 0x33, 0x7F, 0xFF,
    0x7F, 0x33, 0x3B, 0x1F, 0x07, 0x02, 0x00, 0x00,
    0x00, 0x40, 0xE0, 0xF8, 0xDC, 0xCC, 0xFE, 0xFF,
    0xFE, 0xCC, 0xDC, 0xF8, 0xE0, 0x40, 0x00, 0x00
};

static void beep_tone(uint8_t period, uint8_t vol) {
    msx_wrtpsg(0, period);
    msx_wrtpsg(1, 0);
    msx_wrtpsg(7, 0x3E);
    msx_wrtpsg(8, vol);
}

static void draw_arena(void) {
    uint8_t x, y;
    msx_tile_pattern(TILE_BORDER, border_tile);
    msx_tile_color_group(TILE_BORDER >> 3, MSX_CYAN, MSX_DARK_BLUE);

    for (x = 0; x < 32; x++) {
        msx_wrtvrm(NAMETABLE + 2 * 32 + x, TILE_BORDER);
        msx_wrtvrm(NAMETABLE + 23 * 32 + x, TILE_BORDER);
    }
    for (y = 2; y < 24; y++) {
        msx_wrtvrm(NAMETABLE + (uint16_t)y * 32, TILE_BORDER);
        msx_wrtvrm(NAMETABLE + (uint16_t)y * 32 + 31, TILE_BORDER);
    }
}

static void show_hit(const Entity *e) {
    msx_posit(1, 2);
    if (e->kind == KIND_GEM) {
        msx_print("HIT:GEM  P");
    } else {
        msx_print("HIT:MINE P");
    }
    msx_print_u16(e->plane);
    msx_print(" (");
    msx_print_u16(e->x);
    msx_chput(',');
    msx_print_u16(e->y);
    msx_print(")   ");
}

void main(void) {
    uint8_t px = 120, py = 104, flash = 0;
    uint16_t score = 0;
    uint8_t i, dir, fifth, last_fifth = SPRITE_NONE;
    uint8_t sfx_timer = 0;
    MsxRect pbox, ebox;

    /* 4 targets + 1 player = 5 sprites (align horizontally to trigger 5S) */
    Entity targets[4] = {
        { 40,  76,  1,  0, KIND_GEM,    1 },
        { 184, 76, -1,  0, KIND_GEM,    2 },
        { 88,  76,  1,  1, KIND_HAZARD, 3 },
        { 152, 76, -1, -1, KIND_HAZARD, 4 }
    };

    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    msx_cls();
    msx_gicini();
    draw_arena();

    msx_sprite_clear();
    msx_sprite_mode(SPRITE_16X16);
    msx_sprite_pattern(0, pat_ship);
    msx_sprite_pattern(1, pat_gem);
    msx_sprite_pattern(2, pat_hazard);

    msx_posit(1, 1);
    msx_print("SCORE 0      5S:-  ");
    msx_posit(1, 2);
    msx_print("HIT:NONE           ");

    while (1) {
        msx_wait_vblank();

        if (sfx_timer > 0) {
            sfx_timer--;
            if (sfx_timer == 0) beep_tone(0, 0);
        }

        dir = msx_gtstck(0);
        if (dir == STICK_LEFT || dir == STICK_UP_LEFT || dir == STICK_DN_LEFT) {
            if (px > 10) px -= 2;
        } else if (dir == STICK_RIGHT || dir == STICK_UP_RIGHT || dir == STICK_DN_RIGHT) {
            if (px < 230) px += 2;
        }
        if (dir == STICK_UP || dir == STICK_UP_LEFT || dir == STICK_UP_RIGHT) {
            if (py > 26) py -= 2;
        } else if (dir == STICK_DOWN || dir == STICK_DN_LEFT || dir == STICK_DN_RIGHT) {
            if (py < 166) py += 2;
        }

        /* Inset 12x12 hitbox inside the 16x16 player sprite */
        pbox.x = px + 2;
        pbox.y = py + 2;
        pbox.w = 12;
        pbox.h = 12;

        for (i = 0; i < 4; i++) {
            Entity *e = &targets[i];
            e->x = (uint8_t)(e->x + e->vx);
            e->y = (uint8_t)(e->y + e->vy);
            if (e->x <= 12 || e->x >= 228) e->vx = -e->vx;
            if (e->y <= 28 || e->y >= 164) e->vy = -e->vy;

            if (e->kind == KIND_GEM) {
                if (msx_sprite_overlap(px, py, e->x, e->y, 16)) {
                    score++;
                    show_hit(e);
                    beep_tone(75, 10);
                    sfx_timer = 8;
                    e->x = (uint8_t)(24 + ((e->x + 97) % 192));
                    e->y = (uint8_t)(36 + ((e->y + 53) % 120));
                    msx_posit(7, 1);
                    msx_print_u16(score);
                    msx_print("   ");
                }
                msx_sprite_put(e->plane, e->x, e->y, 1, MSX_LIGHT_YELLOW);
            } else {
                ebox.x = e->x + 2;
                ebox.y = e->y + 2;
                ebox.w = 12;
                ebox.h = 12;
                if (msx_rect_overlap(&pbox, &ebox)) {
                    flash = 10;
                    show_hit(e);
                    beep_tone(210, 12);
                    sfx_timer = 10;
                    e->vx = -e->vx;
                    e->vy = -e->vy;
                    e->x = (uint8_t)(e->x + e->vx * 6);
                    if (e->x < 12) e->x = 12;
                    if (e->x > 228) e->x = 228;
                }
                msx_sprite_put(e->plane, e->x, e->y, 2, MSX_LIGHT_RED);
            }
        }

        if (flash > 0) {
            flash--;
            msx_sprite_put(0, px, py, 0, MSX_LIGHT_RED);
        } else {
            msx_sprite_put(0, px, py, 0, MSX_WHITE);
        }

        /* MSX1 TMS9918A 5th-sprite scanline monitor */
        fifth = msx_sprite_fifth();
        if (fifth != last_fifth) {
            last_fifth = fifth;
            msx_posit(17, 1);
            if (fifth == SPRITE_NONE) {
                msx_print("-  ");
            } else {
                msx_print("P");
                msx_print_u16(fifth);
                msx_print(" ");
            }
        }
    }
}`,
  },
  {
    id: 'c-raster-collision-border',
    title: 'Raster Border on Sprite Collision (C + ASM)',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 1',
    description: 'Mixes C with tight inline Z80 assembly that busy-waits on TMS9918A status register S#0 (bit 5) to change the screen border color at the exact collision Y-offset until VBLANK (bit 7).',
    controls: 'Arrow keys: move white sprite · I/J/K/L: move yellow sprite',
    code: `#include <stdint.h>
#include "msx.h"

/* Solid 16x16 sprites so the very top overlapping pixel fires VDP S#0 bit 5 */
static const uint8_t pat_player[32] = {
    0xFF, 0xFF, 0xC0, 0xC0, 0xCF, 0xCF, 0xCC, 0xCC,
    0xCC, 0xCC, 0xCF, 0xCF, 0xC0, 0xC0, 0xFF, 0xFF,
    0xFF, 0xFF, 0x03, 0x03, 0xF3, 0xF3, 0x33, 0x33,
    0x33, 0x33, 0xF3, 0xF3, 0x03, 0x03, 0xFF, 0xFF
};

static const uint8_t pat_target[32] = {
    0x07, 0x1F, 0x3F, 0x7F, 0x7F, 0xFE, 0xFC, 0xF8,
    0xF8, 0xFC, 0xFE, 0x7F, 0x7F, 0x3F, 0x1F, 0x07,
    0xE0, 0xF8, 0xFC, 0xFE, 0xFE, 0x7F, 0x3F, 0x1F,
    0x1F, 0x3F, 0x7F, 0xFE, 0xFE, 0xFC, 0xF8, 0xE0
};

/*
 * Sync once to VBLANK (S#0 bit 7 = F) with interrupts disabled so our
 * polling loop begins cleanly at the start of a fresh frame.
 */
static void vdp_sync_vblank(void) __naked {
__asm
    di
    ld   a, (0x0006)        ; BIOS VDP_DR (0x98 on standard MSX)
    inc  a                  ; VDP status/control port (0x99)
    ld   c, a
90001$:
    in   a, (c)             ; Read VDP S#0
    bit  7, a               ; Wait until VBLANK flag (bit 7) sets
    jr   z, 90001$
    ei
    ret
__endasm;
}

/*
 * Mixed C / Z80 raster collision poller (__sdcccall(1)):
 *   A = normal_r7  (VDP R#7 color for top of frame & after VBLANK)
 *   L = hit_r7     (VDP R#7 color from collision scanline until VBLANK)
 *   Returns A = 1 if sprite collision occurred this frame, 0 otherwise.
 *
 * Interrupts stay disabled during active display because reading S#0 clears
 * both bit 7 (VBLANK) and bit 5 (sprite coincidence). If the BIOS ISR ran
 * during the loop it would consume those flags behind our back.
 */
#pragma save
#pragma disable_warning 85
static uint8_t raster_collision_wait(uint8_t normal_r7, uint8_t hit_r7) __naked {
__asm
    di
    ld   h, a               ; H = normal_r7 (L already holds hit_r7)
    ld   a, (0x0006)        ; BIOS VDP_DR -> status read port in C
    inc  a
    ld   c, a
    ld   a, (0x0007)        ; BIOS VDP_DW -> register write port in E
    inc  a
    ld   e, a

    in   a, (c)             ; Clear any stale F/C latch from previous frame

    ; Write normal border color to VDP R#7
    ld   b, c               ; Save read port in B
    ld   c, e               ; Switch C to write port
    out  (c), h
    ld   a, #0x87           ; Select R#7
    nop
    out  (c), a
    ld   c, b               ; Restore read port in C

    ld   d, #0              ; D = hit flag (0 = no collision yet)

    ; Hot loop: ~47 T-states (~13 us) per poll -> ~4.8 checks per scanline!
90002$:
    in   a, (c)             ; 12T: read VDP S#0 (clears F and C)
    bit  7, a               ;  8T: reached VBLANK?
    jr   nz, 90004$         ; 12/7T
    bit  5, a               ;  8T: sprite collision (C) detected?
    jr   z, 90002$          ; 12/7T

    ; Collision! Immediately switch VDP R#7 border color at this scanline
    ld   d, #1
    ld   b, c
    ld   c, e
    out  (c), l             ; hit_r7
    ld   a, #0x87           ; Select R#7
    nop
    out  (c), a
    ld   c, b

    ; Keep the changed border color until VBLANK (bit 7) is reached
90003$:
    in   a, (c)
    bit  7, a
    jr   z, 90003$

90004$:
    ; VBLANK reached: restore normal border color in VDP R#7
    ld   b, c
    ld   c, e
    out  (c), h             ; normal_r7
    ld   a, #0x87           ; Select R#7
    nop
    out  (c), a

    ei
    ld   a, d               ; Return hit (0 or 1) in A
    ret
__endasm;
}
#pragma restore

void main(void) {
    const uint8_t normal_r7 = (uint8_t)(((uint8_t)MSX_WHITE << 4) | (uint8_t)MSX_DARK_BLUE);
    const uint8_t hit_r7    = (uint8_t)(((uint8_t)MSX_WHITE << 4) | (uint8_t)MSX_LIGHT_RED);

    /* Start slightly overlapping so the border split is visible immediately */
    uint8_t px = 116, py = 96;
    uint8_t tx = 124, ty = 102;
    uint8_t dir, row3, row4, hit, last_hit = 0xFF;

    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    msx_cls();

    msx_sprite_clear();
    msx_sprite_mode(SPRITE_16X16);
    msx_sprite_pattern(0, pat_player);
    msx_sprite_pattern(1, pat_target);

    msx_posit(2, 1);
    msx_print("RASTER COLLISION BORDER");
    msx_posit(2, 2);
    msx_print("ARROWS / IJKL  HIT:---");

    /* Y-coordinate ruler so you can read the split line height */
    msx_posit(1, 6);  msx_print("40");
    msx_posit(1, 11); msx_print("80");
    msx_posit(1, 16); msx_print("120");
    msx_posit(1, 21); msx_print("160");

    vdp_sync_vblank();

    while (1) {
        /* 1. Upload both sprite positions during VBLANK */
        msx_sprite_put(0, px, py, 0, MSX_WHITE);
        msx_sprite_put(1, tx, ty, 1, MSX_LIGHT_YELLOW);

        /* 2. Busy-wait S#0 during active display; split border on hit */
        hit = raster_collision_wait(normal_r7, hit_r7);

        /* 3. Now back inside VBLANK: update HUD & read both control sets */
        if (hit != last_hit) {
            last_hit = hit;
            msx_posit(21, 2);
            msx_print(hit ? "YES" : "NO ");
        }

        /* Sprite 0: Arrow keys */
        dir = msx_gtstck(0);
        if (dir == STICK_LEFT || dir == STICK_UP_LEFT || dir == STICK_DN_LEFT) {
            if (px > 16) px -= 2;
        } else if (dir == STICK_RIGHT || dir == STICK_UP_RIGHT || dir == STICK_DN_RIGHT) {
            if (px < 224) px += 2;
        }
        if (dir == STICK_UP || dir == STICK_UP_LEFT || dir == STICK_UP_RIGHT) {
            if (py > 32) py -= 2;
        } else if (dir == STICK_DOWN || dir == STICK_DN_LEFT || dir == STICK_DN_RIGHT) {
            if (py < 168) py += 2;
        }

        /* Sprite 1: I/J/K/L (MSX keyboard matrix: active-low bits) */
        row3 = msx_snsmat(3);   /* bit 7 = J (left), bit 6 = I (up) */
        row4 = msx_snsmat(4);   /* bit 1 = L (right), bit 0 = K (down) */
        if (!(row3 & 0x80) && tx > 16)  tx -= 2;   /* J */
        if (!(row4 & 0x02) && tx < 224) tx += 2;   /* L */
        if (!(row3 & 0x40) && ty > 32)  ty -= 2;   /* I */
        if (!(row4 & 0x01) && ty < 168) ty += 2;   /* K */
    }
}`,
  },
  {
    id: 'c-vblank-hook',
    title: 'H.TIMI VBLANK Hook (C & Z80 ASM)',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 1',
    description: 'Hooks the MSX BIOS H.TIMI (0xFD9F) VBLANK interrupt using msx_vblank_set() to run either a C callback (background counter + PSG arpeggio) or a raw Z80 assembly callback (counter + border cycling).',
    controls: '1: C callback · 2: Z80 ASM callback · 0 or Space: disable hook',
    code: `#include <stdint.h>
#include "msx.h"

/* Shared counters updated inside H.TIMI (volatile so main() re-reads RAM) */
volatile uint16_t c_frames   = 0;
volatile uint16_t asm_frames = 0;
volatile uint8_t  note_idx   = 0;
volatile uint8_t  border_col = MSX_DARK_BLUE;

/* Arpeggio tone periods for AY-3-8910 channel A (C-E-G-C) */
static const uint16_t arp_notes[4] = { 428, 340, 286, 214 };

/* Helper to restore VDP R#7 border/backdrop color directly */
static void set_border(uint8_t color) {
    msx_wrtvdp(7, (uint8_t)(((uint8_t)MSX_WHITE << 4) | (color & 0x0F)));
}

/*
 * 1) C VBLANK callback:
 *    Runs every VBLANK inside H.TIMI. Keep interrupt handlers fast and avoid
 *    slow VRAM BIOS printing inside them so main() never loses its VRAM ptr.
 */
static void vblank_c_handler(void) {
    uint16_t f = ++c_frames;
    if ((f & 0x0F) == 0) {
        uint16_t p = arp_notes[note_idx & 0x03];
        note_idx++;
        msx_wrtpsg(0, (uint8_t)(p & 0xFF));
        msx_wrtpsg(1, (uint8_t)(p >> 8));
        msx_wrtpsg(7, 0x3E);    /* Enable tone A only */
        msx_wrtpsg(8, 10);      /* Volume 10 */
    }
}

/*
 * 2) Raw Z80 assembly VBLANK callback:
 *    crt0.s saves/restores AF, BC, DE, HL, IX, and IY around the call, so an
 *    assembly handler can use any main register freely and just end with RET.
 */
static void vblank_asm_handler(void) __naked {
__asm
    ld   hl, (_asm_frames)
    inc  hl
    ld   (_asm_frames), hl

    ; Every 16 frames, cycle border color in VDP R#7 (colors 2..15)
    ld   a, l
    and  #0x0F
    ret  nz

    ld   a, (_border_col)
    inc  a
    cp   #16
    jr   c, 90101$
    ld   a, #2
90101$:
    ld   (_border_col), a
    or   #0xF0              ; White text (fg=15), new border color in low nibble
    ld   b, a
    ld   a, (0x0007)        ; BIOS VDP_DW -> control/write port (0x99)
    inc  a
    ld   c, a
    out  (c), b
    ld   a, #0x87           ; Select VDP R#7
    nop
    out  (c), a
    ret
__endasm;
}

static void show_mode(uint8_t mode) {
    msx_posit(8, 7);
    if (mode == 1) {
        msx_print("C CALLBACK   ");
    } else if (mode == 2) {
        msx_print("Z80 ASM      ");
    } else {
        msx_print("OFF (BIOS)   ");
    }
}

void main(void) {
    uint8_t active_mode = 1;
    uint16_t main_loops = 0;

    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    msx_cls();
    msx_gicini();

    msx_posit(4, 2);
    msx_print("H.TIMI VBLANK HOOK DEMO");
    msx_posit(2, 4);
    msx_print("1:C  2:ASM  0/SPACE:OFF");

    msx_posit(2, 7);
    msx_print("MODE: ");
    msx_posit(2, 10);
    msx_print("MAIN LOOPS: ");
    msx_posit(2, 12);
    msx_print("C FRAMES  : ");
    msx_posit(2, 14);
    msx_print("ASM FRAMES: ");
    msx_posit(2, 16);
    msx_print("BORDER COL: ");

    show_mode(active_mode);
    msx_vblank_set(vblank_c_handler);

    while (1) {
        /* Switch or disable H.TIMI handler on key press */
        if (msx_chsns()) {
            char ch = msx_chget();
            if (ch == '1') {
                active_mode = 1;
                border_col = MSX_DARK_BLUE;
                set_border(border_col);
                msx_vblank_set(vblank_c_handler);
                show_mode(active_mode);
            } else if (ch == '2') {
                active_mode = 2;
                msx_wrtpsg(8, 0);   /* Mute tone from C handler */
                msx_vblank_set(vblank_asm_handler);
                show_mode(active_mode);
            } else if (ch == '0' || ch == ' ') {
                active_mode = 0;
                msx_vblank_clear(); /* Restores original 5-byte H.TIMI */
                msx_wrtpsg(8, 0);
                border_col = MSX_DARK_BLUE;
                set_border(border_col);
                show_mode(active_mode);
            }
        }

        msx_wait_vblank();
        main_loops++;

        /* Safe to print to VRAM from main() outside the interrupt handler */
        msx_posit(14, 10);
        msx_print_u16(main_loops);
        msx_print("   ");

        msx_posit(14, 12);
        msx_print_u16(c_frames);
        msx_print("   ");

        msx_posit(14, 14);
        msx_print_u16(asm_frames);
        msx_print("   ");

        msx_posit(14, 16);
        msx_print_u16(border_col);
        msx_print("   ");
    }
}`,
  },
];

export const REFERENCE_ITEMS: ReferenceItem[] = [
  {
    name: 'SCREEN',
    syntax: 'SCREEN [mode], [spriteSize]',
    category: 'Graphics',
    description: 'Sets video mode: 0 (40x24 text), 1 (32x24 tiles), 2 (256x192 bitmap), 3 (64x48 blocks). Sprite size: 0=8x8, 2=16x16.',
    snippet: 'SCREEN 2,2 : COLOR 15,1,1 : CLS',
    mode: 'basic',
  },
  {
    name: 'COLOR',
    syntax: 'COLOR fg, bg, border',
    category: 'Graphics',
    description: 'Sets foreground, background, and border colors using TMS9918A palette indices 0–15.',
    snippet: 'COLOR 15,4,4',
    mode: 'basic',
  },
  {
    name: 'LINE',
    syntax: 'LINE (x1,y1)-(x2,y2), color, [B|BF]',
    category: 'Graphics',
    description: 'Draws a line, unfilled box (B), or filled rectangle (BF) in SCREEN 2.',
    snippet: 'LINE (20,20)-(120,80),11,BF',
    mode: 'basic',
  },
  {
    name: 'CIRCLE',
    syntax: 'CIRCLE (x,y), radius, color',
    category: 'Graphics',
    description: 'Draws a circle or arc centered at (x, y) in SCREEN 2.',
    snippet: 'CIRCLE (128,96),40,7',
    mode: 'basic',
  },
  {
    name: 'PSET',
    syntax: 'PSET (x,y), color',
    category: 'Graphics',
    description: 'Plots a single pixel at (x, y) in the chosen MSX palette color.',
    snippet: 'PSET (128,96),15',
    mode: 'basic',
  },
  {
    name: 'PAINT',
    syntax: 'PAINT (x,y), fillColor, [borderColor]',
    category: 'Graphics',
    description: 'Flood fills an enclosed region starting at (x, y).',
    snippet: 'PAINT (128,96),10,15',
    mode: 'basic',
  },
  {
    name: 'DRAW',
    syntax: 'DRAW "U10 R10 D10 L10"',
    category: 'Graphics',
    description: 'Turtle-graphics macro language supporting U/D/L/R/E/F/G/H moves, color (C), scale (S), and angle (A).',
    snippet: 'DRAW "C11 S8 U10 R10 D10 L10"',
    mode: 'basic',
  },
  {
    name: 'SPRITE$ / PUT SPRITE',
    syntax: 'SPRITE$(n)=str : PUT SPRITE p,(x,y),c,n',
    category: 'Sprites',
    description: 'Defines a bitmap sprite pattern and places it on hardware sprite plane p (0–31).',
    snippet: 'PUT SPRITE 0,(120,90),15,0',
    mode: 'basic',
  },
  {
    name: 'PLAY',
    syntax: 'PLAY "chA", ["chB"], ["chC"]',
    category: 'Audio',
    description: 'Plays 3-channel MML music on the AY-3-8910 PSG. Supports T(tempo), O(octave), L(length), V(volume), R(rest).',
    snippet: 'PLAY "T140 O4 L8 CDEFGAB>C"',
    mode: 'basic',
  },
  {
    name: 'SOUND',
    syntax: 'SOUND register, value',
    category: 'Audio',
    description: 'Writes directly to AY-3-8910 PSG registers 0–13 (0-5 tone periods, 6 noise, 7 mixer, 8-10 volumes).',
    snippet: 'SOUND 0,100 : SOUND 7,62 : SOUND 8,12',
    mode: 'basic',
  },
  {
    name: 'STICK / STRIG',
    syntax: 'STICK(0|1) / STRIG(0|1)',
    category: 'Input',
    description: 'Reads directional input (0=idle, 1=up, 3=right, 5=down, 7=left) and trigger button (-1=pressed).',
    snippet: 'D=STICK(0) : IF STRIG(0) THEN BEEP',
    mode: 'basic',
  },
  {
    name: 'INKEY$ / INPUT',
    syntax: 'K$=INKEY$ / INPUT "prompt"; V$',
    category: 'Input',
    description: 'Reads single buffered keypress without blocking, or prompts the user for text input on screen.',
    snippet: 'INPUT "NAME"; N$',
    mode: 'basic',
  },
  {
    name: 'VPOKE / VPEEK',
    syntax: 'VPOKE addr, val / VPEEK(addr)',
    category: 'Memory',
    description: 'Reads or writes directly to the 16KB TMS9918A Video RAM.',
    snippet: 'VPOKE 0,65',
    mode: 'basic',
  },
  {
    name: 'CHPUT (0x00A2)',
    syntax: 'LD A, char : CALL 0x00A2',
    category: 'MSX BIOS',
    description: 'Outputs the ASCII character in register A at the current cursor position.',
    snippet: 'LD A, 65\nCALL 0x00A2',
    mode: 'asm',
  },
  {
    name: 'CLS (0x00C3)',
    syntax: 'CALL 0x00C3',
    category: 'MSX BIOS',
    description: 'Clears the active display and resets the cursor to (0, 0).',
    snippet: 'CALL 0x00C3',
    mode: 'asm',
  },
  {
    name: 'POSIT (0x00C6)',
    syntax: 'LD H, col : LD L, row : CALL 0x00C6',
    category: 'MSX BIOS',
    description: 'Positions the text cursor using 1-based column (H) and row (L) coordinates.',
    snippet: 'LD H, 10\nLD L, 5\nCALL 0x00C6',
    mode: 'asm',
  },
  {
    name: 'CHGMOD (0x005F)',
    syntax: 'LD A, mode : CALL 0x005F',
    category: 'MSX BIOS',
    description: 'Switches the TMS9918A video mode (0–3).',
    snippet: 'LD A, 2\nCALL 0x005F',
    mode: 'asm',
  },
  {
    name: 'WRTVRM (0x004D)',
    syntax: 'LD HL, addr : LD A, val : CALL 0x004D',
    category: 'MSX BIOS',
    description: 'Writes the byte in register A to VRAM address HL.',
    snippet: 'LD HL, 0x0000\nLD A, 42\nCALL 0x004D',
    mode: 'asm',
  },
  {
    name: 'GTSTCK / GTTRIG',
    syntax: 'LD A, 0 : CALL 0x00D5',
    category: 'MSX BIOS',
    description: 'Reads keyboard/joystick direction (0x00D5) or trigger state (0x00D8) into register A.',
    snippet: 'LD A, 0\nCALL 0x00D5',
    mode: 'asm',
  },
  {
    name: 'msx_chgmod / msx_color',
    syntax: 'msx_chgmod(mode); msx_color(fg, bg, bd);',
    category: 'C (msx.h)',
    description: 'Switches MSX video mode (0–3) and sets foreground, background, and border colors.',
    snippet: 'msx_chgmod(1);\nmsx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);\nmsx_cls();',
    mode: 'c',
  },
  {
    name: 'msx_posit / msx_print',
    syntax: 'msx_posit(x, y); msx_print(str);',
    category: 'C (msx.h)',
    description: 'Positions text cursor (1-based) and prints a null-terminated string via BIOS CHPUT.',
    snippet: 'msx_posit(8, 10);\nmsx_print("HELLO MSX!");',
    mode: 'c',
  },
  {
    name: 'msx_wrtvrm / msx_filvrm',
    syntax: 'msx_wrtvrm(addr, val); msx_filvrm(addr, len, val);',
    category: 'C (msx.h)',
    description: 'Writes directly to TMS9918A video RAM or fills a VRAM region with a byte.',
    snippet: 'msx_wrtvrm(0x1800 + 32 * 5 + 10, \'*\');',
    mode: 'c',
  },
  {
    name: 'msx_wrtpsg / msx_beep',
    syntax: 'msx_wrtpsg(reg, val);',
    category: 'C (msx.h)',
    description: 'Controls AY-3-8910 PSG sound registers directly from C code.',
    snippet: 'msx_wrtpsg(0, 120);\nmsx_wrtpsg(7, 0x3E);\nmsx_wrtpsg(8, 10);',
    mode: 'c',
  },
  {
    name: 'msx_gtstck / msx_gttrig',
    syntax: 'uint8_t d = msx_gtstck(0);',
    category: 'C (msx.h)',
    description: 'Reads cursor keys/joystick direction (STICK_*) and trigger button state.',
    snippet: 'if (msx_gtstck(0) == STICK_RIGHT) {\n    x++;\n}',
    mode: 'c',
  },
  {
    name: 'msx_wait_vblank',
    syntax: 'msx_wait_vblank();',
    category: 'C (msx.h)',
    description: 'Halts the Z80 CPU until the next 60Hz/50Hz vertical blank interrupt.',
    snippet: 'while (1) {\n    msx_wait_vblank();\n}',
    mode: 'c',
  },
  {
    name: 'msx_sprite_mode / msx_sprite_pattern',
    syntax: 'msx_sprite_mode(mode); msx_sprite_pattern(id, data);',
    category: 'C (msx.h)',
    description: 'Selects 8×8 or 16×16 sprites (optionally magnified) and uploads 8 or 32 pattern bytes to VRAM.',
    snippet: 'msx_sprite_clear();\nmsx_sprite_mode(SPRITE_8X8);\nmsx_sprite_pattern(0, ship_pat);',
    mode: 'c',
  },
  {
    name: 'msx_sprite_put / msx_sprite_hide',
    syntax: 'msx_sprite_put(plane, x, y, pat, color);',
    category: 'C (msx.h)',
    description: 'Places a hardware sprite on plane 0–31 (automatically scales pattern index for 16×16 mode). Use msx_sprite_collision() to read VDP collision flag.',
    snippet: 'msx_sprite_put(0, x, y, 0, MSX_WHITE);',
    mode: 'c',
  },
  {
    name: 'msx_tile_pattern / msx_tile_color_group',
    syntax: 'msx_tile_pattern(ch, data); msx_tile_color_group(group, fg, bg);',
    category: 'C (msx.h)',
    description: 'Redefines an 8×8 character/tile bitmap (8 bytes) in active VRAM and sets its SCREEN 1 color group (group = ch >> 3). Use *_bank() for SCREEN 2 thirds.',
    snippet: 'msx_tile_pattern(128, tile_gfx);\nmsx_tile_color_group(128 >> 3, MSX_LIGHT_YELLOW, MSX_DARK_BLUE);',
    mode: 'c',
  },
  {
    name: 'msx_box_overlap / msx_rect_overlap',
    syntax: 'msx_box_overlap(x1, y1, w1, h1, x2, y2, w2, h2);',
    category: 'C (msx.h)',
    description: 'Overflow-safe software AABB collision helpers (plus msx_sprite_overlap for square sprites) to identify exact colliding pairs and positions.',
    snippet: 'if (msx_sprite_overlap(px, py, ex, ey, 16)) {\n    msx_beep();\n}',
    mode: 'c',
  },
  {
    name: 'msx_sprite_fifth',
    syntax: 'uint8_t p = msx_sprite_fifth();',
    category: 'C (msx.h)',
    description: 'MSX1 (TMS9918A): returns plane 0–31 of the 5th sprite dropped on a scanline, or SPRITE_NONE (0xFF) if clear.',
    snippet: 'uint8_t fifth = msx_sprite_fifth();\nif (fifth != SPRITE_NONE) {\n    msx_print_u16(fifth);\n}',
    mode: 'c',
  },
];

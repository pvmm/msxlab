import { ExamplePen, ReferenceItem } from '../types/msx';

function rawSource(strings: TemplateStringsArray, ...values: unknown[]): string {
  if (values.length > 0) {
    throw new Error('String interpolation is disabled in example source code');
  }
  return String.raw(strings);
}

export const EXAMPLE_PENS: ExamplePen[] = [
  {
    id: 'star-runner',
    title: 'Starfield Runner',
    mode: 'basic',
    category: 'Games',
    screenMode: 'SCREEN 2',
    description: 'Playable sprite dodger in high-resolution graphics with scrolling stars, asteroids, and PSG sound.',
    controls: 'Arrow keys or WASD to move · Space to restart after collision',
    code: rawSource`10 REM === MSXLab Starfield Runner ===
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
    code: rawSource`10 REM === Horizon Sunset Scene ===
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
    code: rawSource`10 REM === Harmonic Lissajous Plotter ===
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
    code: rawSource`10 REM === AY-3-8910 Chiptune Jukebox ===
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
    code: rawSource`10 REM === Mandelbrot Fractal ===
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
    code: rawSource`10 REM === MSX Brick Breaker ===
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
    code: rawSource`10 REM === Welcome to MSXLab ===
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
    code: rawSource`; === MSXLab Z80 Assembly Demo ===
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
LOOP:
        JR LOOP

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
    code: rawSource`#include <stdint.h>
#include "msx.h"

static const char *BANNER = "MSXLAB C CARTRIDGE";
static uint16_t frame_count = 0;

void main(void) {
    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    bios_cls();

    bios_posit(7, 4);
    msx_print(BANNER);

    bios_posit(7, 6);
    msx_print("COMPILED WITH SDCC");

    bios_posit(7, 8);
    msx_print("100% IN-BROWSER WASM");

    bios_posit(5, 13);
    msx_print("FRAMES:");

    bios_posit(5, 16);
    msx_print("PRESS SPACE FOR BEEP");

    bios_beep();

    while (1) {
        msx_wait_vblank();
        frame_count++;

        if ((frame_count & 7) == 0) {
            bios_posit(13, 13);
            msx_print_u16(frame_count);
            msx_print("   ");
        }

        if (bios_gttrig(0)) {
            bios_beep();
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
    code: rawSource`#include <stdint.h>
#include "msx.h"
#include "game.h"
#include "audio.h"

void main(void) {
    GameState game;
    uint8_t alive;

    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_BLACK, MSX_BLACK);
    bios_gicini();

    while (1) {
        bios_cls();
        game_init(&game);
        bios_beep();
        alive = 1;

        while (alive) {
            msx_wait_vblank();
            alive = game_step(&game);
        }

        play_tick(0, 0);
        bios_beep();
        bios_posit(11, 11);
        msx_print("GAME OVER");
        bios_posit(7, 13);
        msx_print("PRESS SPACE KEY");

        while (!bios_gttrig(0)) {
            msx_wait_vblank();
        }
        while (bios_gttrig(0)) {
            msx_wait_vblank();
        }
    }
}`,
    files: [
      {
        name: 'main.c',
        content: rawSource`#include <stdint.h>
#include "msx.h"
#include "game.h"
#include "audio.h"

void main(void) {
    GameState game;
    uint8_t alive;

    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_BLACK, MSX_BLACK);
    bios_gicini();

    while (1) {
        bios_cls();
        game_init(&game);
        bios_beep();
        alive = 1;

        while (alive) {
            msx_wait_vblank();
            alive = game_step(&game);
        }

        play_tick(0, 0);
        bios_beep();
        bios_posit(11, 11);
        msx_print("GAME OVER");
        bios_posit(7, 13);
        msx_print("PRESS SPACE KEY");

        while (!bios_gttrig(0)) {
            msx_wait_vblank();
        }
        while (bios_gttrig(0)) {
            msx_wait_vblank();
        }
    }
}`,
      },
      {
        name: 'game.h',
        content: rawSource`#ifndef GAME_H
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
        content: rawSource`#include <stdint.h>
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
    bios_wrtvrm(NAMETABLE + (uint16_t)y * FIELD_W + x, ch);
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

    dir = bios_gtstck(0);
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
        bios_posit(2, 1);
        msx_print("SCORE ");
        msx_print_u16(g->score);
    }

    return alive;
}
`,
      },
      {
        name: 'audio.h',
        content: rawSource`#ifndef AUDIO_H
#define AUDIO_H

#include <stdint.h>

void play_tick(uint8_t period, uint8_t vol);

#endif
`,
      },
      {
        name: 'audio.c',
        content: rawSource`#include <stdint.h>
#include "msx.h"
#include "audio.h"

void play_tick(uint8_t period, uint8_t vol) {
    bios_wrtpsg(0, period);
    bios_wrtpsg(1, 0);
    bios_wrtpsg(7, 0x3E);
    bios_wrtpsg(8, vol);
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
    code: rawSource`#include <stdint.h>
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
    bios_wrtpsg(0, period);
    bios_wrtpsg(1, 0);
    bios_wrtpsg(7, 0x3E);
    bios_wrtpsg(8, vol);
}

static void draw_arena(void) {
    uint8_t x, y;
    msx_tile_pattern(TILE_BORDER, border_tile);
    msx_tile_color_group(TILE_BORDER >> 3, MSX_CYAN, MSX_DARK_BLUE);

    for (x = 0; x < 32; x++) {
        bios_wrtvrm(NAMETABLE + 2 * 32 + x, TILE_BORDER);
        bios_wrtvrm(NAMETABLE + 23 * 32 + x, TILE_BORDER);
    }
    for (y = 2; y < 24; y++) {
        bios_wrtvrm(NAMETABLE + (uint16_t)y * 32, TILE_BORDER);
        bios_wrtvrm(NAMETABLE + (uint16_t)y * 32 + 31, TILE_BORDER);
    }
}

static void show_hit(const Entity *e) {
    bios_posit(1, 2);
    if (e->kind == KIND_GEM) {
        msx_print("HIT:GEM  P");
    } else {
        msx_print("HIT:MINE P");
    }
    msx_print_u16(e->plane);
    msx_print(" (");
    msx_print_u16(e->x);
    bios_chput(',');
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

    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    bios_cls();
    bios_gicini();
    draw_arena();

    msx_sprite_clear();
    msx_sprite_mode(SPRITE_16X16);
    msx_sprite_pattern(0, pat_ship);
    msx_sprite_pattern(1, pat_gem);
    msx_sprite_pattern(2, pat_hazard);

    bios_posit(1, 1);
    msx_print("SCORE 0      5S:-  ");
    bios_posit(1, 2);
    msx_print("HIT:NONE           ");

    while (1) {
        msx_wait_vblank();

        if (sfx_timer > 0) {
            sfx_timer--;
            if (sfx_timer == 0) beep_tone(0, 0);
        }

        dir = bios_gtstck(0);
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
                    bios_posit(7, 1);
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
            bios_posit(17, 1);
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
    description: 'Mixes C with inline Z80 assembly that busy-waits on TMS9918A S#0 bit 5 to change the border color at the collision Y-offset, then uses an H.TIMI VBLANK hook (msx_vblank_set) to restore the border color at VBLANK.',
    controls: 'Arrow keys: move white sprite · I/J/K/L: move yellow sprite',
    code: rawSource`#include <stdint.h>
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

/* Shared state between main()/poller and the H.TIMI VBLANK hook */
volatile uint8_t normal_r7 = (uint8_t)(((uint8_t)MSX_WHITE << 4) | (uint8_t)MSX_DARK_BLUE);
volatile uint8_t hit_r7    = (uint8_t)(((uint8_t)MSX_WHITE << 4) | (uint8_t)MSX_LIGHT_RED);
volatile uint8_t vb_fired  = 0;

/*
 * H.TIMI VBLANK hook (installed via msx_vblank_set):
 *   Runs every VBLANK interrupt and restores VDP R#7 to normal_r7, clearing
 *   the collision border color and waking poll_collision_border().
 *   crt0.s saves/restores AF, BC, DE, HL, IX, and IY around this call.
 */
static void on_vblank_restore_border(void) __naked {
__asm
    ld   a, (0x0007)        ; BIOS VDP_DW -> register write port (0x99)
    inc  a
    ld   c, a
    ld   a, (_normal_r7)
    out  (c), a             ; Restore normal border color in VDP R#7
    ld   a, #0x87           ; Select R#7
    nop
    out  (c), a
    ld   a, #1
    ld   (_vb_fired), a     ; Signal VBLANK reached
    ret
__endasm;
}

/*
 * Busy-wait VDP S#0 bit 5 (sprite collision) during active display with
 * interrupts enabled so H.TIMI clears the border color when VBLANK arrives:
 *   Returns A = 1 if sprite collision occurred this frame, 0 otherwise.
 */
static uint8_t poll_collision_border(void) __naked {
__asm
    xor  a
    ld   (_vb_fired), a     ; Clear flag for this frame

    ld   a, (0x0006)        ; BIOS VDP_DR -> status read port in C
    inc  a
    ld   c, a
    ld   a, (0x0007)        ; BIOS VDP_DW -> register write port in E
    inc  a
    ld   e, a
    ld   d, #0              ; D = hit flag (0 = no collision yet)

    ; Hot loop: poll S#0 until collision (bit 5), VBLANK hook (vb_fired),
    ; or simultaneous F flag (bit 7) if S#0 was read right on scanline 192.
90001$:
    ld   a, (_vb_fired)     ; Did H.TIMI already fire at VBLANK?
    or   a
    jr   nz, 90005$
    in   a, (c)             ; Read VDP S#0 (clears F and C)
    bit  7, a               ; Caught exact VBLANK transition?
    jr   nz, 90004$
    bit  5, a               ; Sprite collision (C) detected?
    jr   z, 90001$

    ; Collision! Immediately switch VDP R#7 to hit_r7 (atomic with di/ei)
    ld   d, #1
    di
    ld   c, e
    ld   a, (_hit_r7)
    out  (c), a
    ld   a, #0x87           ; Select R#7
    nop
    out  (c), a
    ei

    ; Wait for H.TIMI at VBLANK to clear R#7 back to normal_r7 and set vb_fired.
    ; Atomic di -> check -> ei -> halt guarantees no missed wakeup interrupt.
90002$:
    di
    ld   a, (_vb_fired)
    or   a
    jr   nz, 90003$
    ei
    halt
    jr   90002$

90003$:
    ei
    ld   a, d
    ret

90004$:
    ; Rare race: our S#0 read cleared F right at scanline 192, so invoke
    ; the restore routine directly instead of skipping a frame reset.
    di
    call _on_vblank_restore_border
    ei
90005$:
    ld   a, d               ; Return hit (0 or 1) in A
    ret
__endasm;
}

void main(void) {
    /* Start slightly overlapping so the border split is visible immediately */
    uint8_t px = 116, py = 96;
    uint8_t tx = 124, ty = 102;
    uint8_t dir, row3, row4, hit, last_hit = 0xFF;

    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    bios_cls();

    msx_sprite_clear();
    msx_sprite_mode(SPRITE_16X16);
    msx_sprite_pattern(0, pat_player);
    msx_sprite_pattern(1, pat_target);

    bios_posit(2, 1);
    msx_print("RASTER COLLISION (H.TIMI)");
    bios_posit(2, 2);
    msx_print("ARROWS / IJKL  HIT:---");

    /* Y-coordinate ruler so you can read the split line height */
    bios_posit(1, 6);  msx_print("40");
    bios_posit(1, 11); msx_print("80");
    bios_posit(1, 16); msx_print("120");
    bios_posit(1, 21); msx_print("160");

    /* Install H.TIMI hook to restore normal border color every VBLANK */
    msx_vblank_set(on_vblank_restore_border);
    msx_wait_vblank();

    while (1) {
        /* 1. Upload both sprite positions during VBLANK */
        msx_sprite_put(0, px, py, 0, MSX_WHITE);
        msx_sprite_put(1, tx, ty, 1, MSX_LIGHT_YELLOW);

        /* 2. Poll S#0 bit 5; flip R#7 on hit; H.TIMI restores R#7 at VBLANK */
        hit = poll_collision_border();

        /* 3. Back inside VBLANK: update HUD & read both control sets */
        if (hit != last_hit) {
            last_hit = hit;
            bios_posit(21, 2);
            msx_print(hit ? "YES" : "NO ");
        }

        /* Sprite 0: Arrow keys */
        dir = bios_gtstck(0);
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
        row3 = bios_snsmat(3);   /* bit 7 = J (left), bit 6 = I (up) */
        row4 = bios_snsmat(4);   /* bit 1 = L (right), bit 0 = K (down) */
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
    code: rawSource`#include <stdint.h>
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
    bios_wrtvdp(7, (uint8_t)(((uint8_t)MSX_WHITE << 4) | (color & 0x0F)));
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
        bios_wrtpsg(0, (uint8_t)(p & 0xFF));
        bios_wrtpsg(1, (uint8_t)(p >> 8));
        bios_wrtpsg(7, 0x3E);    /* Enable tone A only */
        bios_wrtpsg(8, 10);      /* Volume 10 */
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
    bios_posit(8, 7);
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

    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    bios_cls();
    bios_gicini();

    bios_posit(4, 2);
    msx_print("H.TIMI VBLANK HOOK DEMO");
    bios_posit(2, 4);
    msx_print("1:C  2:ASM  0/SPACE:OFF");

    bios_posit(2, 7);
    msx_print("MODE: ");
    bios_posit(2, 10);
    msx_print("MAIN LOOPS: ");
    bios_posit(2, 12);
    msx_print("C FRAMES  : ");
    bios_posit(2, 14);
    msx_print("ASM FRAMES: ");
    bios_posit(2, 16);
    msx_print("BORDER COL: ");

    show_mode(active_mode);
    msx_vblank_set(vblank_c_handler);

    while (1) {
        /* Switch or disable H.TIMI handler on key press */
        if (bios_chsns()) {
            char ch = bios_chget();
            if (ch == '1') {
                active_mode = 1;
                border_col = MSX_DARK_BLUE;
                set_border(border_col);
                msx_vblank_set(vblank_c_handler);
                show_mode(active_mode);
            } else if (ch == '2') {
                active_mode = 2;
                bios_wrtpsg(8, 0);   /* Mute tone from C handler */
                msx_vblank_set(vblank_asm_handler);
                show_mode(active_mode);
            } else if (ch == '0' || ch == ' ') {
                active_mode = 0;
                msx_vblank_clear(); /* Restores original 5-byte H.TIMI */
                bios_wrtpsg(8, 0);
                border_col = MSX_DARK_BLUE;
                set_border(border_col);
                show_mode(active_mode);
            }
        }

        msx_wait_vblank();
        main_loops++;

        /* Safe to print to VRAM from main() outside the interrupt handler */
        bios_posit(14, 10);
        msx_print_u16(main_loops);
        msx_print("   ");

        bios_posit(14, 12);
        msx_print_u16(c_frames);
        msx_print("   ");

        bios_posit(14, 14);
        msx_print_u16(asm_frames);
        msx_print("   ");

        bios_posit(14, 16);
        msx_print_u16(border_col);
        msx_print("   ");
    }
}`,
  },
  {
    id: 'c-msx2p-bending-road',
    title: 'MSX2+ Bending Road (SCREEN 5 Raster)',
    mode: 'c',
    category: 'C (SDCC)',
    screenMode: 'SCREEN 5 (MSX2+)',
    machine: 'MSX2P',
    description: 'Fake 3D OutRun-style road in MSX2+ SCREEN 5 (256x212, 16 colors). A Z80 raster loop updates V9958 horizontal scroll registers R#26 (8px coarse) and R#27 (0-7px fine) per scanline via S#2 HR/VR polling, while palette cycling drives forward motion with zero VRAM redraws.',
    controls: 'Left / Right arrows or Joystick: bend the road',
    code: rawSource`#include <stdint.h>
#include <stdarg.h>
#include "msx.h"

/*
 * MSX2+ SCREEN 5 Fake-3D Bending Road (C + inline Z80 ASM)
 *
 * Requires an MSX2+ or turbo R (V9958 VDP). MSXLab switches WebMSX
 * automatically when loading this example.
 *
 * Techniques used:
 *   - SCREEN 5 (256x212, 16 colors, 128 bytes/row, Page 0 VRAM)
 *   - V9958 R#25 bit 1 (MSK=1) hides the leftmost 8-pixel scroll seam
 *   - V9958 R#26 (bits 5..0 = 8px left shift) + R#27 (bits 2..0 = 0..7px
 *     right shift) updated every scanline via S#2 HR/VR polling
 *   - V9958 RGB333 palette cycling for zero-redraw forward road motion
 *   - Sprite Mode 2 (16x16 magnified to 32x32) fixed player sports car
 */

#define SKY_LINES       96
#define ROAD_LINES      116     /* y = 96..211 */
#define SCREEN_BYTES    128     /* 256 px / 2 pixels per byte */
#define CURVE_STEPS     18      /* -18..+18 curvature steps (step = 3 px -> -54..+54) */

/* SCREEN 5 default Sprite Mode 2 VRAM layout (Page 0) */
#define VRAM_SPR_COL    0x7400
#define VRAM_SPR_ATTR   0x7600
#define VRAM_SPR_PAT    0x7800

/* Precomputed quadratic perspective weights (0..127) and step deltas (0..3) */
static uint8_t curve_weight[ROAD_LINES];
static uint8_t curve_dw[ROAD_LINES];

/* Precomputed lookup table of [R#26, R#27] pairs for every road curvature */
static uint8_t road_lut[CURVE_STEPS * 2 + 1][ROAD_LINES * 2];
static const uint8_t *road_ptr;

/* Sky parallax scroll registers (moves opposite to road curve) */
static uint8_t sky_r26 = 0;
static uint8_t sky_r27 = 0;

/* Scratch 128-byte scanline buffer for initial Page 0 drawing */
static uint8_t line_buf[SCREEN_BYTES];

/* Sports car 16x16 Sprite Mode 2 patterns (plane 0 = body, plane 1 = trim) */
static const uint8_t car_body_pat[32] = {
    /* Top-left 8x8 */
    0x00, 0x00, 0x03, 0x07, 0x0F, 0x1F, 0x3F, 0x7F,
    /* Bottom-left 8x8 */
    0xFF, 0xFF, 0xFF, 0xFF, 0x7F, 0x7E, 0x3C, 0x3C,
    /* Top-right 8x8 */
    0x00, 0x00, 0xC0, 0xE0, 0xF0, 0xF8, 0xFC, 0xFE,
    /* Bottom-right 8x8 */
    0xFF, 0xFF, 0xFF, 0xFF, 0xFE, 0x7E, 0x3C, 0x3C
};

static const uint8_t car_trim_pat[32] = {
    /* Top-left 8x8: angled windshield glare */
    0x00, 0x00, 0x00, 0x00, 0x03, 0x06, 0x00, 0x00,
    /* Bottom-left 8x8: left taillight + rear badge */
    0x00, 0x3C, 0x24, 0x00, 0x03, 0x00, 0x00, 0x00,
    /* Top-right 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    /* Bottom-right 8x8: right taillight + rear badge */
    0x00, 0x3C, 0x24, 0x00, 0xC0, 0x00, 0x00, 0x00
};

/* Row-by-row color indices for Sprite Mode 2 (0x7400): only static palette slots 1,5,7,11,15 */
static const uint8_t car_body_col[16] = {
    1, 1, 1, 1, 5, 5, 15, 15,
    15, 15, 15, 15, 15, 1, 1, 1
};

static const uint8_t car_trim_col[16] = {
    0, 0, 0, 0, 7, 7, 0, 0,
    0, 11, 7, 0, 7, 0, 0, 0
};

/* Tiny single-sprite traffic car patterns (far 8x8, mid 12x10, near 16x14 screen px) */
static const uint8_t mini_far_pat[32] = {
    /* Top-left 8x8 */
    0x01, 0x03, 0x03, 0x03, 0x00, 0x00, 0x00, 0x00,
    /* Bottom-left 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    /* Top-right 8x8 */
    0x80, 0xC0, 0xC0, 0xC0, 0x00, 0x00, 0x00, 0x00,
    /* Bottom-right 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
};

static const uint8_t mini_mid_pat[32] = {
    /* Top-left 8x8 */
    0x03, 0x07, 0x07, 0x07, 0x06, 0x00, 0x00, 0x00,
    /* Bottom-left 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    /* Top-right 8x8 */
    0xC0, 0xE0, 0xE0, 0xE0, 0x60, 0x00, 0x00, 0x00,
    /* Bottom-right 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
};

static const uint8_t mini_near_pat[32] = {
    /* Top-left 8x8 */
    0x03, 0x07, 0x0F, 0x0F, 0x0F, 0x0C, 0x0C, 0x00,
    /* Bottom-left 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    /* Top-right 8x8 */
    0xC0, 0xE0, 0xF0, 0xF0, 0xF0, 0x30, 0x30, 0x00,
    /* Bottom-right 8x8 */
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
};

#define NUM_TRAFFIC 4

/* Static non-cycling colors for planes 2..5 (indices 1,4,5,7,11) */
static const uint8_t traffic_col[NUM_TRAFFIC][16] = {
    { 11, 5, 11, 11, 11, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, /* Yellow + Cyan */
    {  4, 7,  4,  4,  4, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, /* Blue + White */
    {  7, 5,  7,  7,  7, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, /* White + Cyan */
    { 11, 7, 11, 11, 11, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0 }  /* Yellow + White */
};

static uint8_t tr_active[NUM_TRAFFIC];
static uint8_t tr_wait[NUM_TRAFFIC];
static int8_t  tr_side[NUM_TRAFFIC];
static uint8_t tr_lane[NUM_TRAFFIC];
static uint16_t tr_z[NUM_TRAFFIC];
static uint8_t tr_spd[NUM_TRAFFIC];
static uint8_t traffic_sat[NUM_TRAFFIC * 4];
static uint16_t rng_state = 0x5A3D;

/* 4x4 Bayer ordered dithering threshold matrix (0..15) */
static const uint8_t bayer4[4][4] = {
    {  0,  8,  2, 10 },
    { 12,  4, 14,  6 },
    {  3, 11,  1,  9 },
    { 15,  7, 13,  5 }
};

/* Initial RGB333 palette (3 bits each: R, G, B in 0..7) */
static const uint8_t base_palette[16][3] = {
    { 0, 0, 0 }, /*  0: transparent / black */
    { 1, 1, 1 }, /*  1: dark tire / shadow */
    { 0, 4, 1 }, /*  2: grass A (medium green) */
    { 0, 5, 2 }, /*  3: grass B (light green) */
    { 1, 3, 7 }, /*  4: upper sky blue */
    { 3, 5, 7 }, /*  5: lower sky / cyan */
    { 3, 2, 2 }, /*  6: mountain silhouette */
    { 7, 7, 5 }, /*  7: clouds / sun halo */
    { 6, 1, 1 }, /*  8: curb A (red) / dark red trim */
    { 3, 3, 3 }, /*  9: asphalt A (dark gray) */
    { 4, 4, 4 }, /* 10: asphalt B (light gray) */
    { 7, 6, 1 }, /* 11: bright yellow */
    { 7, 7, 7 }, /* 12: curb B (white) */
    { 7, 6, 1 }, /* 13: center dash A (cycles yellow <-> asphalt) */
    { 4, 4, 4 }, /* 14: center dash B (cycles asphalt <-> yellow) */
    { 7, 1, 1 }  /* 15: car bright red */
};

/* Write a single V9958 RGB333 palette entry via R#16 and port 0x9A */
static void vdp_pal_write(uint8_t idx, uint8_t rb, uint8_t g) __naked {
#pragma save
#pragma disable_warning 85
    (void)idx;
    (void)rb;
    (void)g;
#pragma restore
__asm
    ; __sdcccall(1): A = idx, L = rb ((R<<4)|B), (sp+2) = g
    push ix
    ld   ix, #0
    add  ix, sp
    ld   d, a                   ; D = idx
    ld   e, l                   ; E = rb
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    inc  a
    ld   c, a                   ; C = 0x99 (control)
    di
    out  (c), d                 ; select palette register index
    ld   a, #0x90               ; R#16 | 0x80
    nop
    out  (c), a
    inc  c                      ; C = 0x9A (palette data)
    out  (c), e                 ; (R << 4) | B
    ld   a, 4(ix)               ; G
    nop
    out  (c), a
    ei
    pop  ix
    pop  hl                     ; return addr
    inc  sp                     ; callee cleanup (g)
    jp   (hl)
__endasm;
}

static void set_rgb(uint8_t idx, uint8_t r, uint8_t g, uint8_t b) {
    vdp_pal_write(idx, (uint8_t)(((uint8_t)(r & 7) << 4) | (uint8_t)(b & 7)), (uint8_t)(g & 7));
}

static void init_palette(void) {
    uint8_t i;
    for (i = 0; i < 16; i++) {
        set_rgb(i, base_palette[i][0], base_palette[i][1], base_palette[i][2]);
    }
}

/* Swap paired road/grass/curb/dash colors for forward 3D motion */
static void update_road_palette(uint8_t phase) {
    if (phase == 0) {
        set_rgb(2,  0, 4, 1); set_rgb(3,  0, 5, 2); /* grass */
        set_rgb(8,  6, 1, 1); set_rgb(12, 7, 7, 7); /* curb */
        set_rgb(9,  3, 3, 3); set_rgb(10, 4, 4, 4); /* asphalt */
        set_rgb(13, 7, 6, 1); set_rgb(14, 4, 4, 4); /* center dash */
    } else {
        set_rgb(2,  0, 5, 2); set_rgb(3,  0, 4, 1); /* grass */
        set_rgb(8,  7, 7, 7); set_rgb(12, 6, 1, 1); /* curb */
        set_rgb(9,  4, 4, 4); set_rgb(10, 3, 3, 3); /* asphalt */
        set_rgb(13, 4, 4, 4); set_rgb(14, 7, 6, 1); /* center dash */
    }
}

/* Pack two 4-bit SCREEN 5 pixels into line_buf */
static void put_px(uint8_t x, uint8_t color) {
    uint8_t idx = (uint8_t)(x >> 1);
    if (x & 1) {
        line_buf[idx] = (uint8_t)((line_buf[idx] & 0xF0) | (color & 0x0F));
    } else {
        line_buf[idx] = (uint8_t)((line_buf[idx] & 0x0F) | (uint8_t)(color << 4));
    }
}

/* Fill entire 256-pixel scanline buffer with one color */
static void fill_line(uint8_t color) {
    uint8_t b = (uint8_t)((uint8_t)(color << 4) | (color & 0x0F));
    uint8_t i;
    for (i = 0; i < SCREEN_BYTES; i++) {
        line_buf[i] = b;
    }
}

/* Seamless 256-px mountain ridge height at column x */
static uint8_t mountain_top(uint8_t x) {
    /* Triangle-wave peaks tiled across 256 px so parallax wraps cleanly */
    uint8_t p1 = (uint8_t)(x & 63);
    uint8_t h1 = (p1 < 32) ? p1 : (uint8_t)(63 - p1);
    uint8_t p2 = (uint8_t)((x + 20) & 127);
    uint8_t h2 = (p2 < 64) ? (uint8_t)(p2 >> 1) : (uint8_t)((127 - p2) >> 1);
    uint8_t h = (uint8_t)((uint8_t)(h1 >> 1) + (uint8_t)(h2 >> 1));
    return (uint8_t)(90 - h);
}

/* Draw sky, sun, clouds, and straight perspective road once to Page 0 */
static void draw_scene(void) {
    uint16_t y;
    uint16_t x;
    uint8_t d;

    /* Sky (y = 0..95) with 4x4 Bayer ordered dithering gradient (blue 4 -> cyan 5) */
    for (y = 0; y < SKY_LINES; y++) {
        uint8_t mtop;
        if (y < 20) {
            fill_line(4);
        } else if (y >= 80) {
            fill_line(5);
        } else {
            uint8_t lvl = (uint8_t)((y - 16) >> 2); /* 1..15 (4 scanlines per step) */
            const uint8_t *row = bayer4[y & 3];
            uint8_t c0 = (row[0] < lvl) ? 5 : 4;
            uint8_t c1 = (row[1] < lvl) ? 5 : 4;
            uint8_t c2 = (row[2] < lvl) ? 5 : 4;
            uint8_t c3 = (row[3] < lvl) ? 5 : 4;
            uint8_t b_even = (uint8_t)((uint8_t)(c0 << 4) | c1);
            uint8_t b_odd  = (uint8_t)((uint8_t)(c2 << 4) | c3);
            uint8_t i;
            for (i = 0; i < SCREEN_BYTES; i += 2) {
                line_buf[i]     = b_even;
                line_buf[i + 1] = b_odd;
            }
        }

        /* Warm sun at (180, 52) */
        if (y >= 39 && y <= 65) {
            int16_t dy = (int16_t)y - 52;
            int16_t dy2 = dy * dy;
            for (x = 167; x <= 193; x++) {
                int16_t dx = (int16_t)x - 180;
                if (dx * dx + dy2 <= 169) {
                    put_px((uint8_t)x, 11);
                }
            }
        }

        /* Simple layered clouds */
        if (y >= 20 && y <= 34) {
            for (x = 32; x < 84; x++) {
                uint8_t cy = (uint8_t)(y - 20);
                if (cy >= 6 || (x >= 44 && x < 72)) {
                    put_px((uint8_t)x, 7);
                }
            }
        }
        if (y >= 16 && y <= 28) {
            for (x = 128; x < 164; x++) {
                uint8_t cy = (uint8_t)(y - 16);
                if (cy >= 5 || (x >= 136 && x < 156)) {
                    put_px((uint8_t)x, 7);
                }
            }
        }

        /* Seamless distant mountain range */
        for (x = 0; x < 256; x++) {
            mtop = mountain_top((uint8_t)x);
            if ((uint8_t)y >= mtop) {
                put_px((uint8_t)x, 6);
            }
        }

        bios_ldirvm((uint16_t)(y * SCREEN_BYTES), line_buf, SCREEN_BYTES);
    }

    /* Straight perspective road centered at x = 128 (y = 96..211) */
    for (d = 0; d < ROAD_LINES; d++) {
        uint8_t band = (uint8_t)(((uint16_t)640 / (uint16_t)(d + 10)) & 1);
        uint8_t c_grass = band ? 2 : 3;
        uint8_t c_curb  = band ? 8 : 12;
        uint8_t c_road  = band ? 9 : 10;
        uint8_t c_dash  = band ? 13 : 14;

        uint8_t hw = (uint8_t)(8 + (uint16_t)d * 68 / 115);   /* road half-width */
        uint8_t cw = (uint8_t)(2 + (uint16_t)d * 9 / 115);    /* curb width */
        uint8_t dw = (d >= 16) ? (uint8_t)(1 + (uint16_t)d * 3 / 115) : 0;

        uint16_t lx = (uint16_t)(128 - hw);
        uint16_t rx = (uint16_t)(128 + hw);
        uint16_t lcx = (lx > cw) ? (uint16_t)(lx - cw) : 0;
        uint16_t rcx = (uint16_t)(rx + cw);

        fill_line(c_grass);
        for (x = lcx; x < rcx; x++) {
            uint8_t col;
            if (x < lx || x >= rx) {
                col = c_curb;
            } else if (dw && x >= (uint16_t)(128 - dw) && x < (uint16_t)(128 + dw)) {
                col = c_dash;
            } else {
                col = c_road;
            }
            put_px((uint8_t)x, col);
        }

        bios_ldirvm((uint16_t)((uint16_t)(SKY_LINES + d) * SCREEN_BYTES), line_buf, SCREEN_BYTES);
    }
}

/*
 * Startup lookup-table builder for a single road curvature.
 * Walks bottom-to-top using precomputed quadratic weight deltas (0..3)
 * and encodes signed horizontal shift dx into V9958 R#26/R#27.
 */
static void compute_scroll_tables_to(int16_t curve, uint8_t *dst) __naked {
#pragma save
#pragma disable_warning 85
    (void)curve;
    (void)dst;
#pragma restore
__asm
    ; __sdcccall(1): HL = curve (-54..+54), DE = dst (232 bytes)
    push hl                     ; save curve
    ld   hl, #231
    add  hl, de
    ex   de, hl                 ; DE = dst + 231 (walks backward)
    ld   hl, #(_curve_dw + 115) ; HL = &curve_dw[115] (walks backward)
    ld   b, #116                ; B  = 116 road scanlines
    exx                         ; move HL, DE, B to alt bank
    pop  bc                     ; main BC = curve
    ld   hl, #0                 ; main HL = acc = 0
    exx                         ; enter alt bank for loop start
90100$:
    ld   a, (hl)                ;  7T: wdiff (0..3)
    dec  hl                     ;  6T
    exx                         ;  4T -> main bank: HL=acc, BC=curve
    or   a                      ;  4T
    jr   z, 90102$              ;  7/12T
    add  hl, bc                 ; 11T (w >= 1)
    dec  a                      ;  4T
    jr   z, 90102$              ;  7/12T
    add  hl, bc                 ; 11T (w >= 2)
    dec  a                      ;  4T
    jr   z, 90102$              ;  7/12T
    add  hl, bc                 ; 11T (w == 3)
90102$:
    ; Signed 16-bit dx = acc >> 7 (always fits in signed 8-bit -56..+55)
    ld   a, l                   ;  4T
    add  a, a                   ;  4T -> carry = bit 7 of L
    ld   a, h                   ;  4T
    rla                         ;  4T -> A = dx
    exx                         ;  4T -> alt bank
    ld   c, a                   ;  4T -> alt C = dx
    and  #0x07                  ;  7T -> A = r27 (0..7)
    ld   (de), a                ;  7T -> road_regs[2*i + 1] = r27
    dec  de                     ;  6T
    sub  c                      ;  4T -> A = r27 - dx (exact multiple of 8)
    rrca                        ;  4T
    rrca                        ;  4T
    rrca                        ;  4T
    and  #0x1F                  ;  7T -> A = r26 mod 32 (single-page SCREEN 5)
    ld   (de), a                ;  7T -> road_regs[2*i] = r26
    dec  de                     ;  6T
    djnz 90100$                 ; 13T
    exx                         ; restore main bank before returning
    ret
__endasm;
}

static uint8_t next_rand(void) {
    rng_state ^= (uint16_t)(rng_state << 7);
    rng_state ^= (uint16_t)(rng_state >> 9);
    rng_state ^= (uint16_t)(rng_state << 8);
    return (uint8_t)(rng_state & 0xFF);
}

static void init_car_sprite(void) {
    uint8_t sat[8];
    uint8_t p;
    msx_sprite_mode(SPRITE_16X16_MAG);
    /* Clear all Sprite Mode 2 VRAM tables cleanly across 64KB address space */
    vdp_fill16(VRAM_SPR_COL,  512, 0x00);
    vdp_fill16(VRAM_SPR_PAT, 2048, 0x00);
    vdp_fill16(VRAM_SPR_ATTR, 128, 0x00);
    /* Planes 2..5 use 0xD4 (hidden when idle); planes 6..31 terminate at Y=0xD8 */
    for (p = 2; p < 2 + NUM_TRAFFIC; p++) {
        vdp_poke((uint16_t)(VRAM_SPR_ATTR + (uint16_t)p * 4), 0xD4);
    }
    for (p = 2 + NUM_TRAFFIC; p < 32; p++) {
        vdp_poke((uint16_t)(VRAM_SPR_ATTR + (uint16_t)p * 4), 0xD8);
    }

    bios_ldirvm(VRAM_SPR_PAT,       car_body_pat, 32);
    bios_ldirvm(VRAM_SPR_PAT + 32,  car_trim_pat, 32);
    bios_ldirvm(VRAM_SPR_PAT + 64,  mini_far_pat, 32);
    bios_ldirvm(VRAM_SPR_PAT + 96,  mini_mid_pat, 32);
    bios_ldirvm(VRAM_SPR_PAT + 128, mini_near_pat, 32);

    bios_ldirvm(VRAM_SPR_COL,      car_trim_col, 16);
    bios_ldirvm(VRAM_SPR_COL + 16, car_body_col, 16);
    for (p = 0; p < NUM_TRAFFIC; p++) {
        bios_ldirvm((uint16_t)(VRAM_SPR_COL + (uint16_t)(p + 2) * 16), traffic_col[p], 16);
        tr_active[p] = 0;
        tr_wait[p] = (uint8_t)(4 + p * 18);
        traffic_sat[p * 4]     = 0xD4;
        traffic_sat[p * 4 + 1] = 0;
        traffic_sat[p * 4 + 2] = 8;
        traffic_sat[p * 4 + 3] = 0;
    }

    /* Plane 0 = trim overlay, plane 1 = red body (planes 2..5 = passing cars) */
    sat[0] = 171; sat[1] = 112; sat[2] = 4; sat[3] = 0;
    sat[4] = 171; sat[5] = 112; sat[6] = 0; sat[7] = 0;
    bios_ldirvm(VRAM_SPR_ATTR, sat, 8);
}

static void move_car(uint8_t x) {
    vdp_poke(VRAM_SPR_ATTR + 1, x);
    vdp_poke(VRAM_SPR_ATTR + 5, x);
}

/* Fast signed (curve * w) >> 7 helper in Z80 asm (avoids __mulint overhead) */
static int8_t mul_curve_w(int8_t c, uint8_t w) __naked {
#pragma save
#pragma disable_warning 85
    (void)c;
    (void)w;
#pragma restore
__asm
    ; __sdcccall(1): A = c (-56..+56), L = w (0..127) -> returns A = (c * w) >> 7
    or   a
    ret  z
    ld   e, a                   ; save sign in E (bit 7)
    jp   p, 90301$
    neg                         ; A = |c| (1..56)
90301$:
    ld   d, a                   ; D = |c|
    ld   a, l                   ; A = w (0..127)
    or   a
    ret  z
    add  a, a                   ; shift bit 6 of w into bit 7
    ld   c, a
    ld   hl, #0
    ld   b, #7
90302$:
    add  hl, hl
    sla  c
    jr   nc, 90303$
    ld   a, l
    add  a, d
    ld   l, a
    jr   nc, 90303$
    inc  h
90303$:
    djnz 90302$
    add  hl, hl                 ; H = (|c| * w) >> 7
    ld   a, h
    bit  7, e
    ret  z
    neg
    ret
__endasm;
}

static void update_traffic(int8_t curve) {
    uint8_t i;
    uint8_t idx = 0;
    for (i = 0; i < NUM_TRAFFIC; i++, idx += 4) {
        if (!tr_active[i]) {
            if (tr_wait[i] > 0) {
                tr_wait[i]--;
            } else {
                uint8_t r = next_rand();
                tr_active[i] = 1;
                tr_side[i] = (r & 1) ? 1 : -1;
                tr_lane[i] = (uint8_t)((r >> 1) & 3);
                tr_z[i] = 0x0600;
                tr_spd[i] = (uint8_t)(((r >> 3) & 0x0F) << 3);
            }
            traffic_sat[idx] = 0xD4;
        } else {
            uint16_t z = tr_z[i];
            uint8_t d = (uint8_t)(z >> 8);
            z += (uint16_t)(0x0038 + ((uint16_t)d << 3) + tr_spd[i]);
            tr_z[i] = z;
            d = (uint8_t)(z >> 8);
            if (d >= 129) {
                tr_active[i] = 0;
                tr_wait[i] = (uint8_t)(10 + (next_rand() & 0x3F));
                traffic_sat[idx] = 0xD4;
            } else {
                uint8_t pat;
                uint8_t spr_y;
                uint8_t hw;
                uint8_t lane;
                uint8_t off;
                uint8_t w;
                int16_t spr_x;

                if (d < 22) {
                    pat = 8;
                    spr_y = (uint8_t)(95 + d - 6);
                } else if (d < 54) {
                    pat = 12;
                    spr_y = (uint8_t)(95 + d - 9);
                } else {
                    pat = 16;
                    spr_y = (uint8_t)(95 + d - 13);
                }

                hw = (uint8_t)(8 + (d >> 1) + (d >> 3));
                lane = tr_lane[i];
                off = (uint8_t)(hw >> 1);
                if (lane & 1) off = (uint8_t)(off + (uint8_t)(hw >> 4));
                if (lane & 2) off = (uint8_t)(off + (uint8_t)(hw >> 3));

                w = (d < ROAD_LINES) ? curve_weight[d] : 0;
                spr_x = (int16_t)112 + (int16_t)mul_curve_w(curve, w) + (tr_side[i] < 0 ? -(int16_t)off : (int16_t)off);

                if (spr_x < 0 || spr_x > 248 || spr_y >= 211) {
                    traffic_sat[idx] = 0xD4;
                } else {
                    traffic_sat[idx]     = spr_y;
                    traffic_sat[idx + 1] = (uint8_t)spr_x;
                    traffic_sat[idx + 2] = pat;
                }
            }
        }
    }
    bios_ldirvm(VRAM_SPR_ATTR + 8, traffic_sat, NUM_TRAFFIC * 4);
}

/*
 * Disable interrupts, apply sky parallax, and arm V9958 R#19 horizontal
 * line latch (S#1 bit 0 = FH) for scanline 94 (1 line above the horizon).
 * Doing this before compute_scroll_tables() lets the table rebuild run
 * freely across the rest of VBLANK plus all 94 sky scanlines.
 */
static void prepare_raster_frame(void) __naked {
__asm
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    inc  a
    ld   c, a                   ; C = VDP control port (0x99)

    di

    ; Apply sky parallax (border stays black R#7 = 0)
    ld   a, (_sky_r26)
    out  (c), a
    ld   a, #0x9A               ; R#26 | 0x80
    nop
    out  (c), a
    ld   a, (_sky_r27)
    out  (c), a
    ld   a, #0x9B               ; R#27 | 0x80
    nop
    out  (c), a

    ; Select S#1 (R#15 = 1) and read it to clear any stale FH flag
    ld   a, #1
    out  (c), a
    ld   a, #0x8F
    nop
    out  (c), a
    in   a, (c)

    ; Restore S#0 before re-enabling BIOS interrupts (BIOS ISR expects S#0).
    ; IE1 stays 0: the V9958 still latches FH in S#1 at the R#19 horizon line
    ; without generating a line interrupt (which would conflict with the BIOS ISR).
    xor  a
    out  (c), a
    ld   a, #0x8F               ; R#15 = 0 (S#0)
    nop
    out  (c), a
    ei
    ret
__endasm;
}

/* Apply the current frame's sky parallax scroll before the road raster. */
static void apply_sky_scroll(void) __naked {
__asm
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    inc  a
    ld   c, a                   ; C = VDP control port (0x99)
    di
    ld   a, (_sky_r26)
    out  (c), a
    ld   a, #0x9A               ; R#26 | 0x80
    nop
    out  (c), a
    ld   a, (_sky_r27)
    out  (c), a
    ld   a, #0x9B               ; R#27 | 0x80
    nop
    out  (c), a
    ei
    ret
__endasm;
}

/* Wait for one complete VBLANK using S#2 VR polling, without interrupt dependency. */
static void sync_vblank(void) __naked {
__asm
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    inc  a
    ld   c, a                   ; C = VDP control port (0x99)
    di
    ld   a, #2
    out  (c), a
    ld   a, #0x8F               ; R#15 = 2 (S#2: bit 6 = VR, bit 5 = HR)
    nop
    out  (c), a
90010$:
    in   a, (c)
    bit  6, a                   ; VR == 1 -> VBLANK
    jr   z, 90010$
90011$:
    in   a, (c)
    bit  6, a                   ; VR == 0 -> active display
    jr   nz, 90011$
    ; Restore S#0 before EI so the BIOS VBLANK handler sees S#0.
    xor  a
    out  (c), a
    ld   a, #0x8F               ; R#15 = 0 (S#0)
    nop
    out  (c), a
    ei
    ret
__endasm;
}

/*
 * Wait for the R#19 horizon line latch (S#1 bit 0 = FH at scanline 94),
 * then run the per-scanline V9958 R#26/R#27 raster burst for all 116 road
 * scanlines (y = 96..211).
 *
 * The V9958 sets FH when it starts scanning the R#19 line even with IE1 = 0,
 * so we poll FH without enabling line interrupts (avoiding a BIOS ISR storm).
 * C frame work therefore runs in VBLANK + early sky lines of the SAME frame,
 * and the road raster executes on every frame, not every other frame.
 *
 * Always restores R#15 = 0 (S#0) before EI so the BIOS VBLANK handler works.
 */
static void finish_road_raster(void) __naked {
__asm
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    inc  a
    ld   c, a                   ; C = VDP control port (0x99)

    di
    ; Select S#1 (R#15 = 1) and wait for FH (latched at line 94 by R#19)
    ld   a, #1
    out  (c), a
    ld   a, #0x8F
    nop
    out  (c), a
90020$:
    in   a, (c)
    bit  0, a                   ; FH == 1 -> horizon reached
    jr   z, 90020$

    ; Select S#2 (R#15 = 2) for HR/VR polling
    ld   a, #2
    out  (c), a
    ld   a, #0x8F
    nop
    out  (c), a

    ; Leave line 94 HBLANK cleanly so the first write lands on line 96
90002$:
    in   a, (c)
    bit  6, a                   ; VR == 1 -> VBLANK, exit safely
    jr   nz, 90007$
    bit  5, a                   ; HR == 0 -> active display of line 95
    jr   nz, 90002$

    ; Road raster loop: 116 scanlines, pre-fetching [R#26, R#27] from active LUT entry
    ld   hl, (_road_ptr)
    ld   b, #116
90004$:
    ld   d, (hl)                ; 7T: R#26 coarse shift (8px units)
    inc  hl
    ld   e, (hl)                ; 7T: R#27 fine shift (0..7px)
    inc  hl

    ; Wait for HR == 1 (HBLANK before next scanline)
90005$:
    in   a, (c)
    bit  6, a                   ; VR == 1 -> VBLANK reached, exit safely
    jr   nz, 90007$
    bit  5, a
    jr   z, 90005$

    ; Tight 62T burst: write R#26 then R#27
    out  (c), d
    ld   a, #0x9A               ; R#26 | 0x80
    out  (c), a
    out  (c), e
    ld   a, #0x9B               ; R#27 | 0x80
    out  (c), a

    ; Wait for HR == 0 so we do not re-trigger on the same HBLANK
90006$:
    in   a, (c)
    bit  6, a
    jr   nz, 90007$
    bit  5, a
    jr   nz, 90006$

    djnz 90004$

90007$:
    ; Wait until line 211 completes and VBLANK (VR == 1) begins
90008$:
    in   a, (c)
    bit  6, a
    jr   z, 90008$

    ; Prepare next frame sky scroll right at VBLANK start
    ld   a, (_sky_r26)
    out  (c), a
    ld   a, #0x9A               ; R#26 = sky parallax
    nop
    out  (c), a
    ld   a, (_sky_r27)
    out  (c), a
    ld   a, #0x9B               ; R#27 = sky parallax
    nop
    out  (c), a

    ; Disable IE1 (R#0 bit 4 = 0), clear latched FH via S#1, restore S#0
    ld   a, (0xF3DF)            ; RG0SAV (IE1 = 0)
    and  #0xEF
    out  (c), a
    ld   a, #0x80
    nop
    out  (c), a
    ld   a, #1
    out  (c), a
    ld   a, #0x8F               ; R#15 = 1 (S#1)
    nop
    out  (c), a
    in   a, (c)                 ; clear latched FH
    xor  a
    out  (c), a
    ld   a, #0x8F               ; R#15 = 0 (S#0 for BIOS VBLANK ISR!)
    nop
    out  (c), a

    ei
    ret
__endasm;
}

#define P_DEBUG_MODE            0x2E
#define P_DEBUG_DATA            0x2F
__sfr __at(P_DEBUG_MODE) io_Debug_Mode; // Mode Set Register. (Write only)
__sfr __at(P_DEBUG_DATA) io_Debug_Data; // Data Register. (Write only)

void debug(const uint8_t* format, ...)
{
    va_list args;

    va_start(args, format);
    uint16_t val = ((uint16_t)args - sizeof(format));
    va_end(args);

    io_Debug_Mode = 1;
    io_Debug_Data = val & 0xFF; // low byte
    io_Debug_Data = val >> 8; // high byte
}

void main(void) {
    uint8_t d;
    int8_t curve_fp = 0;
    int8_t curve_idx = 0;
    int8_t curve = 0;
    uint8_t car_x;
    uint8_t prev_car_x = 112;
    uint8_t frame = 0;
    uint8_t phase = 0;
    uint8_t dir;

    /* MSX Main ROM 0x002D: 0=MSX1, 1=MSX2, 2=MSX2+, 3=turbo R */
    if (msx_machine() < 2) {
        bios_chgmod(1);
        bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
        bios_cls();
        bios_posit(3, 10);
        msx_print("MSX2+ OR TURBO R REQUIRED!");
        bios_posit(3, 12);
        msx_print("SELECT MSX2+ IN WEBMSX.");
        while (1) {
            msx_wait_vblank();
        }
    }

    debug("%s\n", "Starting ROM...");

    /* Precompute quadratic perspective bend weights (0..127) and deltas */
    for (d = 0; d < ROAD_LINES; d++) {
        uint16_t inv = (uint16_t)(ROAD_LINES - 1 - d);
        curve_weight[d] = (uint8_t)((inv * inv) / 104);
    }
    for (d = 0; d < ROAD_LINES - 1; d++) {
        curve_dw[d] = (uint8_t)(curve_weight[d] - curve_weight[d + 1]);
    }
    curve_dw[ROAD_LINES - 1] = 0;

    /* Precompute all 37 road curvature LUT entries (-54..+54 in steps of 3) */
    for (d = 0; d <= CURVE_STEPS * 2; d++) {
        int16_t cv = (int16_t)((int8_t)d - CURVE_STEPS) * 3;
        compute_scroll_tables_to(cv, road_lut[d]);
    }
    road_ptr = road_lut[CURVE_STEPS];

    bios_chgmod(5);              /* SCREEN 5: 256x212, 16 colors */
    bios_color(12, 0, 0);        /* Black border (R#7 = 0) */
    init_palette();

    /* Enable V9958 left 8-pixel mask (R#25 bit 1 = MSK) */
    bios_wrtvdp(25, 0x02);
    *(volatile uint8_t *)0xFFFA = 0x02; /* RG25SAV mirror */

    /* Configure horizon scanline latch at y = 94 (with R#23 vertical scroll = 0) */
    bios_wrtvdp(23, 0);
    bios_wrtvdp(19, 94);

    draw_scene();
    init_car_sprite();

    /* Sync once to VBLANK before entering the steady-state 1-frame loop */
    sync_vblank();

    while (1) {
        /*
         * We arrive here right after finish_road_raster() hit VBLANK (line 212)
         * and executed EI, so BIOS H.TIMI has already serviced this frame.
         * Do NOT call msx_wait_vblank() here or we would skip every other frame.
         */
        /* Arm the horizon latch immediately at VBLANK, before C frame work. */
        prepare_raster_frame();

        /* Read arrow keys (0), Joystick 1 (1), or Joystick 2 (2) */
        dir = bios_gtstck(0);
        if (dir == STICK_CENTER) dir = bios_gtstck(1);
        if (dir == STICK_CENTER) dir = bios_gtstck(2);
        if (dir == STICK_LEFT || dir == STICK_UP_LEFT || dir == STICK_DN_LEFT) {
            if (curve_fp > -(CURVE_STEPS * 2)) curve_fp -= 2;
        } else if (dir == STICK_RIGHT || dir == STICK_UP_RIGHT || dir == STICK_DN_RIGHT) {
            if (curve_fp < (CURVE_STEPS * 2)) curve_fp += 2;
        } else {
            /* Relax smoothly back toward a straight road */
            if (curve_fp > 0) curve_fp--;
            else if (curve_fp < 0) curve_fp++;
        }

        curve_idx = (int8_t)(curve_fp >> 1);
        curve = (int8_t)(curve_idx + (int8_t)(curve_idx << 1));
        road_ptr = road_lut[curve_idx + CURVE_STEPS];

        /* Cycle road palette every 4 frames for forward motion */
        frame++;
        if ((frame & 3) == 0) {
            phase ^= 1;
            update_road_palette(phase);
        }

        /* Nudge sports car slightly into the turn */
        car_x = (uint8_t)(112 + (curve / 8));
        if (car_x != prev_car_x) {
            move_car(car_x);
            prev_car_x = car_x;
        }
        update_traffic(curve);

        /* Compute sky parallax registers (opposite direction to curve) */
        {
            int16_t sky_dx = (int16_t)(-(curve / 4));
            uint8_t sr27 = (uint8_t)(sky_dx & 7);
            sky_r27 = sr27;
            sky_r26 = (uint8_t)(((int16_t)sr27 - sky_dx) >> 3) & 0x3F;
        }

        apply_sky_scroll();

        /* Run per-scanline road raster for the already-armed horizon latch */
        finish_road_raster();

        // debug message
        debug("%s\n", "frame finished");
    }
}
`,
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
    name: 'bios_chgmod / bios_color',
    syntax: 'bios_chgmod(mode); bios_color(fg, bg, bd);',
    category: 'C (msx.h)',
    description: 'Switches MSX video mode (0–3) and sets foreground, background, and border colors.',
    snippet: 'bios_chgmod(1);\nbios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);\nbios_cls();',
    mode: 'c',
  },
  {
    name: 'bios_posit / msx_print',
    syntax: 'bios_posit(x, y); msx_print(str);',
    category: 'C (msx.h)',
    description: 'Positions text cursor (1-based) and prints a null-terminated string via BIOS CHPUT.',
    snippet: 'bios_posit(8, 10);\nmsx_print("HELLO MSX!");',
    mode: 'c',
  },
  {
    name: 'bios_wrtvrm / vdp_poke / vdp_fill16 / bios_filvrm / bios_wrtvdp',
    syntax: 'bios_wrtvrm(addr, val); vdp_poke(addr, val); vdp_fill16(addr, len, val); bios_filvrm(addr, len, val); bios_wrtvdp(reg, val);',
    category: 'C (msx.h)',
    description: 'Writes to VRAM via BIOS or direct 16-bit V9938/V9958 R#14 banking, fills VRAM through either direct 16-bit fill or BIOS fill, and writes VDP registers.',
    snippet: 'vdp_poke(VRAM_SPR_ATTR + 1, x);\nvdp_fill16(VRAM_SPR_COL, 512, 0x00);\nbios_wrtvdp(25, 0x02);',
    mode: 'c',
  },
  {
    name: 'bios_wrtpsg / bios_beep',
    syntax: 'bios_wrtpsg(reg, val);',
    category: 'C (msx.h)',
    description: 'Controls AY-3-8910 PSG sound registers directly from C code.',
    snippet: 'bios_wrtpsg(0, 120);\nbios_wrtpsg(7, 0x3E);\nbios_wrtpsg(8, 10);',
    mode: 'c',
  },
  {
    name: 'bios_gtstck / bios_gttrig',
    syntax: 'uint8_t d = bios_gtstck(0);',
    category: 'C (msx.h)',
    description: 'Reads cursor keys/joystick direction (STICK_*) and trigger button state.',
    snippet: 'if (bios_gtstck(0) == STICK_RIGHT) {\n    x++;\n}',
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
    name: 'msx_machine',
    syntax: 'uint8_t m = msx_machine();',
    category: 'C (msx.h)',
    description: 'Returns the active MSX machine model from BIOS (0=MSX1, 1=MSX2, 2=MSX2+, 3=turbo R).',
    snippet: 'if (msx_machine() < 2) {\n    msx_print("MSX2+ required");\n}',
    mode: 'c',
  },
  {
    name: 'msx_vblank_set / msx_vblank_clear',
    syntax: 'msx_vblank_set(my_vblank_callback);',
    category: 'C (msx.h)',
    description: 'Installs or uninstalls a custom C or Z80 assembly callback to run on every 50Hz/60Hz VBLANK via BIOS H.TIMI hook (0xFD9F).',
    snippet: 'void my_isr(void) {\n    raster_counter++;\n}\n// in main:\nmsx_vblank_set(my_isr);',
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
    snippet: 'if (msx_sprite_overlap(px, py, ex, ey, 16)) {\n    bios_beep();\n}',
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

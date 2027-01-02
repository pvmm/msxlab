#include "msx.h"
#include <stdarg.h>

extern void msx_debug_send(uint16_t val);

/* OpenMSX debug device: send the variadic argument pointer via ports 0x2E/0x2F */
void msx_debug(const char *format, ...) {
    va_list args;
    va_start(args, format);
    uint16_t val = ((uint16_t)args - sizeof(format));
    va_end(args);
    msx_debug_send(val);
}

/* Direct V9938/V9958 16-bit VRAM fill via R#14 */
void vdp_fill16(uint16_t addr, uint16_t len, uint8_t val) __naked {
#pragma save
#pragma disable_warning 85
    (void)addr;
    (void)len;
    (void)val;
#pragma restore
__asm
    ; __sdcccall(1): HL = addr, DE = len, (sp+2) = val (callee-cleanup)
    ld   a, d
    or   e
    jr   z, 90202$
    push ix
    ld   ix, #0
    add  ix, sp
    ld   b, 4(ix)               ; B = val
    pop  ix
    ld   a, h
    rlca
    rlca
    and  #0x03                  ; A = R#14 bank
    push af
    ld   a, h
    and  #0x3F
    or   #0x40
    ld   h, a                   ; H = addr mid | 0x40
    ld   a, (0x0007)
    ld   c, a
    inc  c                      ; C = 0x99
    pop  af
    di
    out  (c), a
    ld   a, #0x8E               ; R#14 = bank
    nop
    out  (c), a
    out  (c), l
    nop
    out  (c), h
    dec  c                      ; C = 0x98
90201$:
    out  (c), b
    dec  de
    ld   a, d
    or   e
    jr   nz, 90201$
    inc  c                      ; C = 0x99 (restore R#14 = 0)
    xor  a
    out  (c), a
    ld   a, #0x8E
    nop
    out  (c), a
    ei
90202$:
    pop  hl
    inc  sp
    jp   (hl)
__endasm;
}

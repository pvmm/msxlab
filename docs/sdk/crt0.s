    .module crt0
    .globl _main
    .globl l__DATA
    .globl s__DATA
    .globl l__INITIALIZER
    .globl s__INITIALIZED
    .globl s__INITIALIZER

    .area _HEADER (ABS)
    .org 0x4000
    .db 0x41, 0x42
    .dw init
    .dw 0x0000, 0x0000, 0x0000
    .dw 0x0000, 0x0000, 0x0000

    .area _HOME
    .area _CODE
    .area _INITIALIZER
    .area _GSINIT
    .area _GSFINAL
    .area _DATA
    .area _INITIALIZED
    .area _BSEG
    .area _BSS
    .area _HEAP

    .area _CODE
init:
    di
    ld sp, #0xF380
    ; Zero uninitialized RAM (_DATA)
    ld bc, #l__DATA
    ld a, b
    or c
    jr z, skip_zero
    ld hl, #s__DATA
    ld (hl), #0x00
    dec bc
    ld a, b
    or c
    jr z, skip_zero
    ld de, #s__DATA + 1
    ldir
skip_zero:
    ; Copy initialized globals from ROM (_INITIALIZER) to RAM (_INITIALIZED)
    ld bc, #l__INITIALIZER
    ld a, b
    or c
    jr z, skip_init
    ld hl, #s__INITIALIZER
    ld de, #s__INITIALIZED
    ldir
skip_init:
    ei
    call gsinit
    call _main
halt_loop:
    halt
    jr halt_loop

    .area _GSINIT
gsinit:
    .area _GSFINAL
    ret

    .area _CODE
; All MSX BIOS wrappers follow SDCC 4.x __sdcccall(1) ABI.
; Functions with stack args must perform callee-cleanup before returning.

_msx_cls::
    push ix
    xor a
    call 0x00C3
    pop ix
    ret

_msx_chgmod::
    push ix
    call 0x005F
    pop ix
    ret

_msx_color::
    ld (0xF3E9), a
    ld a, l
    ld (0xF3EA), a
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ld (0xF3EB), a
    push ix
    call 0x0062
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_chput::
    push ix
    call 0x00A2
    pop ix
    ret

_msx_posit::
    ld h, a
    push ix
    call 0x00C6
    pop ix
    ret

_msx_print::
    push ix
msx_print_loop:
    ld a, (hl)
    or a
    jr z, msx_print_done
    call 0x00A2
    inc hl
    jr msx_print_loop
msx_print_done:
    pop ix
    ret

_msx_print_hex8::
    push ix
    push af
    rrca
    rrca
    rrca
    rrca
    call msx_hex_nibble
    pop af
    call msx_hex_nibble
    pop ix
    ret
msx_hex_nibble:
    and #0x0F
    add a, #0x30
    cp #0x3A
    jr c, msx_hex_emit
    add a, #0x07
msx_hex_emit:
    jp 0x00A2

_msx_print_u16::
    ; HL = value
    push ix
    ld b, #0
    ld de, #10000
    call msx_div_digit
    ld de, #1000
    call msx_div_digit
    ld de, #100
    call msx_div_digit
    ld de, #10
    call msx_div_digit
    ld a, l
    add a, #0x30
    call 0x00A2
    pop ix
    ret
msx_div_digit:
    xor a
msx_div_sub:
    or a
    sbc hl, de
    jr c, msx_div_add
    inc a
    jr msx_div_sub
msx_div_add:
    add hl, de
    or a
    jr nz, msx_div_show
    bit 0, b
    ret z
msx_div_show:
    set 0, b
    add a, #0x30
    call 0x00A2
    ret

_msx_beep::
    push ix
    call 0x00C0
    pop ix
    ret

_msx_gicini::
    push ix
    call 0x0090
    pop ix
    ret

_msx_wrtpsg::
    ; A = reg, L = val -> BIOS expects A = reg, E = val
    ld e, l
    push ix
    call 0x0093
    pop ix
    ret

_msx_rdpsg::
    push ix
    call 0x0096
    pop ix
    ret

_msx_wait_vblank::
    halt
    ret

_msx_gtstck::
    push ix
    call 0x00D5
    pop ix
    ret

_msx_gttrig::
    push ix
    call 0x00D8
    pop ix
    ret

_msx_chget::
    push ix
    call 0x009F
    pop ix
    ret

_msx_chsns::
    push ix
    call 0x009C
    pop ix
    ld a, #0
    ret z
    inc a
    ret

_msx_snsmat::
    push ix
    call 0x0141
    pop ix
    ret

_msx_kilbuf::
    push ix
    call 0x0156
    pop ix
    ret

_msx_wrtvrm::
    ; HL = addr, (sp+2) = val (1 byte, callee-cleanup)
    ex de, hl
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ex de, hl
    push ix
    call 0x004D
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_rdvrm::
    push ix
    call 0x004A
    pop ix
    ret

_msx_filvrm::
    ; HL = addr, DE = len, (sp+2) = val (1 byte, callee-cleanup)
    ld b, d
    ld c, e
    push hl
    ld hl, #4
    add hl, sp
    ld a, (hl)
    pop hl
    push ix
    call 0x0056
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_ldirvm::
    ; HL = vram_dst, DE = ram_src, (sp+2) = len (2 bytes, callee-cleanup)
    push ix
    ld ix, #0
    add ix, sp
    ld c, 4(ix)
    ld b, 5(ix)
    ex de, hl
    call 0x005C
    pop ix
    pop hl
    inc sp
    inc sp
    jp (hl)

_msx_wrtvdp::
    ; A = reg, L = val -> BIOS expects B = val, C = reg
    ld c, a
    ld b, l
    push ix
    call 0x0047
    pop ix
    ret
